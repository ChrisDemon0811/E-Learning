-- Phase 06. Fixture-only, all row writes rolled back; no Auth email/HTTP session creation.
-- Run on the approved project only, AFTER the Phase 06 migration.
do $test$
declare
 g uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid(); h uuid:=gen_random_uuid();
 f bigint; k bigint; c1 bigint; c2 bigint; t1 bigint; t2 bigint; l1 bigint; l2 bigint; dk bigint;
 data jsonb; old_revision text; denied boolean;
 users_before bigint; courses_before bigint;
begin
 select count(*) into users_before from auth.users;
 select count(*) into courses_before from public.khoa_hoc;
 begin
  insert into auth.users(id,email) values(g,'phase06-'||g||'@example.invalid'),
   (g2,'phase06-'||g2||'@example.invalid'),(h,'phase06-'||h||'@example.invalid');
  update public.nguoi_dung set vai_tro_id=2 where id in(g,g2);
  insert into public.linh_vuc(ten) values('phase06-field-'||g) returning id into f;
  perform set_config('request.jwt.claim.sub',g::text,true);set local role authenticated;
  data:=public.luu_khoa_hoc_giang_vien('Phase06 fixture',f,'Description');k:=(data->>'id')::bigint;
  data:=public.noi_dung_khoa_hoc_giang_vien(k);
  assert data->>'owner_id'=g::text and data->'chapters'='[]'::jsonb,'owned empty curriculum';
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision','{"op":"chapter_save","title":"Chapter one"}');
  c1:=(data#>>'{chapters,0,id}')::bigint;old_revision:=data->>'revision';
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision','{"op":"chapter_save","title":"Chapter two"}');
  c2:=(data#>>'{chapters,1,id}')::bigint;
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,old_revision,'{"op":"chapter_save","title":"Stale"}');
   exception when sqlstate 'P4609' then denied:=true;end;assert denied,'stale rejected';
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','topic_save','chapter_id',c1,'name','Topic one','description','Description'));
  t1:=(data#>>'{chapters,0,topics,0,id}')::bigint;
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','topic_save','chapter_id',c2,'name','Topic two'));
  t2:=(data#>>'{chapters,1,topics,0,id}')::bigint;
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','prerequisites','id',t2,'prerequisite_ids',jsonb_build_array(t1)));
  assert data#>'{chapters,1,topics,0,prerequisite_ids}'=jsonb_build_array(t1),'cross chapter in same course allowed';
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','prerequisites','id',t1,'prerequisite_ids',jsonb_build_array(t2)));
   exception when sqlstate 'P4606' then denied:=true;end;assert denied,'cycle rejected atomically';
  assert public.noi_dung_khoa_hoc_giang_vien(k)#>'{chapters,0,topics,0,prerequisite_ids}'='[]'::jsonb,'cycle left graph unchanged';
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_save','chapter_id',c1,'topic_id',t1,'title','Text','kind','VAN_BAN','content','Plain text','duration_minutes',60));
  l1:=(data#>>'{chapters,0,lessons,0,id}')::bigint;
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_save','chapter_id',c1,'title','Video','kind','VIDEO','url','https://media.example.org/video.mp4'));
  l2:=(data#>>'{chapters,0,lessons,1,id}')::bigint;
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_save','id',l2,'chapter_id',c1,'topic_id',t1,'title','Document','kind','TAI_LIEU','url','https://docs.example.org/a.pdf'));
  assert data#>>'{chapters,0,lessons,1,kind}'='TAI_LIEU','three content types and topic assignment supported';
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_save','id',l2,'chapter_id',c1,'topic_id',t2,'title','Invalid','kind','VAN_BAN','content','Bad'));
   exception when sqlstate 'P4607' then denied:=true;end;assert denied,'topic outside chapter rejected';
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_save','chapter_id',c1,'title','Unsafe','kind','VIDEO','url','javascript:alert(1)'));
   exception when sqlstate 'P4622' then denied:=true;end;assert denied,'unsafe URL rejected';
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_order','chapter_id',c1,'ordered_ids',jsonb_build_array(l2,l1)));
  assert (data#>>'{chapters,0,lessons,0,id}')::bigint=l2,'lesson swap without UNIQUE collision';
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','chapter_order','ordered_ids',jsonb_build_array(c2,c1)));
  assert (data#>>'{chapters,0,id}')::bigint=c2,'chapter swap without UNIQUE collision';
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','chapter_order','ordered_ids',jsonb_build_array(c1)));
   exception when sqlstate 'P4607' then denied:=true;end;assert denied,'partial reorder rejected';
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','chapter_delete','id',c1));
   exception when foreign_key_violation or restrict_violation then denied:=true;end;assert denied,'nonempty chapter protected';
  perform set_config('request.jwt.claim.sub',g2::text,true);
  denied:=false;begin perform public.noi_dung_khoa_hoc_giang_vien(k);
   exception when sqlstate 'P4504' then denied:=true;end;assert denied,'foreign teacher read rejected';
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision','{"op":"chapter_save","title":"Hack"}');
   exception when sqlstate 'P4504' then denied:=true;end;assert denied,'foreign teacher write rejected';
  update public.chuong set tieu_de='Hack' where id=c1;assert not found,'raw RLS rejects foreign update';
  perform set_config('request.jwt.claim.sub',h::text,true);
  denied:=false;begin perform public.noi_dung_khoa_hoc_giang_vien(k);
   exception when insufficient_privilege then denied:=true;end;assert denied,'student read denied';
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision','{"op":"chapter_save","title":"Student"}');
   exception when insufficient_privilege then denied:=true;end;assert denied,'student write denied';
  reset role;
  insert into public.dang_ky_khoa_hoc(hoc_vien_id,khoa_hoc_id) values(h,k) returning id into dk;
  insert into public.tien_do_bai_hoc(dang_ky_khoa_hoc_id,bai_hoc_id) values(dk,l1);
  perform set_config('request.jwt.claim.sub',g::text,true);set local role authenticated;
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_save','id',l1,'chapter_id',c1,'title','Rewrite history','kind','VAN_BAN','content','Changed'));
   exception when sqlstate 'P4608' then denied:=true;end;assert denied,'historical lesson edit denied';
  denied:=false;begin perform public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_delete','id',l1));
   exception when foreign_key_violation or restrict_violation then denied:=true;end;assert denied,'historical lesson delete denied';
  denied:=false;begin update public.bai_hoc set noi_dung='Raw rewrite' where id=l1;
   exception when sqlstate 'P4608' then denied:=true;end;assert denied,'raw history overwrite denied';
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_order','chapter_id',c1,'ordered_ids',jsonb_build_array(l1,l2)));
  assert (data#>>'{chapters,1,lessons,0,id}')::bigint=l1,'reorder preserves lesson history';
  data:=public.sua_noi_dung_khoa_hoc(k,data->>'revision',jsonb_build_object('op','lesson_delete','id',l2));
  assert jsonb_array_length(data#>'{chapters,1,lessons}')=1,'unused lesson deletable';
  reset role;update public.nguoi_dung set trang_thai='BI_KHOA' where id=g;set local role authenticated;
  denied:=false;begin perform public.noi_dung_khoa_hoc_giang_vien(k);
   exception when insufficient_privilege then denied:=true;end;assert denied,'locked instructor denied';
  reset role;set local role anon;
  denied:=false;begin perform public.noi_dung_khoa_hoc_giang_vien(k);
   exception when insufficient_privilege then denied:=true;end;assert denied,'anon denied';
  reset role;set constraints all immediate;
  raise exception using errcode='P0002',message='phase06_expected_rollback';
 exception when sqlstate 'P0002' then
  if sqlerrm<>'phase06_expected_rollback' then raise;end if;
 end;
 assert (select count(*)=users_before from auth.users),'Auth fixtures rolled back';
 assert (select count(*)=courses_before from public.khoa_hoc),'course fixtures rolled back';
 assert not exists(select from auth.users where id in(g,g2,h)),'fixture accounts absent';
 perform set_config('phase06.curriculum_test','PASS',true);
end $test$;
select current_setting('phase06.curriculum_test') as result,(select count(*) from public.khoa_hoc) as remaining_courses,
 (select count(*) from auth.users) as remaining_auth_users;
