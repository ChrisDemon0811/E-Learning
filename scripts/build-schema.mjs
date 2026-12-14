import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const old = readFileSync('docs/archive/supabase_hoc_tap_thong_minh.v1.sql', 'utf8');
let tables = old.slice(old.indexOf('create table public.vai_tro'), old.indexOf('-- =====================================================================\n-- PHẦN 2: INDEX'));
// Normalize original Windows line endings before slicing if necessary.
if (!tables || tables.includes('PHẦN 2: INDEX')) {
  const normalized = old.replaceAll('\r\n', '\n');
  tables = normalized.slice(normalized.indexOf('create table public.vai_tro'), normalized.indexOf('-- =====================================================================\n-- PHẦN 2: INDEX'));
}
tables = tables.replaceAll(/on delete (cascade|set null)/gi, 'on delete restrict');
tables = tables.replace(/  -- \(on delete set null[^\n]*\n/g, '  -- RESTRICT bảo toàn tham chiếu bước và lịch sử.\n');
// Practice steps also reference a real, personal quiz, so all answers enter the same history.
tables = tables.replace("and chu_de_id is not null and so_cau_luyen_tap is not null)", "and chu_de_id is not null and so_cau_luyen_tap is not null and bai_kiem_tra_id is not null)");
const header = `-- Schema v2: dành cho Supabase database MỚI; không chạy ghi đè schema đã tồn tại.
-- Nguồn: scripts/build-schema.mjs + supabase/sql/*.sql. npm run build:db
-- Target duy nhất được yêu cầu: derkuplzvtyulpobwyew.
begin;
set local lock_timeout = '10s';
do $$ begin
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
            where n.nspname='public' and c.relkind in ('r','p')) then
    raise exception 'Database đã có bảng public: cần kiểm kê và migration nâng cấp, không dùng khởi tạo';
  end if;
end $$;
do $$ begin
  if exists(select 1 from pg_proc where pronamespace='public'::regnamespace
    and not (proname='rls_auto_enable' and pronargs=0 and prorettype='event_trigger'::regtype))
    or exists(select 1 from pg_class where relnamespace='public'::regnamespace)
    or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private')
    or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private') then
    raise exception 'Public/private đã có object khác: cần audit trước khởi tạo';
  end if;
end $$;
do $$ begin
  if exists(select 1 from pg_policies where schemaname='storage' and tablename='objects') then
    raise exception 'Storage đã có policy: cần kiểm kê trước khi thay đổi quyền bucket';
  end if;
end $$;
create schema if not exists extensions;
create extension if not exists vector with schema extensions;
do $$ begin
  if not exists(select 1 from pg_extension e join pg_namespace n on n.oid=e.extnamespace
                where e.extname='vector' and n.nspname='extensions') then
    raise exception 'vector đã ở schema khác: cần migration riêng, không tự di chuyển extension';
  end if;
end $$;
create schema if not exists private;
revoke all on schema private from public;
alter default privileges in schema private revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public;
`;
const full = header + tables + readdirSync('supabase/sql').filter(n=>n.endsWith('.sql')).sort().map(n=>readFileSync(`supabase/sql/${n}`,'utf8')).join('\n')+'\ncommit;\n';
writeFileSync('supabase_hoc_tap_thong_minh.sql', full);
const migrations = readdirSync('supabase/migrations').filter(n=>n.endsWith('_khoi_tao_hoc_tap_an_toan.sql'));
if(migrations.length!==1) throw Error('Expected one CLI-created initial migration');
writeFileSync(`supabase/migrations/${migrations[0]}`, full);
console.log(`Built schema and ${migrations[0]}`);
