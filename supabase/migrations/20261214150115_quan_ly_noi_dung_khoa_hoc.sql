-- Phase 06: curriculum transactions; no new tables, columns, buckets or RLS changes.
begin;
set local lock_timeout='10s';

-- Only lesson topics may change, before any learning evidence exists. Parent/ID stay fixed.
create function private.bao_toan_bai_hoc() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if new.id<>old.id or new.chuong_id<>old.chuong_id then
   raise exception using errcode='P4607',message='IMMUTABLE_LESSON_PARENT'; end if;
  if (to_jsonb(new)-'thu_tu') is distinct from (to_jsonb(old)-'thu_tu') and
    (exists(select 1 from public.tien_do_bai_hoc where bai_hoc_id=old.id)
     or exists(select 1 from public.buoc_lo_trinh where bai_hoc_id=old.id)) then
   raise exception using errcode='P4608',message='LESSON_HISTORY_IMMUTABLE'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 if length(btrim(new.tieu_de)) not between 1 and 200 or length(coalesce(new.noi_dung,''))>100000
  or (new.thoi_luong is not null and new.thoi_luong not between 1 and 1440) then
  raise exception using errcode='P4622',message='INVALID_LESSON'; end if;
 if new.duong_dan is not null and (length(new.duong_dan)>2048
  or new.duong_dan !~ '^https://([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,63}(/[^[:space:]?#\\]*)?$'
  or new.duong_dan ~* '^https://[^/]+\.(local|internal|localhost|test|invalid)(/|$)') then
  raise exception using errcode='P4622',message='UNSAFE_LESSON_URL'; end if;
 if new.chu_de_id is not null and not exists(select 1 from public.chu_de d
     where d.id=new.chu_de_id and d.chuong_id=new.chuong_id) then
  raise exception using errcode='P4607',message='TOPIC_OUTSIDE_CHAPTER'; end if;
 return new;
end $$;
create or replace trigger bao_toan before insert or update or delete on public.bai_hoc
 for each row execute function private.bao_toan_bai_hoc();
revoke all on function private.bao_toan_bai_hoc() from public,anon,authenticated,service_role;

create function public.noi_dung_khoa_hoc_giang_vien(p_khoa_hoc_id bigint) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if private.vai_tro_hien_tai() is distinct from 'GIANG_VIEN' then
  raise exception using errcode='42501',message='INSTRUCTOR_REQUIRED'; end if;
 select jsonb_build_object('course_id',k.id,'owner_id',k.giang_vien_id,'title',k.tieu_de,
  'chapters',coalesce((select jsonb_agg(jsonb_build_object(
   'id',c.id,'title',c.tieu_de,'position',c.thu_tu,
   'topics',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'chapter_id',d.chuong_id,
     'name',d.ten,'description',d.mo_ta,'prerequisite_ids',coalesce((select jsonb_agg(x.chu_de_tien_quyet_id
       order by x.chu_de_tien_quyet_id) from public.chu_de_tien_quyet x where x.chu_de_id=d.id),'[]'::jsonb))
     order by d.id) from public.chu_de d where d.chuong_id=c.id),'[]'::jsonb),
   'lessons',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'chapter_id',b.chuong_id,
     'topic_id',b.chu_de_id,'title',b.tieu_de,'kind',b.loai_noi_dung,'content',b.noi_dung,
     'url',b.duong_dan,'duration_minutes',b.thoi_luong,'position',b.thu_tu) order by b.thu_tu,b.id)
     from public.bai_hoc b where b.chuong_id=c.id),'[]'::jsonb)) order by c.thu_tu,c.id)
    from public.chuong c where c.khoa_hoc_id=k.id),'[]'::jsonb)) into result
 from public.khoa_hoc k where k.id=p_khoa_hoc_id and k.giang_vien_id=(select auth.uid());
 if result is null then raise exception using errcode='P4504',message='COURSE_NOT_FOUND'; end if;
 return result || jsonb_build_object('revision',md5(result::text));
end $$;

-- One command per transaction, full-set reorders and prerequisite replacement are atomic.
create function public.sua_noi_dung_khoa_hoc(p_khoa_hoc_id bigint,p_phien_ban text,p_lenh jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare data jsonb; op text; node_id bigint; chapter_id bigint; topic_id bigint; ids bigint[];
 allowed text[]; expected bigint[]; title text; description text;
begin
 if current_setting('transaction_isolation')<>'read committed' then
  raise exception using errcode='P4622',message='READ_COMMITTED_REQUIRED'; end if;
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 data:=public.noi_dung_khoa_hoc_giang_vien(p_khoa_hoc_id);
 if p_phien_ban is distinct from data->>'revision' then
  raise exception using errcode='P4609',message='STALE_CURRICULUM'; end if;
 if p_lenh is null or jsonb_typeof(p_lenh)<>'object' then
  raise exception using errcode='P4622',message='INVALID_COMMAND'; end if;
 op:=p_lenh->>'op';
 allowed:=case op
  when 'chapter_save' then array['op','id','title']
  when 'chapter_delete' then array['op','id']
  when 'chapter_order' then array['op','ordered_ids']
  when 'topic_save' then array['op','id','chapter_id','name','description']
  when 'topic_delete' then array['op','id']
  when 'prerequisites' then array['op','id','prerequisite_ids']
  when 'lesson_save' then array['op','id','chapter_id','topic_id','title','kind','content','url','duration_minutes']
  when 'lesson_delete' then array['op','id']
  when 'lesson_order' then array['op','chapter_id','ordered_ids'] else null end;
 if allowed is null or exists(select 1 from jsonb_object_keys(p_lenh) x where not x=any(allowed)) then
  raise exception using errcode='P4622',message='INVALID_COMMAND_FIELDS'; end if;
 node_id:=(p_lenh->>'id')::bigint; chapter_id:=(p_lenh->>'chapter_id')::bigint;
 if (node_id is not null and node_id<=0) or (chapter_id is not null and chapter_id<=0) then
  raise exception using errcode='P4622',message='INVALID_ID'; end if;
 if chapter_id is not null and not exists(select 1 from public.chuong
   where id=chapter_id and khoa_hoc_id=p_khoa_hoc_id) then
  raise exception using errcode='P4607',message='CHAPTER_OUTSIDE_COURSE'; end if;
 if node_id is not null then
  if op like 'chapter_%' and not exists(select 1 from public.chuong where id=node_id and khoa_hoc_id=p_khoa_hoc_id)
   or (op like 'topic_%' or op='prerequisites') and not exists(select 1 from public.chu_de d join public.chuong c
      on c.id=d.chuong_id where d.id=node_id and c.khoa_hoc_id=p_khoa_hoc_id
      and (chapter_id is null or d.chuong_id=chapter_id))
   or op like 'lesson_%' and not exists(select 1 from public.bai_hoc b join public.chuong c
      on c.id=b.chuong_id where b.id=node_id and c.khoa_hoc_id=p_khoa_hoc_id
      and (chapter_id is null or b.chuong_id=chapter_id)) then
   raise exception using errcode='P4604',message='CURRICULUM_NODE_NOT_FOUND'; end if;
 end if;
 if op in ('chapter_delete','topic_delete','lesson_delete','prerequisites') and node_id is null then
  raise exception using errcode='P4622',message='MISSING_NODE'; end if;
 if op in ('topic_save','lesson_save','lesson_order') and chapter_id is null then
  raise exception using errcode='P4622',message='MISSING_CHAPTER'; end if;
 if op in ('chapter_order','lesson_order','prerequisites') then
  if jsonb_typeof(p_lenh->case when op='prerequisites' then 'prerequisite_ids' else 'ordered_ids' end)
     is distinct from 'array' then raise exception using errcode='P4622',message='INVALID_IDS'; end if;
  select coalesce(array_agg(value::bigint),'{}'::bigint[]) into ids from jsonb_array_elements_text(
    p_lenh->case when op='prerequisites' then 'prerequisite_ids' else 'ordered_ids' end);
  if cardinality(ids)>5000 or exists(select 1 from unnest(ids) x where x is null or x<=0)
   or cardinality(ids)<>(select count(distinct x) from unnest(ids) x) then
   raise exception using errcode='P4622',message='DUPLICATE_OR_INVALID_IDS'; end if;
 end if;
 case op
 when 'chapter_save' then
  title:=btrim(p_lenh->>'title');
  if title is null or length(title) not between 1 and 200 then
   raise exception using errcode='P4622',message='INVALID_TITLE'; end if;
  if node_id is null then
   insert into public.chuong(khoa_hoc_id,tieu_de,thu_tu) select p_khoa_hoc_id,title,coalesce(max(thu_tu),0)+1
    from public.chuong where khoa_hoc_id=p_khoa_hoc_id;
  else update public.chuong set tieu_de=title where id=node_id; end if;
 when 'chapter_delete' then delete from public.chuong where id=node_id;
 when 'chapter_order' then
  select coalesce(array_agg(id),'{}'::bigint[]) into expected from public.chuong where khoa_hoc_id=p_khoa_hoc_id;
  if not (ids @> expected and expected @> ids) then raise exception using errcode='P4607',message='ORDER_MUST_CONTAIN_ALL_CHAPTERS'; end if;
  update public.chuong c set thu_tu=x.n from unnest(ids) with ordinality x(id,n) where c.id=x.id;
 when 'topic_save' then
  title:=btrim(p_lenh->>'name'); description:=p_lenh->>'description';
  if title is null or length(title) not between 1 and 200 or length(coalesce(description,''))>10000 then
   raise exception using errcode='P4622',message='INVALID_TOPIC'; end if;
  if node_id is null then insert into public.chu_de(chuong_id,ten,mo_ta) values(chapter_id,title,description);
  else update public.chu_de set ten=title,mo_ta=description where id=node_id; end if;
 when 'topic_delete' then delete from public.chu_de where id=node_id;
 when 'prerequisites' then
  if node_id=any(ids) or exists(select 1 from unnest(ids) x where not exists(select 1 from public.chu_de d
    join public.chuong c on c.id=d.chuong_id where d.id=x and c.khoa_hoc_id=p_khoa_hoc_id)) then
   raise exception using errcode='P4607',message='PREREQUISITES_OUTSIDE_COURSE_OR_SELF'; end if;
  delete from public.chu_de_tien_quyet where chu_de_id=node_id and not chu_de_tien_quyet_id=any(ids);
  insert into public.chu_de_tien_quyet select node_id,x from unnest(ids) x
   where not exists(select 1 from public.chu_de_tien_quyet where chu_de_id=node_id and chu_de_tien_quyet_id=x);
  if exists(with recursive g(a,b) as (
   select chu_de_id,chu_de_tien_quyet_id from public.chu_de_tien_quyet
   union select g.a,x.chu_de_tien_quyet_id from g join public.chu_de_tien_quyet x on x.chu_de_id=g.b
  ) select 1 from g where a=b) then raise exception using errcode='P4606',message='PREREQUISITE_CYCLE'; end if;
 when 'lesson_save' then
  title:=btrim(p_lenh->>'title'); topic_id:=(p_lenh->>'topic_id')::bigint;
  if title is null or length(title) not between 1 and 200 or (p_lenh->>'kind') is null
   or (p_lenh->>'kind') not in ('VAN_BAN','VIDEO','TAI_LIEU') then
   raise exception using errcode='P4622',message='INVALID_LESSON'; end if;
  if topic_id is not null and not exists(select 1 from public.chu_de where id=topic_id and chuong_id=chapter_id) then
   raise exception using errcode='P4607',message='TOPIC_OUTSIDE_CHAPTER'; end if;
  if node_id is null then
   insert into public.bai_hoc(chuong_id,chu_de_id,tieu_de,loai_noi_dung,noi_dung,duong_dan,thoi_luong,thu_tu)
    select chapter_id,topic_id,title,p_lenh->>'kind',p_lenh->>'content',p_lenh->>'url',
     (p_lenh->>'duration_minutes')::integer,coalesce(max(thu_tu),0)+1 from public.bai_hoc where chuong_id=chapter_id;
  else update public.bai_hoc set chu_de_id=topic_id,tieu_de=title,loai_noi_dung=p_lenh->>'kind',
   noi_dung=p_lenh->>'content',duong_dan=p_lenh->>'url',thoi_luong=(p_lenh->>'duration_minutes')::integer where id=node_id; end if;
 when 'lesson_delete' then delete from public.bai_hoc where id=node_id;
 when 'lesson_order' then
  select coalesce(array_agg(id),'{}'::bigint[]) into expected from public.bai_hoc where chuong_id=chapter_id;
  if not (ids @> expected and expected @> ids) then raise exception using errcode='P4607',message='ORDER_MUST_CONTAIN_ALL_LESSONS'; end if;
  update public.bai_hoc b set thu_tu=x.n from unnest(ids) with ordinality x(id,n) where b.id=x.id;
 end case;
 return public.noi_dung_khoa_hoc_giang_vien(p_khoa_hoc_id);
end $$;
revoke all on function public.noi_dung_khoa_hoc_giang_vien(bigint),public.sua_noi_dung_khoa_hoc(bigint,text,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.noi_dung_khoa_hoc_giang_vien(bigint),public.sua_noi_dung_khoa_hoc(bigint,text,jsonb) to authenticated;
commit;
