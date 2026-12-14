import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { readFileSync,readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite({extensions:{vector}});
const [a,g,g2,h]=[1,2,3,4].map(n=>`00000000-0000-4000-8000-00000000020${n}`);
let checks=0;
const one=async(sql,params=[])=>(await db.query(sql,params)).rows[0];
async function as(id,fn){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');try{return await fn()}finally{await db.exec('reset role')}}
async function denied(sql,args,code){await assert.rejects(db.query(sql,args),e=>e.code===code);checks++}
const detail=async id=>(await one('select public.chi_tiet_khoa_hoc_giang_vien($1) as p',[id])).p;
const save=async(title,field,tags=[],id=null,revision=null,cover=null)=>(await one('select public.luu_khoa_hoc_giang_vien($1,$2,$3,$4,$5,$6,$7,$8) as p',[title,field,'Course description','CO_BAN',cover,tags,id,revision])).p;
const status=async(id,state,revision)=>(await one('select public.doi_trang_thai_khoa_hoc($1,$2,$3) as p',[id,state,revision])).p;
try{
 await db.exec(readFileSync('tests/bootstrap.sql','utf8'));
 for(const file of readdirSync('supabase/migrations').sort())await db.exec(readFileSync(`supabase/migrations/${file}`,'utf8'));
 for(const [i,id] of [a,g,g2,h].entries())await db.query('insert into auth.users(id,email) values($1,$2)',[id,`course-fixture-${i}@example.invalid`]);
 await db.query('update public.nguoi_dung set vai_tro_id=1 where id=$1',[a]);
 await db.query('update public.nguoi_dung set vai_tro_id=2 where id=any($1::uuid[])',[[g,g2]]);
 const f=(await one("insert into public.linh_vuc(ten) values('Fixture field') returning id")).id;
 const f2=(await one("insert into public.linh_vuc(ten) values('Fixture field 2') returning id")).id;
 const tags=(await db.query("insert into public.the(ten) values('Fixture tag 1'),('Fixture tag 2'),('Fixture tag 3') returning id")).rows.map(x=>x.id);
 let course;
 await as(g,async()=>{
  course=await save('First course',f,tags.slice(0,2));
  assert.equal(course.giang_vien_id,g);assert.equal(course.trang_thai,'NHAP');assert.equal(course.the.length,2);assert.equal(course.co_the_xuat_ban,false);assert.equal(course.co_the_xoa,true);checks+=5;
  const old=course.phien_ban;
  course=await save('Edited course',f2,tags.slice(1),course.id,old,'https://images.example.org/cover.jpg');
  assert.equal(course.linh_vuc_id,f2);assert.deepEqual(course.the.map(x=>x.id),tags.slice(1));checks+=2;
  await denied('select public.luu_khoa_hoc_giang_vien($1,$2,$3,$4,$5,$6,$7,$8)',['Stale edit',f,'desc','CO_BAN',null,[],course.id,old],'P4509');
  await denied('select public.luu_khoa_hoc_giang_vien($1,$2,$3,$4,$5,$6,$7,$8)',['Invalid tags',f,'desc','CO_BAN',null,[999999],course.id,course.phien_ban],'P4513');
  assert.equal((await detail(course.id)).tieu_de,'Edited course');checks++;
  await denied('select public.luu_khoa_hoc_giang_vien($1,$2,$3,$4,$5,$6)',['Bad',f,'desc','CO_BAN',null,[tags[0],tags[0]]],'P4522');
  for(const cover of ['http://images.example.org/x','https://user:pass@images.example.org/x','https://127.0.0.1/x','https://a.local/x','https://images.example.org/x?token=secret'])await denied('select public.luu_khoa_hoc_giang_vien($1,$2,$3,$4,$5)',['Unsafe',f,'desc','CO_BAN',cover],'P4522');
  await denied('select public.doi_trang_thai_khoa_hoc($1,$2,$3)',[course.id,'DA_XUAT_BAN',course.phien_ban],'P4512');
  await denied("update public.khoa_hoc set trang_thai='DA_XUAT_BAN' where id=$1",[course.id],'P4512');
 });
 await as(g2,async()=>{
  for(const sql of ['select public.chi_tiet_khoa_hoc_giang_vien($1)','select public.doi_trang_thai_khoa_hoc($1,\'AN\',$2)','select public.xoa_khoa_hoc_nhap($1,$2)'])await denied(sql,sql.includes('$2')?[course.id,course.phien_ban]:[course.id],'P4504');
  await denied('select public.luu_khoa_hoc_giang_vien($1,$2,$3,$4,$5,$6,$7,$8)',['Hacked',f,'desc','CO_BAN',null,[],course.id,course.phien_ban],'P4504');
  const r=await db.query("update public.khoa_hoc set tieu_de='Hacked' where id=$1 returning id",[course.id]);assert.equal(r.rows.length,0);checks++;
 });
 await as(h,async()=>{await denied('select public.chi_tiet_khoa_hoc_giang_vien($1)',[course.id],'42501');await denied('select public.luu_khoa_hoc_giang_vien($1,$2)',['Denied',f],'42501')});
 await as(a,()=>denied('select public.luu_khoa_hoc_giang_vien($1,$2)',['Admin is not instructor',f],'42501'));
 await denied('update public.khoa_hoc set giang_vien_id=$1 where id=$2',[g2,course.id],'P4522');
 let lesson;
 await as(g,async()=>{
  const chapter=(await one('insert into public.chuong(khoa_hoc_id,tieu_de,thu_tu) values($1,$2,1) returning id',[course.id,'Fixture chapter'])).id;
  const topic=(await one('insert into public.chu_de(chuong_id,ten) values($1,$2) returning id',[chapter,'Fixture topic'])).id;
  lesson=(await one("insert into public.bai_hoc(chuong_id,chu_de_id,tieu_de,loai_noi_dung,noi_dung,thu_tu) values($1,$2,'Fixture lesson','VAN_BAN','Lesson text',1) returning id",[chapter,topic])).id;
  course=await detail(course.id);assert.equal(course.co_the_xoa,false);assert.equal(course.co_the_xuat_ban,true);checks+=2;
  course=await status(course.id,'DA_XUAT_BAN',course.phien_ban);assert.equal(course.trang_thai,'DA_XUAT_BAN');checks++;
  await denied('delete from public.bai_hoc where id=$1',[lesson],'P4512');
  await denied('select public.xoa_khoa_hoc_nhap($1,$2)',[course.id,course.phien_ban],'P4510');
  await denied("update public.khoa_hoc set trang_thai='NHAP' where id=$1",[course.id],'P4511');
 });
 await as(h,async()=>{await one('select public.dang_ky_khoa_hoc($1)',[course.id]);checks++});
 await as(g,async()=>{
  course=await status(course.id,'AN',course.phien_ban);assert.equal(course.trang_thai,'AN');checks++;
  const r=await db.query('select id from public.dang_ky_khoa_hoc where khoa_hoc_id=$1',[course.id]);assert.equal(r.rows.length,1);checks++;
  await denied('select public.xoa_khoa_hoc_nhap($1,$2)',[course.id,course.phien_ban],'P4510');
  const draft=await save('Disposable draft',f,[tags[0]]);
  assert.equal((await one('select public.xoa_khoa_hoc_nhap($1,$2) as ok',[draft.id,draft.phien_ban])).ok,true);
  assert.equal((await db.query('select * from public.khoa_hoc_the where khoa_hoc_id=$1',[draft.id])).rows.length,0);checks+=2;
 });
 await db.query("update public.nguoi_dung set trang_thai='BI_KHOA' where id=$1",[g]);
 await as(g,()=>denied('select public.chi_tiet_khoa_hoc_giang_vien($1)',[course.id],'42501'));
 await db.exec('set role anon');await denied('select public.chi_tiet_khoa_hoc_giang_vien($1)',[course.id],'42501');await db.exec('reset role');
 console.log(`PASS: ${checks} instructor course checks; local PostgreSQL/RLS, fixtures only; no Auth HTTP or concurrency claim`);
}finally{await db.close()}
