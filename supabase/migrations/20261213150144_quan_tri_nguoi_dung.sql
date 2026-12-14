-- Phase 04. Additive only: no table/column grants or RLS changes.
begin;
set local lock_timeout = '10s';

-- Existing BEFORE STATEMENT khoa_ghi serializes all public writes at READ COMMITTED.
-- AFTER ROW observes the statement's resulting rows, including multi-row updates.
create function private.bao_ve_admin_cuoi() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.vai_tro_id=1 and old.trang_thai='HOAT_DONG'
    and (tg_op='DELETE' or new.vai_tro_id<>1 or new.trang_thai<>'HOAT_DONG')
    and not exists(select 1 from public.nguoi_dung where vai_tro_id=1 and trang_thai='HOAT_DONG') then
  raise exception using errcode='P4410', message='LAST_ACTIVE_ADMIN';
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
create trigger bao_ve_admin_cuoi after update or delete on public.nguoi_dung
 for each row execute function private.bao_ve_admin_cuoi();
revoke all on function private.bao_ve_admin_cuoi() from public,anon,authenticated,service_role;

create function private.quan_tri_chi_tiet_nguoi_dung(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not private.la_admin() then raise exception using errcode='42501',message='ADMIN_REQUIRED'; end if;
 select jsonb_build_object('id',n.id,'email',n.email,'ho_ten',n.ho_ten,
  'ma_vai_tro',v.ma_vai_tro,'trang_thai',n.trang_thai,'ngay_tao',n.ngay_tao,
  'anh_dai_dien',n.anh_dai_dien,'trinh_do',n.trinh_do,'muc_tieu_hoc_tap',n.muc_tieu_hoc_tap,
  'hoc_vi',n.hoc_vi,'chuyen_mon',n.chuyen_mon,'gioi_thieu',n.gioi_thieu)
 into result from public.nguoi_dung n join public.vai_tro v on v.id=n.vai_tro_id where n.id=p_id;
 if result is null then raise exception using errcode='P4404',message='USER_NOT_FOUND'; end if;
 return result;
end $$;
create function public.quan_tri_chi_tiet_nguoi_dung(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select private.quan_tri_chi_tiet_nguoi_dung(p_id)
$$;

create function private.quan_tri_danh_sach_nguoi_dung(
 p_tim_kiem text default '',p_vai_tro text default null,p_trang_thai text default null,
 p_trang integer default 1,p_kich_thuoc integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not private.la_admin() then raise exception using errcode='42501',message='ADMIN_REQUIRED'; end if;
 if p_trang is null or p_trang not between 1 and 1000000 or p_kich_thuoc is null or p_kich_thuoc not between 1 and 100
    or p_tim_kiem is null or length(p_tim_kiem)>200
    or (p_vai_tro is not null and p_vai_tro not in ('ADMIN','GIANG_VIEN','HOC_VIEN'))
    or (p_trang_thai is not null and p_trang_thai not in ('HOAT_DONG','BI_KHOA')) then
  raise exception using errcode='P4422',message='INVALID_FILTER';
 end if;
 with filtered as materialized (
  select n.id,n.ho_ten,n.email,v.ma_vai_tro,n.trang_thai,n.ngay_tao
  from public.nguoi_dung n join public.vai_tro v on v.id=n.vai_tro_id
  where (p_vai_tro is null or v.ma_vai_tro=p_vai_tro)
   and (p_trang_thai is null or n.trang_thai=p_trang_thai)
   and (strpos(lower(n.ho_ten),lower(btrim(p_tim_kiem)))>0 or strpos(lower(n.email),lower(btrim(p_tim_kiem)))>0)
 ), paged as (
  select * from filtered order by ngay_tao desc,id limit p_kich_thuoc offset (p_trang-1)*p_kich_thuoc
 ) select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(p) order by p.ngay_tao desc,p.id) from paged p),'[]'::jsonb),
  'total',(select count(*) from filtered),'page',p_trang,'page_size',p_kich_thuoc) into result;
 return result;
end $$;
create function public.quan_tri_danh_sach_nguoi_dung(
 p_tim_kiem text default '',p_vai_tro text default null,p_trang_thai text default null,
 p_trang integer default 1,p_kich_thuoc integer default 20) returns jsonb
language sql stable security invoker set search_path='' as $$
 select private.quan_tri_danh_sach_nguoi_dung(p_tim_kiem,p_vai_tro,p_trang_thai,p_trang,p_kich_thuoc)
$$;

create function private.quan_tri_thong_ke_nguoi_dung() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.la_admin() then raise exception using errcode='42501',message='ADMIN_REQUIRED'; end if;
 return jsonb_build_object('total',(select count(*) from public.nguoi_dung),
  'active',(select count(*) from public.nguoi_dung where trang_thai='HOAT_DONG'),
  'locked',(select count(*) from public.nguoi_dung where trang_thai='BI_KHOA'),
  'by_role',(select jsonb_agg(jsonb_build_object('role',v.ma_vai_tro,'count',(select count(*) from public.nguoi_dung n where n.vai_tro_id=v.id)) order by v.id) from public.vai_tro v));
end $$;
create function public.quan_tri_thong_ke_nguoi_dung() returns jsonb
language sql stable security invoker set search_path='' as $$ select private.quan_tri_thong_ke_nguoi_dung() $$;

create function private.quan_tri_cap_nhat_nguoi_dung(
 p_id uuid,p_vai_tro_cu text,p_trang_thai_cu text,p_vai_tro text default null,p_trang_thai text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target public.nguoi_dung; target_role text; next_role smallint;
begin
 if current_setting('transaction_isolation')<>'read committed' then
  raise exception using errcode='P4422',message='READ_COMMITTED_REQUIRED';
 end if;
 -- Take the SAME lock as baseline before checking the actor or locking the target.
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 if not private.la_admin() then raise exception using errcode='42501',message='ADMIN_REQUIRED'; end if;
 if p_vai_tro_cu is null or p_trang_thai_cu is null
    or p_vai_tro_cu not in ('ADMIN','GIANG_VIEN','HOC_VIEN') or p_trang_thai_cu not in ('HOAT_DONG','BI_KHOA')
    or (p_vai_tro is null and p_trang_thai is null)
    or (p_vai_tro is not null and p_vai_tro not in ('ADMIN','GIANG_VIEN','HOC_VIEN'))
    or (p_trang_thai is not null and p_trang_thai not in ('HOAT_DONG','BI_KHOA')) then
  raise exception using errcode='P4422',message='INVALID_UPDATE';
 end if;
 select * into target from public.nguoi_dung where id=p_id for update;
 if not found then raise exception using errcode='P4404',message='USER_NOT_FOUND'; end if;
 select ma_vai_tro into target_role from public.vai_tro where id=target.vai_tro_id;
 if target_role<>p_vai_tro_cu or target.trang_thai<>p_trang_thai_cu then
  raise exception using errcode='P4409',message='STALE_USER';
 end if;
 if p_id=(select auth.uid()) and (coalesce(p_vai_tro,target_role)<>target_role or coalesce(p_trang_thai,target.trang_thai)<>target.trang_thai) then
  raise exception using errcode='P4411',message='SELF_ACCESS_CHANGE';
 end if;
 select id into next_role from public.vai_tro where ma_vai_tro=coalesce(p_vai_tro,target_role);
 update public.nguoi_dung set vai_tro_id=next_role,trang_thai=coalesce(p_trang_thai,target.trang_thai) where id=p_id;
 -- Existing deferred integrity triggers reject role changes incompatible with history.
 return private.quan_tri_chi_tiet_nguoi_dung(p_id);
end $$;
create function public.quan_tri_cap_nhat_nguoi_dung(
 p_id uuid,p_vai_tro_cu text,p_trang_thai_cu text,p_vai_tro text default null,p_trang_thai text default null) returns jsonb
language sql security invoker set search_path='' as $$
 select private.quan_tri_cap_nhat_nguoi_dung(p_id,p_vai_tro_cu,p_trang_thai_cu,p_vai_tro,p_trang_thai)
$$;

revoke all on function public.quan_tri_chi_tiet_nguoi_dung(uuid),private.quan_tri_chi_tiet_nguoi_dung(uuid),
 public.quan_tri_danh_sach_nguoi_dung(text,text,text,integer,integer),private.quan_tri_danh_sach_nguoi_dung(text,text,text,integer,integer),
 public.quan_tri_thong_ke_nguoi_dung(),private.quan_tri_thong_ke_nguoi_dung(),
 public.quan_tri_cap_nhat_nguoi_dung(uuid,text,text,text,text),private.quan_tri_cap_nhat_nguoi_dung(uuid,text,text,text,text)
 from public,anon,authenticated,service_role;
grant execute on function public.quan_tri_chi_tiet_nguoi_dung(uuid),private.quan_tri_chi_tiet_nguoi_dung(uuid),
 public.quan_tri_danh_sach_nguoi_dung(text,text,text,integer,integer),private.quan_tri_danh_sach_nguoi_dung(text,text,text,integer,integer),
 public.quan_tri_thong_ke_nguoi_dung(),private.quan_tri_thong_ke_nguoi_dung(),
 public.quan_tri_cap_nhat_nguoi_dung(uuid,text,text,text,text),private.quan_tri_cap_nhat_nguoi_dung(uuid,text,text,text,text)
 to authenticated;
commit;
