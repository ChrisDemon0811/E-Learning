-- Phase 05: no new tables, buckets, table grants or RLS policies.
begin;
set local lock_timeout='10s';

-- Replace ONLY the course relationship guard: classification may change; owner/ID may not.
create function private.bao_toan_khoa_hoc() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  if old.trang_thai<>'NHAP' then raise exception using errcode='P4510',message='ONLY_DRAFT_DELETABLE'; end if;
  return old;
 end if;
 if tg_op='UPDATE' then
  if new.id<>old.id or new.giang_vien_id<>old.giang_vien_id then
   raise exception using errcode='P4522',message='IMMUTABLE_COURSE_OWNER';
  end if;
  if old.trang_thai<>'NHAP' and new.trang_thai='NHAP' then
   raise exception using errcode='P4511',message='CANNOT_RETURN_TO_DRAFT';
  end if;
 end if;
 if length(btrim(new.tieu_de)) not between 1 and 200 or length(coalesce(new.mo_ta,''))>10000 then
  raise exception using errcode='P4522',message='INVALID_COURSE_METADATA';
 end if;
 if new.anh_bia is not null and (length(new.anh_bia)>2048
  or new.anh_bia !~ '^https://([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,63}(/[^[:space:]?#\\]*)?$'
  or new.anh_bia ~* '^https://[^/]+\.(local|internal|localhost|test|invalid)(/|$)') then
  raise exception using errcode='P4522',message='UNSAFE_COVER_URL';
 end if;
 return new;
end $$;
create or replace trigger bao_toan before insert or update or delete on public.khoa_hoc
 for each row execute function private.bao_toan_khoa_hoc();

-- Deferred so final transaction state is checked, including removal of the last lesson/chapter.
create function private.kiem_tra_xuat_ban_khoa_hoc() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.khoa_hoc k where k.trang_thai='DA_XUAT_BAN' and
  (length(btrim(coalesce(k.mo_ta,'')))=0 or not exists(
   select 1 from public.chuong c join public.bai_hoc b on b.chuong_id=c.id where c.khoa_hoc_id=k.id))) then
  raise exception using errcode='P4512',message='COURSE_CONTENT_REQUIRED';
 end if;
 return null;
end $$;
create constraint trigger xuat_ban_khoa_hoc after insert or update or delete on public.khoa_hoc
 deferrable initially deferred for each row execute function private.kiem_tra_xuat_ban_khoa_hoc();
create constraint trigger xuat_ban_khoa_hoc after insert or update or delete on public.chuong
 deferrable initially deferred for each row execute function private.kiem_tra_xuat_ban_khoa_hoc();
create constraint trigger xuat_ban_khoa_hoc after insert or update or delete on public.bai_hoc
 deferrable initially deferred for each row execute function private.kiem_tra_xuat_ban_khoa_hoc();
revoke all on function private.bao_toan_khoa_hoc(),private.kiem_tra_xuat_ban_khoa_hoc() from public,anon,authenticated,service_role;

create function private.chi_tiet_khoa_hoc_giang_vien(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare k public.khoa_hoc; metadata jsonb; chapters bigint; lessons bigint; used boolean;
begin
 if private.vai_tro_hien_tai() is distinct from 'GIANG_VIEN' then
  raise exception using errcode='42501',message='INSTRUCTOR_REQUIRED'; end if;
 select * into k from public.khoa_hoc where id=p_id and giang_vien_id=(select auth.uid());
 if not found then raise exception using errcode='P4504',message='COURSE_NOT_FOUND'; end if;
 select (to_jsonb(k)-'embedding'-'embedding_model'-'embedding_updated_at') || jsonb_build_object(
  'linh_vuc',(select jsonb_build_object('id',l.id,'ten',l.ten) from public.linh_vuc l where l.id=k.linh_vuc_id),
  'the',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'ten',t.ten) order by t.id)
   from public.khoa_hoc_the x join public.the t on t.id=x.the_id where x.khoa_hoc_id=k.id),'[]'::jsonb)) into metadata;
 select count(*) into chapters from public.chuong where khoa_hoc_id=k.id;
 select count(*) into lessons from public.bai_hoc b join public.chuong c on c.id=b.chuong_id where c.khoa_hoc_id=k.id;
 used:=chapters>0 or exists(select 1 from public.tai_lieu where khoa_hoc_id=k.id)
  or exists(select 1 from public.bai_kiem_tra where khoa_hoc_id=k.id)
  or exists(select 1 from public.dang_ky_khoa_hoc where khoa_hoc_id=k.id)
  or exists(select 1 from public.lo_trinh_hoc_tap where khoa_hoc_id=k.id)
  or exists(select 1 from public.luot_xem_khoa_hoc where khoa_hoc_id=k.id)
  or exists(select 1 from public.goi_y_khoa_hoc where khoa_hoc_id=k.id);
 return metadata || jsonb_build_object('phien_ban',md5(metadata::text),'so_chuong',chapters,'so_bai_hoc',lessons,
  'co_the_xoa',k.trang_thai='NHAP' and not used,
  'co_the_xuat_ban',lessons>0 and length(btrim(coalesce(k.mo_ta,'')))>0);
end $$;
create function public.chi_tiet_khoa_hoc_giang_vien(p_id bigint) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.chi_tiet_khoa_hoc_giang_vien(p_id) $$;

create function public.luu_khoa_hoc_giang_vien(p_tieu_de text,p_linh_vuc_id bigint,
 p_mo_ta text default null,p_cap_do text default 'CO_BAN',p_anh_bia text default null,
 p_the_ids bigint[] default '{}',p_id bigint default null,p_phien_ban text default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare course_id bigint; current_data jsonb;
begin
 if current_setting('transaction_isolation')<>'read committed' then
  raise exception using errcode='P4522',message='READ_COMMITTED_REQUIRED'; end if;
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 if private.vai_tro_hien_tai() is distinct from 'GIANG_VIEN' then
  raise exception using errcode='42501',message='INSTRUCTOR_REQUIRED'; end if;
 if p_tieu_de is null or p_linh_vuc_id is null or p_cap_do is null or p_the_ids is null
   or cardinality(p_the_ids)>50 or exists(select 1 from unnest(p_the_ids) x where x is null or x<=0)
   or (select count(distinct x) from unnest(p_the_ids) x)<>cardinality(p_the_ids) then
  raise exception using errcode='P4522',message='INVALID_COURSE_INPUT'; end if;
 if not exists(select 1 from public.linh_vuc where id=p_linh_vuc_id)
   or (select count(*) from public.the where id=any(p_the_ids))<>cardinality(p_the_ids) then
  raise exception using errcode='P4513',message='CATEGORY_NOT_AVAILABLE'; end if;
 if p_id is null then
  insert into public.khoa_hoc(giang_vien_id,linh_vuc_id,tieu_de,mo_ta,cap_do,anh_bia)
  values((select auth.uid()),p_linh_vuc_id,btrim(p_tieu_de),nullif(btrim(p_mo_ta),''),p_cap_do,nullif(btrim(p_anh_bia),'')) returning id into course_id;
 else
  current_data:=private.chi_tiet_khoa_hoc_giang_vien(p_id);
  if p_phien_ban is null or p_phien_ban<>current_data->>'phien_ban' then
   raise exception using errcode='P4509',message='STALE_COURSE'; end if;
  course_id:=p_id;
  update public.khoa_hoc set linh_vuc_id=p_linh_vuc_id,tieu_de=btrim(p_tieu_de),mo_ta=nullif(btrim(p_mo_ta),''),cap_do=p_cap_do,anh_bia=nullif(btrim(p_anh_bia),'')
  where id=course_id and giang_vien_id=(select auth.uid());
 end if;
 delete from public.khoa_hoc_the where khoa_hoc_id=course_id and not(the_id=any(p_the_ids));
 insert into public.khoa_hoc_the(khoa_hoc_id,the_id)
  select course_id,x from unnest(p_the_ids) x where not exists(select 1 from public.khoa_hoc_the where khoa_hoc_id=course_id and the_id=x);
 return private.chi_tiet_khoa_hoc_giang_vien(course_id);
end $$;

create function public.doi_trang_thai_khoa_hoc(p_id bigint,p_trang_thai text,p_phien_ban text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare current_data jsonb;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception using errcode='P4522',message='READ_COMMITTED_REQUIRED'; end if;
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 current_data:=private.chi_tiet_khoa_hoc_giang_vien(p_id);
 if p_phien_ban is null or p_phien_ban<>current_data->>'phien_ban' then
  raise exception using errcode='P4509',message='STALE_COURSE'; end if;
 if p_trang_thai is null or p_trang_thai not in('NHAP','DA_XUAT_BAN','AN') then
  raise exception using errcode='P4522',message='INVALID_STATUS'; end if;
 if p_trang_thai='DA_XUAT_BAN' and not (current_data->>'co_the_xuat_ban')::boolean then
  raise exception using errcode='P4512',message='COURSE_CONTENT_REQUIRED'; end if;
 update public.khoa_hoc set trang_thai=p_trang_thai where id=p_id and giang_vien_id=(select auth.uid());
 return private.chi_tiet_khoa_hoc_giang_vien(p_id);
end $$;

create function public.xoa_khoa_hoc_nhap(p_id bigint,p_phien_ban text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare current_data jsonb;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception using errcode='P4522',message='READ_COMMITTED_REQUIRED'; end if;
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 current_data:=private.chi_tiet_khoa_hoc_giang_vien(p_id);
 if p_phien_ban is null or p_phien_ban<>current_data->>'phien_ban' then
  raise exception using errcode='P4509',message='STALE_COURSE'; end if;
 if not (current_data->>'co_the_xoa')::boolean then
  raise exception using errcode='P4510',message='DRAFT_HAS_DEPENDENCIES_OR_NOT_DRAFT'; end if;
 delete from public.khoa_hoc_the where khoa_hoc_id=p_id;
 delete from public.khoa_hoc where id=p_id and giang_vien_id=(select auth.uid());
 return found;
end $$;

revoke all on function private.chi_tiet_khoa_hoc_giang_vien(bigint),public.chi_tiet_khoa_hoc_giang_vien(bigint),
 public.luu_khoa_hoc_giang_vien(text,bigint,text,text,text,bigint[],bigint,text),
 public.doi_trang_thai_khoa_hoc(bigint,text,text),public.xoa_khoa_hoc_nhap(bigint,text)
 from public,anon,authenticated,service_role;
grant execute on function private.chi_tiet_khoa_hoc_giang_vien(bigint),public.chi_tiet_khoa_hoc_giang_vien(bigint),
 public.luu_khoa_hoc_giang_vien(text,bigint,text,text,text,bigint[],bigint,text),
 public.doi_trang_thai_khoa_hoc(bigint,text,text),public.xoa_khoa_hoc_nhap(bigint,text) to authenticated;

-- Existing published rows must already satisfy the new minimum, or the migration rolls back.
do $$ begin
 if exists(select 1 from public.khoa_hoc k where k.trang_thai='DA_XUAT_BAN' and
  (length(btrim(coalesce(k.mo_ta,'')))=0 or not exists(select 1 from public.chuong c join public.bai_hoc b on b.chuong_id=c.id where c.khoa_hoc_id=k.id))) then
  raise exception 'Existing published course requires content review'; end if;
end $$;
commit;
