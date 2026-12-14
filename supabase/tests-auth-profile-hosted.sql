-- Phase 03: hosted database role tests; all fixture writes roll back.
-- This does not emulate Auth HTTP/email or issue a Supabase access token.
do $test$
declare
 a uuid := gen_random_uuid();
 b uuid := gen_random_uuid();
 p jsonb;
 denied boolean;
 role_id integer;
begin
 begin
  insert into auth.users(id,email,raw_user_meta_data) values
   (a,'phase03-a-'||a||'@example.invalid','{"ho_ten":"Phase03 fixture","vai_tro_id":1}'),
   (b,'phase03-b-'||b||'@example.invalid','{}');
  assert (select vai_tro_id=3 from public.nguoi_dung where id=a), 'default student ignores metadata';
  perform set_config('request.jwt.claim.sub',a::text,true);
  set local role authenticated;
  p := public.ho_so_cua_toi();
  assert p->>'id'=a::text and p->>'ma_vai_tro'='HOC_VIEN', 'own profile only';
  assert (select count(*)=0 from public.nguoi_dung where id=b), 'other profile hidden';
  update public.nguoi_dung set ho_ten='Updated fixture' where id=a;
  assert public.ho_so_cua_toi()->>'ho_ten'='Updated fixture', 'allowed profile update';
  denied:=false;
  begin update public.nguoi_dung set vai_tro_id=1 where id=a;
   exception when insufficient_privilege then denied:=true;
  end;
  assert denied, 'role update denied';
  reset role;
  update public.nguoi_dung set trang_thai='BI_KHOA' where id=a;
  set local role authenticated;
  assert public.ho_so_cua_toi()->>'trang_thai'='BI_KHOA', 'own locked status available to guard';
  update public.nguoi_dung set ho_ten='Blocked fixture' where id=a;
  assert not found, 'locked account cannot update';
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert public.ho_so_cua_toi()->>'id'=b::text, 'no cross-user cached profile';
  reset role;
  for role_id in 1..3 loop
   update public.nguoi_dung set vai_tro_id=role_id where id=b;
   perform set_config('request.jwt.claim.sub',b::text,true);
   set local role authenticated;
   assert public.ho_so_cua_toi()->>'ma_vai_tro' =
    case role_id when 1 then 'ADMIN' when 2 then 'GIANG_VIEN' else 'HOC_VIEN' end,
    'profile returns current database role';
   reset role;
  end loop;
  set local role anon;
  denied:=false;
  begin perform public.ho_so_cua_toi();
   exception when insufficient_privilege then denied:=true;
  end;
  assert denied, 'anon execute denied';
  reset role;
  set constraints all immediate;
  raise exception using errcode='P0002', message='phase03_expected_rollback';
 exception when sqlstate 'P0002' then
  if sqlerrm <> 'phase03_expected_rollback' then raise; end if;
 end;
 assert not exists(select from auth.users where id in(a,b)), 'fixtures rolled back';
 perform set_config('phase03.auth_profile_test','PASS',true);
end $test$;
select current_setting('phase03.auth_profile_test') as result,
       (select count(*) from auth.users) as remaining_auth_users;
