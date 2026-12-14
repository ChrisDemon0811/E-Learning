create function private.yeu_cau_hoc_vien() returns uuid language plpgsql security definer set search_path='' as $$
begin
 if private.vai_tro_hien_tai() is distinct from 'HOC_VIEN' then raise exception 'Cần học viên hoạt động' using errcode='42501'; end if;
 return auth.uid();
end $$;
create function private.dang_ky(p bigint) returns bigint language plpgsql security definer set search_path='' as $$
declare h uuid; i bigint;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 h:=private.yeu_cau_hoc_vien();
 if not exists(select 1 from public.khoa_hoc where id=p and trang_thai='DA_XUAT_BAN') then raise exception 'Khóa không mở'; end if;
 insert into public.dang_ky_khoa_hoc(hoc_vien_id,khoa_hoc_id) values(h,p)
 on conflict(hoc_vien_id,khoa_hoc_id) do update set trang_thai=case when dang_ky_khoa_hoc.tien_do_phan_tram=100 then 'HOAN_THANH' else 'DANG_HOC' end
 returning id into i;
 return i;
end $$;
create function private.huy_dang_ky(p bigint) returns void language plpgsql security definer set search_path='' as $$
declare h uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 update public.dang_ky_khoa_hoc set trang_thai='HUY' where id=p and hoc_vien_id=h;
 if not found then raise exception 'Không có đăng ký'; end if;
end $$;

create function private.bat_dau(p bigint) returns bigint language plpgsql security definer set search_path='' as $$
declare h uuid; b public.bai_kiem_tra; i bigint; n integer; d numeric; han timestamptz;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 select * into b from public.bai_kiem_tra where id=p for update;
 if b.id is null or not private.xem_de(p) or not private.duoc_hoc(b.khoa_hoc_id) then raise exception 'Không được làm đề này'; end if;
 -- Publication invariant is also checked synchronously, before trusting the exam.
 select count(*),coalesce(sum(x.diem),0) into n,d from public.bai_kiem_tra_cau_hoi x where x.bai_kiem_tra_id=p;
 if n=0 or exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.cau_hoi q on q.id=x.cau_hoi_id
 where x.bai_kiem_tra_id=p and (q.trang_thai_duyet<>'DA_DUYET' or not exists(select 1 from public.dap_an a where a.cau_hoi_id=q.id)
 or (select count(*) from public.lua_chon o where o.cau_hoi_id=q.id)<2)) then raise exception 'Đề chưa hợp lệ'; end if;
 select id,han_nop into i,han from public.luot_lam_bai where hoc_vien_id=h and bai_kiem_tra_id=p and trang_thai='DANG_LAM' for update;
 if i is not null then
   -- Expired attempts must be submitted (graded without late answers) before a retake.
   return i;
 end if;
 insert into public.luot_lam_bai(hoc_vien_id,bai_kiem_tra_id,thoi_gian_bat_dau,han_nop,tong_so_cau,diem_toi_da)
 values(h,p,clock_timestamp(),clock_timestamp()+make_interval(mins=>b.thoi_gian_phut),n,d) returning id into i;
 return i;
end $$;
create function private.tra_loi(p bigint,c bigint,lua_chon bigint) returns void language plpgsql security definer set search_path='' as $$
declare h uuid; a public.luot_lam_bai;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 select * into a from public.luot_lam_bai where id=p and hoc_vien_id=h for update;
 if a.id is null or a.trang_thai<>'DANG_LAM' or clock_timestamp()>=a.han_nop or
 not private.duoc_hoc(private.khoa_de(a.bai_kiem_tra_id)) then raise exception 'Lượt không cho trả lời'; end if;
 if not exists(select 1 from public.bai_kiem_tra_cau_hoi where bai_kiem_tra_id=a.bai_kiem_tra_id and cau_hoi_id=c) then
   raise exception 'Câu hỏi không thuộc đề'; end if;
 if lua_chon is not null and not exists(select 1 from public.lua_chon o where o.id=lua_chon and o.cau_hoi_id=c) then
   raise exception 'Lựa chọn không thuộc câu hỏi'; end if;
 insert into public.tra_loi(luot_lam_bai_id,cau_hoi_id,lua_chon_id) values(p,c,lua_chon)
 on conflict(luot_lam_bai_id,cau_hoi_id) do update set lua_chon_id=excluded.lua_chon_id;
end $$;

-- Submission grades stored answers; no LLM. Locking and terminal-state check make retries idempotent.
create function private.nop_bai(p bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare h uuid; a public.luot_lam_bai; d record; r record; prob double precision; prior double precision;
 den double precision; done_count integer; right_count integer; score numeric; n integer; k integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 select * into a from public.luot_lam_bai where id=p and hoc_vien_id=h for update;
 if a.id is null then raise exception 'Không sở hữu lượt' using errcode='42501'; end if;
 if a.trang_thai<>'DANG_LAM' then return jsonb_build_object('id',a.id,'trang_thai',a.trang_thai,'tong_diem',a.tong_diem,'ty_le_dung',a.ty_le_dung); end if;
 if not private.duoc_hoc(private.khoa_de(a.bai_kiem_tra_id)) then raise exception 'Đăng ký không hoạt động'; end if;
 insert into public.tra_loi(luot_lam_bai_id,cau_hoi_id)
 select p,cau_hoi_id from public.bai_kiem_tra_cau_hoi where bai_kiem_tra_id=a.bai_kiem_tra_id
 on conflict(luot_lam_bai_id,cau_hoi_id) do nothing;
 update public.tra_loi t set dung=coalesce(t.lua_chon_id=da.lua_chon_id,false)
 from public.dap_an da where t.luot_lam_bai_id=p and da.cau_hoi_id=t.cau_hoi_id;
 select count(*),count(*) filter(where t.dung),coalesce(sum(case when t.dung then x.diem else 0 end),0)
 into n,k,score from public.tra_loi t join public.bai_kiem_tra_cau_hoi x on x.cau_hoi_id=t.cau_hoi_id and x.bai_kiem_tra_id=a.bai_kiem_tra_id where t.luot_lam_bai_id=p;
 -- Learner-topic mastery uses true BKT posterior + learning transition, not percent correct.
 for d in select distinct cd.* from public.tra_loi t join public.cau_hoi q on q.id=t.cau_hoi_id
   join public.chu_de cd on cd.id=q.chu_de_id where t.luot_lam_bai_id=p order by cd.id loop
   select xac_suat_thanh_thao into prob from public.nang_luc_hoc_vien where hoc_vien_id=h and chu_de_id=d.id for update;
   prob:=coalesce(prob,d.bkt_p_l0); prior:=prob; done_count:=0; right_count:=0;
   for r in select t.dung from public.tra_loi t join public.cau_hoi q on q.id=t.cau_hoi_id
     join public.bai_kiem_tra_cau_hoi x on x.cau_hoi_id=q.id and x.bai_kiem_tra_id=a.bai_kiem_tra_id
     where t.luot_lam_bai_id=p and q.chu_de_id=d.id order by x.thu_tu loop
     if r.dung then
       den:=prob*(1-d.bkt_p_s)+(1-prob)*d.bkt_p_g;
       prob:=prob*(1-d.bkt_p_s)/den; right_count:=right_count+1;
     else
       den:=prob*d.bkt_p_s+(1-prob)*(1-d.bkt_p_g);
       prob:=prob*d.bkt_p_s/den;
     end if;
     prob:=prob+(1-prob)*d.bkt_p_t; done_count:=done_count+1;
   end loop;
   insert into public.nang_luc_hoc_vien(hoc_vien_id,chu_de_id,xac_suat_thanh_thao,tong_so_cau_da_lam,tong_so_cau_dung)
   values(h,d.id,prob,done_count,right_count) on conflict(hoc_vien_id,chu_de_id) do update
   set xac_suat_thanh_thao=excluded.xac_suat_thanh_thao,
     tong_so_cau_da_lam=nang_luc_hoc_vien.tong_so_cau_da_lam+excluded.tong_so_cau_da_lam,
     tong_so_cau_dung=nang_luc_hoc_vien.tong_so_cau_dung+excluded.tong_so_cau_dung,lan_cap_nhat_cuoi=clock_timestamp();
   insert into public.danh_gia_nang_luc(luot_lam_bai_id,hoc_vien_id,chu_de_id,so_cau,so_cau_dung,ty_le_dung,muc_do,
     bkt_phien_ban,bkt_tham_so,xac_suat_truoc,xac_suat_sau)
   values(p,h,d.id,done_count,right_count,round(right_count*100.0/done_count,2),
     case when prob<0.4 then 'YEU' when prob<0.65 then 'TRUNG_BINH' when prob<0.85 then 'KHA' else 'GIOI' end,
     d.bkt_phien_ban,jsonb_build_object('p_l0',d.bkt_p_l0,'p_t',d.bkt_p_t,'p_g',d.bkt_p_g,'p_s',d.bkt_p_s),prior,prob);
 end loop;
 update public.luot_lam_bai set thoi_gian_nop=clock_timestamp(),
   trang_thai=case when clock_timestamp()>=han_nop then 'HET_GIO' else 'DA_NOP' end,
   so_cau_dung=k,tong_diem=score,ty_le_dung=round(k*100.0/n,2) where id=p returning * into a;
 return jsonb_build_object('id',a.id,'trang_thai',a.trang_thai,'tong_diem',a.tong_diem,'ty_le_dung',a.ty_le_dung);
end $$;

create function private.xem_loi_giai(p bigint) returns table(cau_hoi_id bigint,lua_chon_id bigint,giai_thich text)
language plpgsql security definer set search_path='' as $$
declare h uuid; a public.luot_lam_bai;
begin
 h:=private.yeu_cau_hoc_vien();
 select * into a from public.luot_lam_bai where id=p and hoc_vien_id=h;
 if a.id is null or a.trang_thai='DANG_LAM' or not private.duoc_hoc(private.khoa_de(a.bai_kiem_tra_id)) then raise exception 'Chưa được xem'; end if;
 if not exists(select 1 from public.bai_kiem_tra b where b.id=a.bai_kiem_tra_id and b.muc_dich='LUYEN_TAP'
   and (b.cong_bo_dap_an_luc is null or clock_timestamp()>=b.cong_bo_dap_an_luc)) then
   raise exception 'Đề đánh giá không công bố đáp án qua API học viên'; end if;
 return query select da.cau_hoi_id,da.lua_chon_id,da.giai_thich from public.bai_kiem_tra_cau_hoi x
 join public.dap_an da on da.cau_hoi_id=x.cau_hoi_id where x.bai_kiem_tra_id=a.bai_kiem_tra_id;
end $$;

create function private.tinh_tien_do() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.dang_ky_khoa_hoc dk set tien_do_phan_tram=s.p,
   trang_thai=case when dk.trang_thai='HUY' then 'HUY' when s.p=100 then 'HOAN_THANH' else 'DANG_HOC' end
 from (select dk2.id,coalesce(round(100.0*count(p.id) filter(where p.trang_thai='HOAN_THANH')/nullif(count(b.id),0),2),0) as p
 from public.dang_ky_khoa_hoc dk2 left join public.chuong c on c.khoa_hoc_id=dk2.khoa_hoc_id
 left join public.bai_hoc b on b.chuong_id=c.id left join public.tien_do_bai_hoc p on p.bai_hoc_id=b.id and p.dang_ky_khoa_hoc_id=dk2.id
 group by dk2.id) s where dk.id=s.id and (dk.tien_do_phan_tram is distinct from s.p or
 (dk.trang_thai<>'HUY' and dk.trang_thai is distinct from case when s.p=100 then 'HOAN_THANH' else 'DANG_HOC' end));
 return null;
end $$;
create trigger tinh_tien_do after insert or update or delete on public.tien_do_bai_hoc for each statement execute function private.tinh_tien_do();
create trigger tinh_tien_do after insert or update or delete on public.bai_hoc for each statement execute function private.tinh_tien_do();

-- Backend-only completion confirms lesson progress. No arbitrary percent is accepted.
create function private.xac_nhan_bai_hoc(h uuid,b bigint) returns void language plpgsql security definer set search_path='' as $$
declare dk bigint;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 select d.id into dk from public.dang_ky_khoa_hoc d join public.chuong c on c.khoa_hoc_id=d.khoa_hoc_id
 join public.bai_hoc x on x.chuong_id=c.id join public.khoa_hoc k on k.id=c.khoa_hoc_id
 join public.nguoi_dung n on n.id=d.hoc_vien_id
 where x.id=b and d.hoc_vien_id=h and d.trang_thai<>'HUY' and k.trang_thai='DA_XUAT_BAN' and n.trang_thai='HOAT_DONG';
 if dk is null then raise exception 'Không có quyền học'; end if;
 insert into public.tien_do_bai_hoc(dang_ky_khoa_hoc_id,bai_hoc_id,trang_thai,ngay_hoan_thanh)
 values(dk,b,'HOAN_THANH',clock_timestamp()) on conflict(dang_ky_khoa_hoc_id,bai_hoc_id)
 do update set trang_thai='HOAN_THANH',ngay_hoan_thanh=excluded.ngay_hoan_thanh;
end $$;
create function private.hoan_thanh_buoc(p bigint,l bigint default null) returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); perform private.yeu_cau_hoc_vien();
 if not exists(select 1 from public.buoc_lo_trinh s join public.lo_trinh_hoc_tap r on r.id=s.lo_trinh_id
   where s.id=p and r.hoc_vien_id=auth.uid() and private.duoc_hoc(r.khoa_hoc_id)) then raise exception 'Không sở hữu bước'; end if;
 update public.buoc_lo_trinh set trang_thai='HOAN_THANH',luot_hoan_thanh_id=l where id=p;
 -- Deferred integrity trigger validates real lesson completion or passing attempt.
end $$;

-- Public RPCs are SECURITY INVOKER wrappers. Privileged implementations live in private.
create function public.dang_ky_khoa_hoc(p_khoa_hoc_id bigint) returns bigint language sql set search_path='' as $$select private.dang_ky(p_khoa_hoc_id)$$;
create function public.huy_dang_ky(p_dang_ky_id bigint) returns void language sql set search_path='' as $$select private.huy_dang_ky(p_dang_ky_id)$$;
create function public.bat_dau_bai(p_bai_kiem_tra_id bigint) returns bigint language sql set search_path='' as $$select private.bat_dau(p_bai_kiem_tra_id)$$;
create function public.gui_tra_loi(p_luot_id bigint,p_cau_hoi_id bigint,p_lua_chon_id bigint) returns void language sql set search_path='' as $$select private.tra_loi(p_luot_id,p_cau_hoi_id,p_lua_chon_id)$$;
create function public.nop_bai(p_luot_id bigint) returns jsonb language sql set search_path='' as $$select private.nop_bai(p_luot_id)$$;
create function public.xem_loi_giai(p_luot_id bigint) returns table(cau_hoi_id bigint,lua_chon_id bigint,giai_thich text) language sql set search_path='' as $$select * from private.xem_loi_giai(p_luot_id)$$;
create function public.hoan_thanh_buoc(p_buoc_id bigint,p_luot_id bigint default null) returns void language sql set search_path='' as $$select private.hoan_thanh_buoc(p_buoc_id,p_luot_id)$$;
create function public.xac_nhan_bai_hoc(p_hoc_vien_id uuid,p_bai_hoc_id bigint) returns void language sql set search_path='' as $$select private.xac_nhan_bai_hoc(p_hoc_vien_id,p_bai_hoc_id)$$;

create function private.danh_sach_hoc_vien(p bigint)
returns table(hoc_vien_id uuid,ho_ten text,trang_thai text,tien_do_phan_tram numeric)
language plpgsql security definer set search_path='' as $$
begin
 if not private.quan_ly_khoa_hoc(p) then raise exception 'Không quản lý khóa' using errcode='42501'; end if;
 return query select d.hoc_vien_id,n.ho_ten,d.trang_thai,d.tien_do_phan_tram
 from public.dang_ky_khoa_hoc d join public.nguoi_dung n on n.id=d.hoc_vien_id where d.khoa_hoc_id=p;
end $$;
create function public.danh_sach_hoc_vien(p_khoa_hoc_id bigint)
returns table(hoc_vien_id uuid,ho_ten text,trang_thai text,tien_do_phan_tram numeric)
language sql set search_path='' as $$select * from private.danh_sach_hoc_vien(p_khoa_hoc_id)$$;

create function private.phan_hoi_goi_y(p bigint,phan_hoi_moi text) returns void
language plpgsql security definer set search_path='' as $$
declare h uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 update public.goi_y_khoa_hoc set da_xem=true,phan_hoi=phan_hoi_moi where id=p and hoc_vien_id=h;
 if not found then raise exception 'Không sở hữu gợi ý'; end if;
end $$;
create function public.phan_hoi_goi_y(p_goi_y_id bigint,p_phan_hoi text) returns void
language sql set search_path='' as $$select private.phan_hoi_goi_y(p_goi_y_id,p_phan_hoi)$$;

create function public.tim_khoa_hoc(p_embedding extensions.vector,p_gioi_han integer default 10)
returns table(id bigint,tieu_de text,do_tuong_dong double precision) language sql stable set search_path='' as $$
 select k.id,k.tieu_de,1-(k.embedding operator(extensions.<=>) p_embedding) from public.khoa_hoc k
 where k.trang_thai='DA_XUAT_BAN' and k.embedding is not null and extensions.vector_dims(p_embedding)=384
   and extensions.vector_norm(p_embedding)>0
 order by k.embedding operator(extensions.<=>) p_embedding limit greatest(1,least(p_gioi_han,50))
$$;
-- Invoker respects document/chunk RLS, limiting RAG to the instructor's own courses.
create function public.tim_doan_tai_lieu(p_khoa_hoc_id bigint,p_embedding extensions.vector,p_gioi_han integer default 5)
returns table(id bigint,noi_dung text,tai_lieu_id bigint,do_tuong_dong double precision) language sql stable set search_path='' as $$
 select x.id,x.noi_dung,x.tai_lieu_id,1-(x.embedding operator(extensions.<=>) p_embedding)
 from public.doan_tai_lieu x join public.tai_lieu t on t.id=x.tai_lieu_id
 where t.khoa_hoc_id=p_khoa_hoc_id and t.trang_thai_xu_ly='HOAN_TAT' and x.embedding is not null
 and extensions.vector_dims(p_embedding)=384 and extensions.vector_norm(p_embedding)>0
 order by x.embedding operator(extensions.<=>) p_embedding limit greatest(1,least(p_gioi_han,20))
$$;

-- Practice explanations must never reveal questions shared with an assessment.
create function private.kiem_tra_loai_cau() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.bai_kiem_tra b on b.id=x.bai_kiem_tra_id
 group by x.cau_hoi_id having count(distinct b.muc_dich)>1) then raise exception 'Không dùng chung câu luyện và câu đánh giá'; end if;
 return null;
end $$;
create constraint trigger tach_cau after insert or update or delete on public.bai_kiem_tra_cau_hoi deferrable initially deferred for each row execute function private.kiem_tra_loai_cau();
create constraint trigger tach_cau after insert or update or delete on public.bai_kiem_tra deferrable initially deferred for each row execute function private.kiem_tra_loai_cau();

-- Default function EXECUTE is explicitly cleared at the end as well.
revoke all on all functions in schema private from public,anon,authenticated,service_role;
-- Preserve Supabase's managed event-trigger function and its original ACL.
do $$ declare f record; begin
 for f in select oid::regprocedure as sig from pg_proc where pronamespace='public'::regnamespace
  and not(proname='rls_auto_enable' and pronargs=0 and prorettype='event_trigger'::regtype) loop
   execute format('revoke all on function %s from public,anon,authenticated,service_role',f.sig);
 end loop;
end $$;
grant execute on function private.vai_tro_hien_tai(),private.hoat_dong(),private.la_admin(),
 private.quan_ly_khoa_hoc(bigint),private.khoa_chuong(bigint),private.khoa_chu_de(bigint),private.khoa_cau_hoi(bigint),
 private.khoa_de(bigint),private.khoa_tai_lieu(bigint),private.duoc_hoc(bigint),private.xem_ca_nhan(uuid,bigint),
 private.xem_de(bigint),private.xem_cau_hoi(bigint),private.xem_luot(bigint),private.xem_dang_ky(bigint),
 private.xem_lo_trinh(bigint),private.xem_file(text),private.quan_ly_file(text) to authenticated;
grant execute on function private.quan_ly_khoa_hoc(bigint),private.vai_tro_hien_tai(),private.la_admin() to anon;
grant execute on function private.dang_ky(bigint),private.huy_dang_ky(bigint),private.bat_dau(bigint),
 private.tra_loi(bigint,bigint,bigint),private.nop_bai(bigint),private.xem_loi_giai(bigint),private.hoan_thanh_buoc(bigint,bigint) to authenticated;
grant execute on function public.dang_ky_khoa_hoc(bigint),public.huy_dang_ky(bigint),public.bat_dau_bai(bigint),
 public.gui_tra_loi(bigint,bigint,bigint),public.nop_bai(bigint),public.xem_loi_giai(bigint),public.hoan_thanh_buoc(bigint,bigint),
 public.tim_doan_tai_lieu(bigint,extensions.vector,integer) to authenticated;
grant execute on function public.tim_khoa_hoc(extensions.vector,integer) to anon,authenticated;
grant execute on function public.xac_nhan_bai_hoc(uuid,bigint),private.xac_nhan_bai_hoc(uuid,bigint) to service_role;
grant execute on function public.tim_doan_tai_lieu(bigint,extensions.vector,integer),public.tim_khoa_hoc(extensions.vector,integer) to service_role;
grant execute on function public.danh_sach_hoc_vien(bigint),private.danh_sach_hoc_vien(bigint),
 public.phan_hoi_goi_y(bigint,text),private.phan_hoi_goi_y(bigint,text) to authenticated;

-- Backfill after ALL DDL, because deferred integrity events prevent ALTER TABLE in the same transaction.
insert into public.nguoi_dung(id,vai_tro_id,email,ho_ten)
 select id,3,coalesce(email,''),coalesce(nullif(btrim(raw_user_meta_data->>'ho_ten'),''),'Học viên') from auth.users
 on conflict(id) do nothing;
