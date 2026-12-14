import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { readFileSync,readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite({extensions:{vector}});
const target='8a7dda80-1a60-42a9-aaed-b19c3855759a';
const sql=readFileSync('supabase/operations/bootstrap_first_admin.sql','utf8');
try {
 await db.exec(readFileSync('tests/bootstrap.sql','utf8'));
 for(const file of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${file}`,'utf8'));
 await db.exec('alter table auth.users add column email_confirmed_at timestamptz'); // local Auth shim only
 await assert.rejects(db.exec(sql),/BOOTSTRAP_TARGET_MISSING_OR_UNCONFIRMED/);
 await db.query('insert into auth.users(id,email) values($1,$2)',[target,'bootstrap-fixture@example.invalid']);
 await assert.rejects(db.exec(sql),/BOOTSTRAP_TARGET_MISSING_OR_UNCONFIRMED/);
 await db.query('update auth.users set email_confirmed_at=now() where id=$1',[target]);
 await db.query("update public.nguoi_dung set trang_thai='BI_KHOA' where id=$1",[target]);
 await assert.rejects(db.exec(sql),/BOOTSTRAP_PROFILE_MISSING_OR_LOCKED/);
 await db.query("update public.nguoi_dung set trang_thai='HOAT_DONG' where id=$1",[target]);
 await db.exec(sql);await db.exec(sql);
 assert.equal((await db.query('select vai_tro_id from public.nguoi_dung where id=$1',[target])).rows[0].vai_tro_id,1);
 console.log('PASS: first-admin data operation rejects missing/unconfirmed/locked target; promotes only confirmed target; idempotent');
} finally {await db.close();}
