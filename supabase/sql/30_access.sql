create function private.vai_tro_hien_tai() returns text language sql stable security definer set search_path='' as $$
 select v.ma_vai_tro from public.nguoi_dung n join public.vai_tro v on v.id=n.vai_tro_id
 where n.id=(select auth.uid()) and n.trang_thai='HOAT_DONG'
$$;
create function private.hoat_dong() returns boolean language sql stable security definer set search_path='' as $$
 select private.vai_tro_hien_tai() is not null
$$;
create function private.la_admin() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(private.vai_tro_hien_tai()='ADMIN',false)
$$;
create function private.quan_ly_khoa_hoc(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select private.la_admin() or (private.vai_tro_hien_tai()='GIANG_VIEN' and exists(
   select 1 from public.khoa_hoc where id=p and giang_vien_id=(select auth.uid())))
$$;
create function private.khoa_chuong(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select khoa_hoc_id from public.chuong where id=p
$$;
create function private.khoa_chu_de(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select c.khoa_hoc_id from public.chu_de d join public.chuong c on c.id=d.chuong_id where d.id=p
$$;
create function private.khoa_cau_hoi(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select private.khoa_chu_de(chu_de_id) from public.cau_hoi where id=p
$$;
create function private.khoa_de(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select khoa_hoc_id from public.bai_kiem_tra where id=p
$$;
create function private.khoa_tai_lieu(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select khoa_hoc_id from public.tai_lieu where id=p
$$;
create function private.duoc_hoc(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select private.vai_tro_hien_tai()='HOC_VIEN' and exists(select 1 from public.dang_ky_khoa_hoc d
 join public.khoa_hoc k on k.id=d.khoa_hoc_id where d.khoa_hoc_id=p and d.hoc_vien_id=(select auth.uid())
 and d.trang_thai<>'HUY' and k.trang_thai='DA_XUAT_BAN')
$$;
create function private.xem_ca_nhan(h uuid,k bigint) returns boolean language sql stable security definer set search_path='' as $$
 select private.hoat_dong() and (h=(select auth.uid()) or private.quan_ly_khoa_hoc(k))
$$;
create function private.xem_de(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.bai_kiem_tra b where b.id=p and
   (private.quan_ly_khoa_hoc(b.khoa_hoc_id) or
    (private.duoc_hoc(b.khoa_hoc_id) and b.trang_thai='DA_XUAT_BAN' and (b.hoc_vien_id is null or b.hoc_vien_id=(select auth.uid())))))
$$;
create function private.xem_cau_hoi(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select private.quan_ly_khoa_hoc(private.khoa_cau_hoi(p)) or
 exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.luot_lam_bai l on l.bai_kiem_tra_id=x.bai_kiem_tra_id
 where x.cau_hoi_id=p and l.hoc_vien_id=(select auth.uid()) and private.xem_de(l.bai_kiem_tra_id))
$$;
create function private.xem_luot(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.luot_lam_bai l join public.bai_kiem_tra b on b.id=l.bai_kiem_tra_id
 where l.id=p and private.xem_ca_nhan(l.hoc_vien_id,b.khoa_hoc_id))
$$;
create function private.xem_dang_ky(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.dang_ky_khoa_hoc d where d.id=p and private.xem_ca_nhan(d.hoc_vien_id,d.khoa_hoc_id))
$$;
create function private.xem_lo_trinh(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lo_trinh_hoc_tap r where r.id=p and private.xem_ca_nhan(r.hoc_vien_id,r.khoa_hoc_id))
$$;
create function private.xem_file(p text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.tai_lieu t where t.duong_dan=p and
 (private.quan_ly_khoa_hoc(t.khoa_hoc_id) or (t.pham_vi='HOC_VIEN' and private.duoc_hoc(t.khoa_hoc_id))))
$$;
create function private.quan_ly_file(p text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.tai_lieu t where t.duong_dan=p and private.quan_ly_khoa_hoc(t.khoa_hoc_id))
$$;

create function private.dong_bo_auth() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.nguoi_dung(id,vai_tro_id,email,ho_ten)
 values(new.id,3,coalesce(new.email,''),coalesce(nullif(btrim(new.raw_user_meta_data->>'ho_ten'),''),'Học viên'))
 on conflict(id) do update set email=excluded.email;
 return new;
end $$;
create trigger khi_tao_tai_khoan after insert or update of email on auth.users
 for each row execute function private.dong_bo_auth();

-- Remove ALL table and column defaults, including inherited PUBLIC ACLs. No TRUNCATE grants.
do $$ declare t record; a record; begin
 for t in select tablename from pg_tables where schemaname='public' loop
   execute format('alter table public.%I enable row level security',t.tablename);
   execute format('revoke all privileges on public.%I from public, anon, authenticated',t.tablename);
   for a in select attname from pg_attribute where attrelid=format('public.%I',t.tablename)::regclass and attnum>0 and not attisdropped loop
     execute format('revoke all privileges(%I) on public.%I from public,anon,authenticated',a.attname,t.tablename);
   end loop;
   execute format('grant select,insert,update,delete on public.%I to service_role',t.tablename);
   -- Even public rows deny authenticated users who are suspended.
   execute format('create policy tai_khoan_hoat_dong on public.%I as restrictive for all to authenticated using (private.hoat_dong()) with check(private.hoat_dong())',t.tablename);
 end loop;
end $$;
grant usage on schema public to anon,authenticated,service_role;
grant usage on schema private to anon,authenticated,service_role;
grant usage on schema extensions to anon,authenticated,service_role;
revoke all on all sequences in schema public from public,anon,authenticated;
grant usage,select on all sequences in schema public to service_role;

grant select on public.vai_tro,public.linh_vuc,public.the,public.khoa_hoc,public.khoa_hoc_the to anon,authenticated;
grant select on public.chuong,public.chu_de,public.bai_hoc,public.tai_lieu,public.doan_tai_lieu,
 public.cau_hoi_doan_tai_lieu,public.lua_chon,public.dap_an,public.bai_kiem_tra,public.bai_kiem_tra_cau_hoi,
 public.dang_ky_khoa_hoc,public.tien_do_bai_hoc,public.luot_lam_bai,public.danh_gia_nang_luc,
 public.nang_luc_hoc_vien,public.chu_de_tien_quyet,public.lo_trinh_hoc_tap,public.buoc_lo_trinh,
 public.hoc_vien_quan_tam,public.lich_su_tim_kiem,public.luot_xem_khoa_hoc,public.goi_y_khoa_hoc,public.nhat_ky_ai to authenticated;
-- Source document IDs, moderation metadata, personal email and answer correctness never reach learners.
grant select(id,chu_de_id,noi_dung,do_kho,nguon_tao,trang_thai_duyet,ngay_tao) on public.cau_hoi to authenticated;
grant select(id,ho_ten,anh_dai_dien,hoc_vi,chuyen_mon,gioi_thieu,trinh_do,muc_tieu_hoc_tap) on public.nguoi_dung to authenticated;
grant update(ho_ten,anh_dai_dien,hoc_vi,chuyen_mon,gioi_thieu,trinh_do,muc_tieu_hoc_tap) on public.nguoi_dung to authenticated;
grant select(id,luot_lam_bai_id,cau_hoi_id,lua_chon_id) on public.tra_loi to authenticated;

-- Explicit content DML, filtered to course owners/admin by policy. AI fields remain backend-only.
grant insert,update,delete on public.linh_vuc,public.the,public.khoa_hoc_the,public.chuong,public.chu_de,
 public.bai_hoc,public.lua_chon,public.dap_an,public.bai_kiem_tra,public.bai_kiem_tra_cau_hoi,public.chu_de_tien_quyet to authenticated;
grant insert(giang_vien_id,linh_vuc_id,tieu_de,mo_ta,cap_do,anh_bia,trang_thai),
 update(linh_vuc_id,tieu_de,mo_ta,cap_do,anh_bia,trang_thai),delete on public.khoa_hoc to authenticated;
grant insert(khoa_hoc_id,chuong_id,nguoi_tai_len_id,ten_file,duong_dan,loai_file,pham_vi,kich_thuoc_byte,mime_type),
 update(ten_file,pham_vi),delete on public.tai_lieu to authenticated;
grant insert(chu_de_id,tai_lieu_id,nguoi_tao_id,noi_dung,do_kho,trang_thai_duyet,nguoi_duyet_id),
 update(noi_dung,do_kho,trang_thai_duyet,nguoi_duyet_id),delete on public.cau_hoi to authenticated;
-- Identity sequences for authored entities only.
do $$ declare t text; s text; begin
 foreach t in array array['linh_vuc','the','khoa_hoc','chuong','chu_de','bai_hoc','tai_lieu','cau_hoi','lua_chon','bai_kiem_tra'] loop
   s:=pg_get_serial_sequence('public.'||t,'id');
   execute format('grant usage on sequence %s to authenticated',s);
 end loop;
end $$;

create policy doc_vai_tro on public.vai_tro for select to anon,authenticated using(true);
create policy doc_linh_vuc on public.linh_vuc for select to anon,authenticated using(true);
create policy sua_linh_vuc on public.linh_vuc for all to authenticated using(private.la_admin()) with check(private.la_admin());
create policy doc_the on public.the for select to anon,authenticated using(true);
create policy sua_the on public.the for all to authenticated using(private.vai_tro_hien_tai() in ('ADMIN','GIANG_VIEN')) with check(private.vai_tro_hien_tai() in ('ADMIN','GIANG_VIEN'));
create policy doc_ho_so on public.nguoi_dung for select to authenticated using(id=(select auth.uid()) or private.la_admin());
create policy sua_ho_so on public.nguoi_dung for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy doc_khoa on public.khoa_hoc for select to anon,authenticated using(trang_thai='DA_XUAT_BAN');
create policy chu_khoa_doc on public.khoa_hoc for select to authenticated using(giang_vien_id=(select auth.uid()) or private.la_admin());
create policy tao_khoa on public.khoa_hoc for insert to authenticated with check(private.la_admin() or (private.vai_tro_hien_tai()='GIANG_VIEN' and giang_vien_id=(select auth.uid())));
create policy sua_khoa on public.khoa_hoc for update to authenticated using(private.quan_ly_khoa_hoc(id)) with check(private.quan_ly_khoa_hoc(id));
create policy xoa_khoa on public.khoa_hoc for delete to authenticated using(private.quan_ly_khoa_hoc(id));
create policy doc_the_khoa on public.khoa_hoc_the for select to anon,authenticated using(exists(select 1 from public.khoa_hoc k where k.id=khoa_hoc_id));

-- Generate consistent ownership policies for course-related entities.
do $$ declare r record; begin
 for r in select * from (values
 ('khoa_hoc_the','khoa_hoc_id','false'),
 ('chuong','khoa_hoc_id','private.duoc_hoc(khoa_hoc_id)'),
 ('chu_de','private.khoa_chuong(chuong_id)','private.duoc_hoc(private.khoa_chuong(chuong_id))'),
 ('bai_hoc','private.khoa_chuong(chuong_id)','private.duoc_hoc(private.khoa_chuong(chuong_id))'),
 ('tai_lieu','khoa_hoc_id','pham_vi=''HOC_VIEN'' and private.duoc_hoc(khoa_hoc_id)'),
 ('cau_hoi','private.khoa_chu_de(chu_de_id)','private.xem_cau_hoi(id)'),
 ('lua_chon','private.khoa_cau_hoi(cau_hoi_id)','private.xem_cau_hoi(cau_hoi_id)'),
 ('dap_an','private.khoa_cau_hoi(cau_hoi_id)','false'),
 ('bai_kiem_tra','khoa_hoc_id','private.xem_de(id)'),
 ('bai_kiem_tra_cau_hoi','private.khoa_de(bai_kiem_tra_id)','private.xem_de(bai_kiem_tra_id)'),
 ('chu_de_tien_quyet','private.khoa_chu_de(chu_de_id)','private.duoc_hoc(private.khoa_chu_de(chu_de_id))')
 ) as v(t,k,read_extra) loop
   execute format('create policy quan_ly on public.%I for all to authenticated using(private.quan_ly_khoa_hoc(%s)) with check(private.quan_ly_khoa_hoc(%s))',r.t,r.k,r.k);
   execute format('create policy doc_noi_dung on public.%I for select to authenticated using(%s)',r.t,r.read_extra);
 end loop;
end $$;
create policy doc_doan on public.doan_tai_lieu for select to authenticated using(private.quan_ly_khoa_hoc(private.khoa_tai_lieu(tai_lieu_id)));
create policy doc_nguon on public.cau_hoi_doan_tai_lieu for select to authenticated using(private.quan_ly_khoa_hoc(private.khoa_cau_hoi(cau_hoi_id)));
create policy doc_dang_ky on public.dang_ky_khoa_hoc for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,khoa_hoc_id));
create policy doc_tien_do on public.tien_do_bai_hoc for select to authenticated using(private.xem_dang_ky(dang_ky_khoa_hoc_id));
create policy doc_luot on public.luot_lam_bai for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,private.khoa_de(bai_kiem_tra_id)));
create policy doc_tra_loi on public.tra_loi for select to authenticated using(private.xem_luot(luot_lam_bai_id));
create policy doc_danh_gia on public.danh_gia_nang_luc for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,private.khoa_chu_de(chu_de_id)));
create policy doc_nang_luc on public.nang_luc_hoc_vien for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,private.khoa_chu_de(chu_de_id)));
create policy doc_lo_trinh on public.lo_trinh_hoc_tap for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,khoa_hoc_id));
create policy doc_buoc on public.buoc_lo_trinh for select to authenticated using(private.xem_lo_trinh(lo_trinh_id));
create policy doc_quan_tam on public.hoc_vien_quan_tam for select to authenticated using(hoc_vien_id=(select auth.uid()) or private.la_admin());
create policy doc_tim_kiem on public.lich_su_tim_kiem for select to authenticated using(nguoi_dung_id=(select auth.uid()) or private.la_admin());
create policy doc_luot_xem on public.luot_xem_khoa_hoc for select to authenticated using(nguoi_dung_id=(select auth.uid()) or private.la_admin());
create policy doc_goi_y on public.goi_y_khoa_hoc for select to authenticated using(private.la_admin() or
 (hoc_vien_id=(select auth.uid()) and exists(select 1 from public.khoa_hoc k where k.id=khoa_hoc_id and k.trang_thai='DA_XUAT_BAN')));
create policy doc_log on public.nhat_ky_ai for select to authenticated using(private.la_admin());

-- Bucket metadata is private. Metadata must be reserved before uploading a file.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('tai-lieu','tai-lieu',false,20971520,array['application/pdf'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy tai_lieu_doc on storage.objects for select to authenticated using(bucket_id='tai-lieu' and private.xem_file(name));
create policy tai_lieu_them on storage.objects for insert to authenticated with check(bucket_id='tai-lieu' and private.quan_ly_file(name));
-- No overwrite or delete by clients: historical evidence must remain stable. Backend handles cleanup.
