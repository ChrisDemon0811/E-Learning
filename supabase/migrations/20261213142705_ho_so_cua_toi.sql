-- Phase 03: read only the calling Auth user's profile/role/status.
-- No table, policy or existing trigger changes. Approval required before hosted apply.
begin;
create function private.ho_so_cua_toi() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'id',n.id,'email',n.email,'ho_ten',n.ho_ten,'ma_vai_tro',v.ma_vai_tro,
  'trang_thai',n.trang_thai,'anh_dai_dien',n.anh_dai_dien,'trinh_do',n.trinh_do,
  'muc_tieu_hoc_tap',n.muc_tieu_hoc_tap,'hoc_vi',n.hoc_vi,
  'chuyen_mon',n.chuyen_mon,'gioi_thieu',n.gioi_thieu)
 from public.nguoi_dung n join public.vai_tro v on v.id=n.vai_tro_id
 where n.id=(select auth.uid()) and (select auth.uid()) is not null
$$;
create function public.ho_so_cua_toi() returns jsonb
language sql stable security invoker set search_path='' as $$
 select private.ho_so_cua_toi()
$$;
revoke all on function public.ho_so_cua_toi(),private.ho_so_cua_toi()
 from public,anon,authenticated,service_role;
grant execute on function public.ho_so_cua_toi(),private.ho_so_cua_toi() to authenticated;
commit;
