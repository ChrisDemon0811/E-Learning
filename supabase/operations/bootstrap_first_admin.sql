-- One-time DATA operation, not a schema migration or public bootstrap API.
-- Requires explicit owner approval for this exact confirmed Auth UUID.
-- No email/password/token/key is stored here. Run only on derkuplzvtyulpobwyew.
do $bootstrap$
declare
 target_id constant uuid := '8a7dda80-1a60-42a9-aaed-b19c3855759a';
 target public.nguoi_dung;
begin
 if current_setting('transaction_isolation')<>'read committed' then
  raise exception 'BOOTSTRAP_REQUIRES_READ_COMMITTED';
 end if;
 perform set_config('lock_timeout','10s',true);
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 if not exists(select 1 from auth.users where id=target_id and email_confirmed_at is not null) then
  raise exception 'BOOTSTRAP_TARGET_MISSING_OR_UNCONFIRMED';
 end if;
 select * into target from public.nguoi_dung where id=target_id for update;
 if not found or target.trang_thai<>'HOAT_DONG' then
  raise exception 'BOOTSTRAP_PROFILE_MISSING_OR_LOCKED';
 end if;
 if target.vai_tro_id=1 then return; end if; -- already applied: no further change
 if target.vai_tro_id<>3 or exists(select 1 from public.nguoi_dung where vai_tro_id=1) then
  raise exception 'BOOTSTRAP_ONLY_FOR_FIRST_ADMIN';
 end if;
 update public.nguoi_dung set vai_tro_id=1 where id=target_id;
end $bootstrap$;
