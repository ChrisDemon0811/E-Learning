-- READ ONLY. Run with db query --remote=derkuplzvtyulpobwyew --read-only --file supabase/preflight.sql.
-- Do not dump rows, user emails, auth secrets or function bodies.
select current_database() as database,current_user as role,version() as postgres_version;
select n.nspname,c.relname,c.relrowsecurity,c.reltuples::bigint as estimated_rows
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','private','supabase_migrations') and c.relkind in ('r','p') order by 1,2;
select extname,extversion,extnamespace::regnamespace::text as schema from pg_extension;
select table_name,column_name,data_type,udt_schema,udt_name,is_nullable,column_default
from information_schema.columns where table_schema='public' order by table_name,ordinal_position;
select conrelid::regclass::text as table_name,conname,contype,pg_get_constraintdef(oid)
from pg_constraint where connamespace='public'::regnamespace;
select tablename,indexname,indexdef from pg_indexes where schemaname='public';
select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where schemaname in ('public','storage');
select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),p.prosecdef,p.proconfig,p.proacl::text
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private');
select tgrelid::regclass::text as table_name,tgname,pg_get_triggerdef(oid) from pg_trigger where not tgisinternal;
select grantee,table_name,privilege_type from information_schema.role_table_grants where table_schema='public';
select grantee,table_name,column_name,privilege_type from information_schema.column_privileges where table_schema='public';
select id,name,public,file_size_limit,allowed_mime_types from storage.buckets;
select count(*) as auth_user_count from auth.users;
-- Exact counts without reading business content; emitted as NOTICE by the CLI.
do $$ declare r record; n bigint; begin
 for r in select tablename from pg_tables where schemaname='public' loop
  execute format('select count(*) from public.%I',r.tablename) into n;
  raise notice 'count public.% = %',r.tablename,n;
 end loop;
end $$;
-- History content must only be queried if the relation exists.
do $$ declare r record; begin
 if to_regclass('supabase_migrations.schema_migrations') is not null then
  for r in execute 'select version,name from supabase_migrations.schema_migrations order by version' loop
    raise notice 'migration % %',r.version,r.name;
  end loop;
 end if;
end $$;
