import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite({extensions:{vector}});
try {
 await db.exec(readFileSync('tests/bootstrap.sql','utf8'));
 await db.exec(readFileSync('supabase_hoc_tap_thong_minh.sql','utf8'));
 const name=readdirSync('supabase/migrations').find(n=>n.endsWith('_ho_so_cua_toi.sql'));
 await db.exec(readFileSync(`supabase/migrations/${name}`,'utf8'));
 const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
 await db.query('insert into auth.users(id,email) values($1,$2),($3,$4)',[a,'a@example.invalid',b,'b@example.invalid']);
 await db.exec('set role authenticated');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);
 let r=(await db.query('select public.ho_so_cua_toi() as p')).rows[0].p;
 assert.equal(r.id,a);assert.equal(r.ma_vai_tro,'HOC_VIEN');assert.equal(r.email,'a@example.invalid');
 await assert.rejects(db.query('update public.nguoi_dung set vai_tro_id=1 where id=$1',[a]));
 await db.exec('reset role');
 await db.query("update public.nguoi_dung set trang_thai='BI_KHOA' where id=$1",[a]);
 await db.exec('set role authenticated');
 r=(await db.query('select public.ho_so_cua_toi() as p')).rows[0].p;
 assert.equal(r.id,a);assert.equal(r.trang_thai,'BI_KHOA');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[b]);
 r=(await db.query('select public.ho_so_cua_toi() as p')).rows[0].p;assert.equal(r.id,b);
 await db.exec('reset role; set role anon');
 await assert.rejects(db.query('select public.ho_so_cua_toi()'));
 console.log('PASS: own profile, default student, no escalation, locked status, isolation, anon denied');
} finally {await db.close();}
