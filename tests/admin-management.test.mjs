import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite({ extensions: { vector } });
let passed = 0;
const ids = Array.from({length:4},(_,i)=>`00000000-0000-4000-8000-00000000010${i}`);
const [a,b,g,h] = ids;
const one = async (sql,params=[]) => (await db.query(sql,params)).rows[0];
async function asUser(id,fn) {
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 await db.exec('set role authenticated');
 try { return await fn(); } finally { await db.exec('reset role'); }
}
async function deny(sql,params,code) {
 await assert.rejects(db.query(sql,params),e=>e.code===code); passed++;
}
async function test(name,fn) { await fn(); passed++; console.log('PASS',name); }
const update = (id,oldRole,oldStatus,role=null,status=null) =>
 one('select public.quan_tri_cap_nhat_nguoi_dung($1,$2,$3,$4,$5) as p',[id,oldRole,oldStatus,role,status]);
try {
 await db.exec(readFileSync('tests/bootstrap.sql','utf8'));
 for (const file of readdirSync('supabase/migrations').sort()) {
  await db.exec(readFileSync(`supabase/migrations/${file}`,'utf8'));
 }
 for (const [i,id] of ids.entries()) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[id,`admin-fixture-${i}@example.invalid`,JSON.stringify({ho_ten:`Fixture ${i}`,vai_tro_id:1})]);
 await db.query('update public.nguoi_dung set vai_tro_id=1 where id=any($1::uuid[])',[[a,b]]);
 await db.query('update public.nguoi_dung set vai_tro_id=2 where id=$1',[g]);
 await test('Admin list search/filter/page/stats and detail',()=>asUser(a,async()=>{
  let {p}=await one("select public.quan_tri_danh_sach_nguoi_dung('',null,null,1,2) as p");
  assert.equal(p.total,4); assert.equal(p.items.length,2);
  let next=(await one("select public.quan_tri_danh_sach_nguoi_dung('',null,null,2,2) as p")).p;
  assert.equal(new Set([...p.items,...next.items].map(x=>x.id)).size,4);
  p=(await one("select public.quan_tri_danh_sach_nguoi_dung('FIXTURE 3','HOC_VIEN','HOAT_DONG',1,20) as p")).p;
  assert.equal(p.total,1);assert.equal(p.items[0].id,h);
  p=(await one("select public.quan_tri_danh_sach_nguoi_dung('fixture-2@',null,null,1,20) as p")).p;
  assert.equal(p.total,1);assert.equal(p.items[0].id,g);
  assert.equal((await one("select public.quan_tri_danh_sach_nguoi_dung('%',null,null,1,20) as p")).p.total,0);
  p=(await one('select public.quan_tri_chi_tiet_nguoi_dung($1) as p',[h])).p;
  assert.equal(p.ma_vai_tro,'HOC_VIEN');assert.equal(p.email,'admin-fixture-3@example.invalid');
  p=(await one('select public.quan_tri_thong_ke_nguoi_dung() as p')).p;
  assert.equal(p.total,4);assert.equal(p.by_role.find(x=>x.role==='ADMIN').count,2);
 }));
 await test('Non-admin RPC and direct column access denied',async()=>{
  for(const id of [g,h]) await asUser(id,async()=>{
   for(const sql of ["select public.quan_tri_danh_sach_nguoi_dung()", "select public.quan_tri_thong_ke_nguoi_dung()",`select public.quan_tri_chi_tiet_nguoi_dung('${a}')`,`select public.quan_tri_cap_nhat_nguoi_dung('${h}','HOC_VIEN','HOAT_DONG','ADMIN')`]) await deny(sql,[],'42501');
   await deny('select email,vai_tro_id from public.nguoi_dung',[],'42501');
   await deny('update public.nguoi_dung set vai_tro_id=1 where id=$1',[id],'42501');
  });
  await db.exec('set role anon');
  try { await deny('select public.quan_tri_thong_ke_nguoi_dung()',[],'42501'); } finally { await db.exec('reset role'); }
 });
 await test('Valid role change, stale-write protection, lock/unlock and locked caller',()=>asUser(a,async()=>{
  assert.equal((await update(h,'HOC_VIEN','HOAT_DONG','GIANG_VIEN')).p.ma_vai_tro,'GIANG_VIEN');
  await deny('select public.quan_tri_cap_nhat_nguoi_dung($1,$2,$3,$4,$5)',[h,'HOC_VIEN','HOAT_DONG','ADMIN',null],'P4409');
  assert.equal((await update(h,'GIANG_VIEN','HOAT_DONG','ADMIN')).p.ma_vai_tro,'ADMIN');
  assert.equal((await update(h,'ADMIN','HOAT_DONG',null,'BI_KHOA')).p.trang_thai,'BI_KHOA');
  await db.exec('reset role');
  await asUser(h,()=>deny('select public.quan_tri_thong_ke_nguoi_dung()',[],'42501'));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);await db.exec('set role authenticated');
  assert.equal((await update(h,'ADMIN','BI_KHOA','HOC_VIEN','HOAT_DONG')).p.trang_thai,'HOAT_DONG');
  await deny('select public.quan_tri_cap_nhat_nguoi_dung($1,$2,$3,$4)',[a,'ADMIN','HOAT_DONG','HOC_VIEN'],'P4411');
  await deny("select public.quan_tri_danh_sach_nguoi_dung('',null,null,0,20)",[],'P4422');
  await deny('select public.quan_tri_chi_tiet_nguoi_dung($1)',['00000000-0000-4000-8000-000000000999'],'P4404');
 }));
 await test('Last active admin protected from direct update, delete and bulk removal',async()=>{
  await deny("update public.nguoi_dung set trang_thai='BI_KHOA' where vai_tro_id=1",[],'P4410');
  await db.query('update public.nguoi_dung set vai_tro_id=3 where id=$1',[b]);
  await deny('update public.nguoi_dung set vai_tro_id=3 where id=$1',[a],'P4410');
  await deny("update public.nguoi_dung set trang_thai='BI_KHOA' where id=$1",[a],'P4410');
  await deny('delete from public.nguoi_dung where id=$1',[a],'P4410');
 });
 await test('Category CRUD, uniqueness, referenced delete and role-history constraints',async()=>{
  let f,t,k;
  await asUser(a,async()=>{
   f=(await one("insert into public.linh_vuc(ten,mo_ta) values('Fixture field','Description') returning id")).id;
   t=(await one("insert into public.the(ten) values('Fixture tag') returning id")).id;
   await db.query("update public.linh_vuc set ten='Updated field' where id=$1",[f]);
   await db.query("update public.the set ten='Updated tag' where id=$1",[t]);
   await deny("insert into public.the(ten) values('Updated tag')",[],'23505');
  });
  k=(await one('insert into public.khoa_hoc(giang_vien_id,linh_vuc_id,tieu_de) values($1,$2,$3) returning id',[g,f,'Fixture course'])).id;
  await db.query('insert into public.khoa_hoc_the values($1,$2)',[k,t]);
  await asUser(a,async()=>{
   await deny('delete from public.linh_vuc where id=$1',[f],'23503');
   await deny('delete from public.the where id=$1',[t],'23001');
   await deny('select public.quan_tri_cap_nhat_nguoi_dung($1,$2,$3,$4)',[g,'GIANG_VIEN','HOAT_DONG','ADMIN'],'P0001');
   assert.equal((await one('select public.quan_tri_chi_tiet_nguoi_dung($1) as p',[g])).p.ma_vai_tro,'GIANG_VIEN');
  });
  await asUser(h,()=>deny("insert into public.linh_vuc(ten) values('Denied')",[],'42501'));
  await asUser(g,()=>deny("insert into public.linh_vuc(ten) values('Denied')",[],'42501'));
  await db.query('delete from public.khoa_hoc_the where khoa_hoc_id=$1',[k]);await db.query('delete from public.khoa_hoc where id=$1',[k]);
  await asUser(a,async()=>{await db.query('delete from public.linh_vuc where id=$1',[f]);await db.query('delete from public.the where id=$1',[t]);});
 });
 console.log(`PASS: ${passed} Phase 04 checks (local PostgreSQL/PGlite, not Auth HTTP or concurrency test)`);
} finally { await db.close(); }
