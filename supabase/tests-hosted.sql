-- Run via MCP execute_sql on the verified target. Entire fixture subtransaction is rolled back.
-- No Auth HTTP signup, no Storage HTTP upload; this tests real hosted tables/roles/triggers/RPC.
do $test$
declare
 a uuid:='00000000-0000-4000-8000-000000000091';
 g uuid:='00000000-0000-4000-8000-000000000092';
 g2 uuid:='00000000-0000-4000-8000-000000000093';
 h uuid:='00000000-0000-4000-8000-000000000094';
 h2 uuid:='00000000-0000-4000-8000-000000000095';
 f bigint; k bigint; k2 bigint; c bigint; c2 bigint; d bigint; d2 bigint; d3 bigint;
 b bigint; doc bigint; chunk bigint; q bigint; q2 bigint; o bigint; o2 bigint; exam bigint; exam2 bigint;
 dk bigint; attempt bigint; attempt2 bigint; route bigint; step bigint; count_n int;
 blocked boolean; probability double precision; j jsonb; report jsonb;
begin
 begin
  insert into auth.users(id,email,raw_user_meta_data) values
   (a,'db-test-admin@example.invalid','{}'),(g,'db-test-teacher1@example.invalid','{}'),
   (g2,'db-test-teacher2@example.invalid','{}'),(h,'db-test-student1@example.invalid','{"vai_tro_id":1}'),(h2,'db-test-student2@example.invalid','{}');
  assert (select vai_tro_id=3 from public.nguoi_dung where id=h),'01-02 Auth trigger/student role';
  update public.nguoi_dung set vai_tro_id=1 where id=a;
  update public.nguoi_dung set vai_tro_id=2 where id in(g,g2);
  insert into public.linh_vuc(ten) values('db-test-field') returning id into f;
  perform set_config('request.jwt.claim.sub',g::text,true); set local role authenticated;
  insert into public.khoa_hoc(giang_vien_id,linh_vuc_id,tieu_de,trang_thai) values(g,f,'db-test-course','DA_XUAT_BAN') returning id into k;
  insert into public.chuong(khoa_hoc_id,tieu_de,thu_tu) values(k,'db-test-chapter',1) returning id into c;
  insert into public.chu_de(chuong_id,ten) values(c,'db-test-topic') returning id into d;
  insert into public.chu_de(chuong_id,ten) values(c,'db-test-topic-2') returning id into d3;
  insert into public.bai_hoc(chuong_id,chu_de_id,tieu_de,loai_noi_dung,noi_dung,thu_tu) values(c,d,'db-test-lesson','VAN_BAN','Text',1) returning id into b;
  insert into public.tai_lieu(khoa_hoc_id,nguoi_tai_len_id,ten_file,duong_dan) values(k,g,'test.pdf',k||'/db-test.pdf') returning id into doc;
  insert into public.cau_hoi(chu_de_id,nguoi_tao_id,noi_dung) values(d,g,'db-test-question') returning id into q;
  insert into public.lua_chon(cau_hoi_id,noi_dung,thu_tu) values(q,'Correct',1) returning id into o;
  insert into public.lua_chon(cau_hoi_id,noi_dung,thu_tu) values(q,'Wrong',2) returning id into o2;
  insert into public.dap_an(cau_hoi_id,lua_chon_id) values(q,o);
  update public.cau_hoi set trang_thai_duyet='DA_DUYET',nguoi_duyet_id=g where id=q;
  insert into public.bai_kiem_tra(khoa_hoc_id,tieu_de,loai,nguoi_tao_id) values(k,'db-test-exam','KHOA_HOC',g) returning id into exam;
  insert into public.bai_kiem_tra_cau_hoi values(exam,q,1,1);
  update public.bai_kiem_tra set trang_thai='DA_XUAT_BAN' where id=exam;
  reset role;
  update public.tai_lieu set so_trang=1,noi_dung_trich_xuat='Text',ngay_xu_ly=now(),trang_thai_xu_ly='HOAN_TAT' where id=doc;
  insert into public.doan_tai_lieu(tai_lieu_id,noi_dung,trang_bat_dau,trang_ket_thuc,thu_tu) values(doc,'Chunk',1,1,1) returning id into chunk;
  insert into public.cau_hoi_doan_tai_lieu values(q,chunk);
  insert into public.khoa_hoc(giang_vien_id,linh_vuc_id,tieu_de,trang_thai) values(g2,f,'db-test-course2','DA_XUAT_BAN') returning id into k2;
  insert into public.chuong(khoa_hoc_id,tieu_de,thu_tu) values(k2,'db-test-chapter2',1) returning id into c2;
  insert into public.chu_de(chuong_id,ten) values(c2,'db-test-other-topic') returning id into d2;
  insert into public.cau_hoi(chu_de_id,nguoi_tao_id,noi_dung) values(d2,g2,'db-test-other-question') returning id into q2;
  set constraints all immediate; set constraints all deferred;
  perform set_config('request.jwt.claim.sub',h::text,true); set local role authenticated;
  blocked:=false; begin update public.nguoi_dung set vai_tro_id=1 where id=h; exception when insufficient_privilege then blocked:=true; end;
  assert blocked,'03 cannot escalate';
  dk:=public.dang_ky_khoa_hoc(k); attempt:=public.bat_dau_bai(exam);
  perform public.gui_tra_loi(attempt,q,o);
  blocked:=false; begin perform public.gui_tra_loi(attempt,q2,null); exception when raise_exception then blocked:=true; end;
  assert blocked,'13 reject question outside exam';
  blocked:=false; begin update public.luot_lam_bai set tong_diem=99 where id=attempt; exception when insufficient_privilege then blocked:=true; end;
  assert blocked,'14 cannot edit score';
  assert (select count(*)=0 from public.dap_an),'15 cannot read answer';
  blocked:=false; begin perform public.xem_loi_giai(attempt); exception when raise_exception then blocked:=true; end;
  assert blocked,'15 cannot read explanation RPC';
  j:=public.nop_bai(attempt); assert j->>'tong_diem'='1.00' or (j->>'tong_diem')::numeric=1,'grade stored answer';
  perform public.nop_bai(attempt);
  assert (select tong_so_cau_da_lam=1 and abs(xac_suat_thanh_thao-0.5764705882352942)<1e-9 from public.nang_luc_hoc_vien where hoc_vien_id=h and chu_de_id=d),'18 BKT once';
  assert (select count(*)=1 from public.danh_gia_nang_luc where luot_lam_bai_id=attempt),'17 topic evaluation';
  blocked:=false; begin perform public.gui_tra_loi(attempt,q,o2); exception when raise_exception then blocked:=true; end;
  assert blocked,'16 cannot edit after submit';
  reset role; set constraints all immediate; set constraints all deferred;
  insert into public.chu_de_tien_quyet values(d3,d);
  blocked:=false; begin insert into public.chu_de_tien_quyet values(d,d3); set constraints all immediate;
  exception when raise_exception then blocked:=true; end; assert blocked,'20 reject cycle';
  set constraints all deferred;
  insert into public.lo_trinh_hoc_tap(hoc_vien_id,khoa_hoc_id,luot_lam_bai_id,tieu_de) values(h,k,attempt,'db-test-route') returning id into route;
  insert into public.buoc_lo_trinh(lo_trinh_id,thu_tu,loai_buoc,bai_hoc_id) values(route,1,'XEM_BAI_HOC',b) returning id into step;
  perform set_config('request.jwt.claim.sub',h::text,true); set local role service_role;
  perform public.xac_nhan_bai_hoc(h,b); reset role;
  set local role authenticated; perform public.hoan_thanh_buoc(step,null);
  assert (select tien_do_phan_tram=100 from public.dang_ky_khoa_hoc where id=dk),'computed course progress';
  reset role; set constraints all immediate; set constraints all deferred;
  update public.khoa_hoc set embedding=('['||array_to_string(array_fill(1,ARRAY[384]),',')||']')::extensions.vector,
    embedding_model='sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2',embedding_updated_at=now() where id=k;
  set local role anon;
  assert (select count(*)=1 from public.tim_khoa_hoc(('['||array_to_string(array_fill(1,ARRAY[384]),',')||']')::extensions.vector)),'22 vector search';
  reset role;
  perform set_config('request.jwt.claim.sub',h2::text,true); set local role authenticated;
  perform public.dang_ky_khoa_hoc(k); attempt2:=public.bat_dau_bai(exam);
  assert (select count(*)=0 from public.luot_lam_bai where id=attempt),'24 cross-student select blocked';
  blocked:=false; begin perform public.gui_tra_loi(attempt,q,o); exception when raise_exception then blocked:=true; end;
  assert blocked,'24 cross-student write blocked';
  reset role;
  update public.nguoi_dung set trang_thai='BI_KHOA' where id=h2;
  set local role authenticated;
  assert (select count(*)=0 from public.luot_lam_bai),'23 locked user denied';
  blocked:=false; begin perform public.nop_bai(attempt2); exception when insufficient_privilege then blocked:=true; end;
  assert blocked,'23 locked RPC denied'; reset role;
  perform set_config('request.jwt.claim.sub',g2::text,true); set local role authenticated;
  update public.chuong set tieu_de='bad' where id=c; get diagnostics count_n=row_count;
  assert count_n=0,'25 cross-instructor update denied';
  assert (select count(*)=0 from public.danh_gia_nang_luc),'25 cross-course learner data denied';
  reset role;
  perform set_config('request.jwt.claim.sub',a::text,true); set local role authenticated;
  assert (select count(*)=2 from public.luot_lam_bai),'Admin can read'; reset role;
  set constraints all immediate;
  report:=jsonb_build_object('status','PASS','coverage',jsonb_build_array('Auth profile trigger and role spoofing','instructor content creation','PDF metadata and chunks','question moderation','publish exam','enroll/start/answer','cross-exam question denied','score write denied','answer leakage blocked','submit and retry idempotency','BKT and topic evaluation','post-submit immutability','DAG cycle rejected','path with lesson completion','vector search anon','locked account','cross-student isolation','cross-instructor isolation','Admin read'),
   'not_tested',jsonb_build_array('Auth HTTP signup and confirmation','Storage HTTP upload/download/signed URLs','concurrent independent connections','personal practice quiz on hosted (local PASS)'),
   'fixture_rollback',true);
  raise exception using errcode='Z0001',message='Rollback test fixtures';
 exception when sqlstate 'Z0001' then null;
 end;
 perform set_config('app.hosted_test_report',report::text,false);
end $test$;
select current_setting('app.hosted_test_report')::jsonb as hosted_tests,
 (select count(*) from auth.users) as remaining_auth_users,
 (select count(*) from public.khoa_hoc) as remaining_courses,
 (select count(*) from public.luot_lam_bai) as remaining_attempts;
