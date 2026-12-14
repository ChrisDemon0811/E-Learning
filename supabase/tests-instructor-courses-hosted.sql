-- Phase 05 hosted RLS/RPC tests. All fixture writes roll back; no Auth HTTP/concurrency claim.
do $test$
declare
 g uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid(); h uuid:=gen_random_uuid();
 f bigint; f2 bigint; t bigint; t2 bigint; c bigint; d bigint; b bigint; disposable bigint;
 data jsonb; old_revision text; course_id bigint; denied boolean;
begin
 begin
  insert into auth.users(id,email) values(g,'phase05-'||g||'@example.invalid'),(g2,'phase05-'||g2||'@example.invalid'),(h,'phase05-'||h||'@example.invalid');
  update public.nguoi_dung set vai_tro_id=2 where id in(g,g2);
  insert into public.linh_vuc(ten) values('phase05-field-'||g) returning id into f;
  insert into public.linh_vuc(ten) values('phase05-field2-'||g) returning id into f2;
  insert into public.the(ten) values('phase05-tag-'||g) returning id into t;
  insert into public.the(ten) values('phase05-tag2-'||g) returning id into t2;
  perform set_config('request.jwt.claim.sub',g::text,true); set local role authenticated;
  data:=public.luu_khoa_hoc_giang_vien('Phase05 course',f,'Description','CO_BAN',null,array[t,t2]);
  course_id:=(data->>'id')::bigint;
  assert data->>'giang_vien_id'=g::text and data->>'trang_thai'='NHAP' and jsonb_array_length(data->'the')=2,'create owned draft with tags';
  old_revision:=data->>'phien_ban';
  data:=public.luu_khoa_hoc_giang_vien('Phase05 edited',f2,'Description','TRUNG_CAP','https://images.example.org/cover.jpg',array[t2],course_id,old_revision);
  assert (data->>'linh_vuc_id')::bigint=f2 and jsonb_array_length(data->'the')=1,'edit classification and tags';
  denied:=false; begin perform public.luu_khoa_hoc_giang_vien('Stale',f,'Description','CO_BAN',null,'{}',course_id,old_revision);
   exception when sqlstate 'P4509' then denied:=true;end; assert denied,'stale rejected';
  denied:=false; begin perform public.luu_khoa_hoc_giang_vien('Bad tags',f,'Description','CO_BAN',null,array[99999999999::bigint],course_id,data->>'phien_ban');
   exception when sqlstate 'P4513' then denied:=true;end; assert denied,'invalid tag rejected';
  assert public.chi_tiet_khoa_hoc_giang_vien(course_id)->>'tieu_de'='Phase05 edited','failed save atomic';
  denied:=false; begin perform public.doi_trang_thai_khoa_hoc(course_id,'DA_XUAT_BAN',data->>'phien_ban');
   exception when sqlstate 'P4512' then denied:=true;end; assert denied,'empty publish denied';
  denied:=false; begin update public.khoa_hoc set trang_thai='DA_XUAT_BAN' where id=course_id;set constraints all immediate;
   exception when sqlstate 'P4512' then denied:=true;end; assert denied,'direct publish denied';set constraints all deferred;
  perform set_config('request.jwt.claim.sub',g2::text,true);
  denied:=false;begin perform public.chi_tiet_khoa_hoc_giang_vien(course_id);
   exception when sqlstate 'P4504' then denied:=true;end;assert denied,'foreign detail hidden';
  denied:=false;begin perform public.luu_khoa_hoc_giang_vien('Foreign',f,'Desc','CO_BAN',null,'{}',course_id,data->>'phien_ban');
   exception when sqlstate 'P4504' then denied:=true;end;assert denied,'foreign edit denied';
  denied:=false;begin perform public.xoa_khoa_hoc_nhap(course_id,data->>'phien_ban');
   exception when sqlstate 'P4504' then denied:=true;end;assert denied,'foreign delete denied';
  update public.khoa_hoc set tieu_de='Foreign' where id=course_id;assert not found,'RLS foreign update denied';
  perform set_config('request.jwt.claim.sub',h::text,true);
  denied:=false;begin perform public.luu_khoa_hoc_giang_vien('Student course',f);
   exception when insufficient_privilege then denied:=true;end;assert denied,'student denied';
  perform set_config('request.jwt.claim.sub',g::text,true);
  insert into public.chuong(khoa_hoc_id,tieu_de,thu_tu) values(course_id,'Fixture chapter',1) returning id into c;
  insert into public.chu_de(chuong_id,ten) values(c,'Fixture topic') returning id into d;
  insert into public.bai_hoc(chuong_id,chu_de_id,tieu_de,loai_noi_dung,noi_dung,thu_tu) values(c,d,'Fixture lesson','VAN_BAN','Lesson text',1) returning id into b;
  data:=public.doi_trang_thai_khoa_hoc(course_id,'DA_XUAT_BAN',data->>'phien_ban');
  assert data->>'trang_thai'='DA_XUAT_BAN','valid publication';
  denied:=false;begin delete from public.bai_hoc where id=b;set constraints all immediate;
   exception when sqlstate 'P4512' then denied:=true;end;assert denied,'last lesson protected';set constraints all deferred;
  perform set_config('request.jwt.claim.sub',h::text,true);
  perform public.dang_ky_khoa_hoc(course_id);
  perform set_config('request.jwt.claim.sub',g::text,true);
  data:=public.doi_trang_thai_khoa_hoc(course_id,'AN',data->>'phien_ban');
  assert data->>'trang_thai'='AN' and (select count(*)=1 from public.dang_ky_khoa_hoc where khoa_hoc_id=course_id),'hide preserves history';
  denied:=false;begin perform public.xoa_khoa_hoc_nhap(course_id,data->>'phien_ban');
   exception when sqlstate 'P4510' then denied:=true;end;assert denied,'historical course not deleted';
  denied:=false;begin perform public.doi_trang_thai_khoa_hoc(course_id,'NHAP',data->>'phien_ban');
   exception when sqlstate 'P4511' then denied:=true;end;assert denied,'cannot return hidden course to draft';
  data:=public.luu_khoa_hoc_giang_vien('Disposable',f,'Desc','CO_BAN',null,array[t]);disposable:=(data->>'id')::bigint;
  assert public.xoa_khoa_hoc_nhap(disposable,data->>'phien_ban'),'delete unused draft';
  assert not exists(select from public.khoa_hoc_the where khoa_hoc_id=disposable),'only metadata tag links cleaned';
  reset role;update public.nguoi_dung set trang_thai='BI_KHOA' where id=g;
  set local role authenticated;
  denied:=false;begin perform public.chi_tiet_khoa_hoc_giang_vien(course_id);
   exception when insufficient_privilege then denied:=true;end;assert denied,'locked teacher denied';
  reset role;set local role anon;
  denied:=false;begin perform public.chi_tiet_khoa_hoc_giang_vien(course_id);
   exception when insufficient_privilege then denied:=true;end;assert denied,'anon denied';
  reset role;set constraints all immediate;
  raise exception using errcode='P0002',message='phase05_expected_rollback';
 exception when sqlstate 'P0002' then
  if sqlerrm<>'phase05_expected_rollback' then raise;end if;
 end;
 assert not exists(select from auth.users where id in(g,g2,h)),'fixtures rolled back';
 perform set_config('phase05.course_test','PASS',true);
end $test$;
select current_setting('phase05.course_test') as result,(select count(*) from public.khoa_hoc) as remaining_courses,
 (select count(*) from auth.users) as remaining_auth_users;
