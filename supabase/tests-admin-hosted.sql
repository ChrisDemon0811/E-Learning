-- Phase 04: real PostgreSQL permissions/RLS/RPC. Entire fixture subtransaction rolls back.
-- No Auth HTTP user/token is created. Not a multi-session concurrency test.
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); h uuid:=gen_random_uuid();
 f bigint; t bigint; k bigint; p jsonb; blocked boolean; roles_before bigint;
begin
 select count(*) into roles_before from public.nguoi_dung where vai_tro_id=1 and trang_thai='HOAT_DONG';
 begin
  insert into auth.users(id,email,raw_user_meta_data) values
   (a,'phase04-'||a||'@example.invalid','{"ho_ten":"Phase04 Alpha"}'),
   (b,'phase04-'||b||'@example.invalid','{"ho_ten":"Phase04 Beta"}'),
   (g,'phase04-'||g||'@example.invalid','{"ho_ten":"Phase04 Teacher"}'),
   (h,'phase04-'||h||'@example.invalid','{"ho_ten":"Phase04 Student","vai_tro_id":1}');
  assert (select vai_tro_id=3 from public.nguoi_dung where id=h), 'metadata cannot elevate';
  update public.nguoi_dung set vai_tro_id=1 where id in(a,b);
  update public.nguoi_dung set vai_tro_id=2 where id=g;
  perform set_config('request.jwt.claim.sub',a::text,true); set local role authenticated;
  p:=public.quan_tri_danh_sach_nguoi_dung('Phase04','HOC_VIEN','HOAT_DONG',1,1);
  assert (p->>'total')::integer=1 and p->'items'->0->>'id'=h::text, 'search/filter/page';
  p:=public.quan_tri_danh_sach_nguoi_dung(h::text,null,null,1,20);
  assert (p->>'total')::integer=1, 'email search';
  assert public.quan_tri_chi_tiet_nguoi_dung(g)->>'ma_vai_tro'='GIANG_VIEN', 'admin detail';
  assert (public.quan_tri_thong_ke_nguoi_dung()->>'total')::integer>=4, 'statistics';
  p:=public.quan_tri_cap_nhat_nguoi_dung(h,'HOC_VIEN','HOAT_DONG','GIANG_VIEN');
  assert p->>'ma_vai_tro'='GIANG_VIEN', 'valid role';
  blocked:=false; begin perform public.quan_tri_cap_nhat_nguoi_dung(h,'HOC_VIEN','HOAT_DONG','ADMIN');
   exception when sqlstate 'P4409' then blocked:=true; end; assert blocked,'stale rejected';
  perform public.quan_tri_cap_nhat_nguoi_dung(h,'GIANG_VIEN','HOAT_DONG','HOC_VIEN','BI_KHOA');
  perform set_config('request.jwt.claim.sub',h::text,true);
  blocked:=false; begin perform public.quan_tri_thong_ke_nguoi_dung();
   exception when insufficient_privilege then blocked:=true; end; assert blocked,'locked denied';
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.quan_tri_cap_nhat_nguoi_dung(h,'HOC_VIEN','BI_KHOA',null,'HOAT_DONG');
  blocked:=false; begin perform public.quan_tri_cap_nhat_nguoi_dung(a,'ADMIN','HOAT_DONG','HOC_VIEN');
   exception when sqlstate 'P4411' then blocked:=true; end; assert blocked,'self access rejected';
  insert into public.linh_vuc(ten,mo_ta) values('Phase04-'||a,'fixture') returning id into f;
  insert into public.the(ten) values('Phase04-'||a) returning id into t;
  update public.linh_vuc set mo_ta='updated' where id=f;
  update public.the set ten='Phase04-edited-'||a where id=t;
  blocked:=false; begin insert into public.the(ten) values('Phase04-edited-'||a);
   exception when unique_violation then blocked:=true; end; assert blocked,'duplicate tag rejected';
  reset role;
  insert into public.khoa_hoc(giang_vien_id,linh_vuc_id,tieu_de) values(g,f,'Phase04 fixture') returning id into k;
  insert into public.khoa_hoc_the values(k,t);
  set local role authenticated;
  blocked:=false; begin delete from public.linh_vuc where id=f;
   exception when foreign_key_violation then blocked:=true; end; assert blocked,'referenced field denied';
  blocked:=false; begin delete from public.the where id=t;
   exception when restrict_violation or foreign_key_violation then blocked:=true; end; assert blocked,'referenced tag denied';
  blocked:=false; begin
   perform public.quan_tri_cap_nhat_nguoi_dung(g,'GIANG_VIEN','HOAT_DONG','ADMIN');
   set constraints all immediate;
   exception when raise_exception then blocked:=true;
  end; assert blocked,'role history constraint'; set constraints all deferred;
  perform set_config('request.jwt.claim.sub',g::text,true);
  blocked:=false; begin perform public.quan_tri_danh_sach_nguoi_dung();
   exception when insufficient_privilege then blocked:=true; end; assert blocked,'teacher admin RPC denied';
  perform set_config('request.jwt.claim.sub',h::text,true);
  blocked:=false; begin perform public.quan_tri_cap_nhat_nguoi_dung(h,'HOC_VIEN','HOAT_DONG','ADMIN');
   exception when insufficient_privilege then blocked:=true; end; assert blocked,'student escalation denied';
  blocked:=false; begin insert into public.linh_vuc(ten) values('Phase04-denied-'||h);
   exception when insufficient_privilege then blocked:=true; end; assert blocked,'student category denied';
  reset role;
  delete from public.khoa_hoc_the where khoa_hoc_id=k; delete from public.khoa_hoc where id=k;
  perform set_config('request.jwt.claim.sub',a::text,true); set local role authenticated;
  delete from public.linh_vuc where id=f; assert found,'unused field deleted';
  delete from public.the where id=t; assert found,'unused tag deleted';
  reset role;
  if roles_before=0 then
   blocked:=false; begin update public.nguoi_dung set trang_thai='BI_KHOA' where id in(a,b);
    exception when sqlstate 'P4410' then blocked:=true; end; assert blocked,'bulk last admin protected';
   update public.nguoi_dung set vai_tro_id=3 where id=b;
   blocked:=false; begin update public.nguoi_dung set vai_tro_id=3 where id=a;
    exception when sqlstate 'P4410' then blocked:=true; end; assert blocked,'last admin demotion protected';
   blocked:=false; begin update public.nguoi_dung set trang_thai='BI_KHOA' where id=a;
    exception when sqlstate 'P4410' then blocked:=true; end; assert blocked,'last admin lock protected';
   blocked:=false; begin delete from public.nguoi_dung where id=a;
    exception when sqlstate 'P4410' then blocked:=true; end; assert blocked,'last admin deletion protected';
  end if;
  set local role anon;
  blocked:=false; begin perform public.quan_tri_thong_ke_nguoi_dung();
   exception when insufficient_privilege then blocked:=true; end; assert blocked,'anon denied';
  reset role; set constraints all immediate;
  raise exception using errcode='P0002',message='phase04_expected_rollback';
 exception when sqlstate 'P0002' then
  if sqlerrm<>'phase04_expected_rollback' then raise; end if;
 end;
 assert not exists(select from auth.users where id in(a,b,g,h)), 'fixtures rolled back';
 perform set_config('phase04.admin_test','PASS',true);
 perform set_config('phase04.last_admin_test',case when roles_before=0 then 'PASS' else 'NOT RUN: existing admins' end,true);
end $test$;
select current_setting('phase04.admin_test') as result,current_setting('phase04.last_admin_test') as last_admin,
 (select count(*) from auth.users) as auth_users_after;
