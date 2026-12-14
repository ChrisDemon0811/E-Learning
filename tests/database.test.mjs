import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const db = new PGlite({extensions:{vector}});
const results=[];
async function test(name, f) {
 try { await f(); results.push({name,status:'PASS'}); console.log('PASS',name); }
 catch(e) { results.push({name,status:'FAIL',error:e.message}); console.log('FAIL',name,e.message); }
}
function assert(c,m='assertion failed'){if(!c)throw Error(m)}
const q=async(sql,params)=>(await db.query(sql,params)).rows;
const one=async(sql,params)=>(await q(sql,params))[0];
async function denied(sql,params){
 let error; try{await db.query(sql,params)}catch(e){error=e}
 if(!error)throw Error('Expected rejection');
 if(!['P0001','42501','23514','23503','23505','23001','22000'].includes(error.code))throw error;
 return error;
}
const ids={admin:'00000000-0000-0000-0000-000000000001',gv1:'00000000-0000-0000-0000-000000000002',gv2:'00000000-0000-0000-0000-000000000003',hv1:'00000000-0000-0000-0000-000000000004',hv2:'00000000-0000-0000-0000-000000000005'};
async function as(role,user,fn){
 await db.exec(`set role ${role}`);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[user]??'']);
 try{return await fn()}finally{await db.exec('reset role');await db.exec("select set_config('request.jwt.claim.sub','',false)")}
}
const state={};
try {
 await db.exec(readFileSync('tests/bootstrap.sql','utf8'));
 await db.exec("insert into auth.users values('00000000-0000-0000-0000-000000000006','existing@example.invalid','{\"ho_ten\":\"Có sẵn\",\"vai_tro_id\":1}')");
 await test('Schema compiles on PostgreSQL/PGlite with real pgvector',async()=>await db.exec(readFileSync('supabase_hoc_tap_thong_minh.sql','utf8')));
 if(results.at(-1).status==='FAIL')throw Error('Schema initialization failed');
 await test('Exactly 31 public tables; all RLS enabled',async()=>{
  const r=await one("select count(*)::int as n,bool_and(rowsecurity) as rls from pg_tables where schemaname='public'");assert(r.n===31&&r.rls);
 });
 await test('Pre-existing Auth account is backfilled as student without trusting role metadata',async()=>{
  const p=await one("select vai_tro_id,email,ho_ten from public.nguoi_dung where id='00000000-0000-0000-0000-000000000006'");
  assert(p.vai_tro_id===3&&p.email==='existing@example.invalid'&&p.ho_ten==='Có sẵn');
 });
 await test('Catalog confirms PK, FK indexes, HNSW, safe function paths and private PDF bucket',async()=>{
  assert((await one("select count(*)::int n from pg_constraint where connamespace='public'::regnamespace and contype='p'")).n===31);
  assert((await one("select count(*)::int n from pg_indexes where schemaname='public' and indexdef like '%USING hnsw%'")).n===2);
  const missing=await q(`select conname from pg_constraint c where c.connamespace='public'::regnamespace and c.contype='f' and not exists(
    select 1 from pg_index i where i.indrelid=c.conrelid and i.indisvalid and i.indpred is null
    and array(select v from unnest(i.indkey) with ordinality k(v,n) where n<=cardinality(c.conkey) order by n)=c.conkey)`);
  assert(missing.length===0,JSON.stringify(missing));
  assert((await q("select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.prosecdef")).length===0);
  assert((await q("select 1 from pg_proc p where p.pronamespace='private'::regnamespace and (p.proconfig is null or not array_to_string(p.proconfig,',') like '%search_path%')")).length===0);
  const b=await one("select * from storage.buckets where id='tai-lieu'");assert(!b.public&&b.file_size_limit===20971520&&b.allowed_mime_types[0]==='application/pdf');
 });
 await test('01-02 Auth insert creates student and ignores spoofed role',async()=>{
  for(const [name,id]of Object.entries(ids))await db.query("insert into auth.users values($1,$2,$3)",[id,`${name}@example.invalid`,JSON.stringify({ho_ten:name,vai_tro_id:1})]);
  assert((await one('select vai_tro_id from public.nguoi_dung where id=$1',[ids.hv1])).vai_tro_id===3);
  await db.query('update public.nguoi_dung set vai_tro_id=1 where id=$1',[ids.admin]);
  await db.query('update public.nguoi_dung set vai_tro_id=2 where id=any($1::uuid[])',[[ids.gv1,ids.gv2]]);
 });
 await test('Auth email update synchronizes profile',async()=>{
  await db.query("update auth.users set email='changed@example.invalid' where id=$1",[ids.hv1]);
  assert((await one('select email from public.nguoi_dung where id=$1',[ids.hv1])).email==='changed@example.invalid');
 });
 await test('03 Student cannot escalate role, read email, truncate or invoke internals',async()=>as('authenticated','hv1',async()=>{
  await denied('update public.nguoi_dung set vai_tro_id=1 where id=$1',[ids.hv1]);
  await denied('select email from public.nguoi_dung');await denied('truncate public.nguoi_dung');
  await denied('select private.yeu_cau_hoc_vien()');
 }));
 await db.exec("insert into public.linh_vuc(ten) values('Lập trình')");
 await test('04 Instructor creates owned course',async()=>{
  for(const gv of ['gv1','gv2']) state[gv]=await as('authenticated',gv,async()=>{
   return (await one("insert into public.khoa_hoc(giang_vien_id,linh_vuc_id,tieu_de,trang_thai) values($1,1,$2,'DA_XUAT_BAN') returning id",[ids[gv],gv])).id;
  });
 });
 await test('05 Instructor creates chapter, topic, lesson',async()=>{
  for(const gv of ['gv1','gv2'])await as('authenticated',gv,async()=>{
   state[gv+'c']=(await one('insert into public.chuong(khoa_hoc_id,tieu_de,thu_tu) values($1,$2,1) returning id',[state[gv],'Chương 1'])).id;
   state[gv+'d']=(await one('insert into public.chu_de(chuong_id,ten) values($1,$2) returning id',[state[gv+'c'],'Biến'])).id;
   state[gv+'h']=(await one("insert into public.bai_hoc(chuong_id,chu_de_id,tieu_de,loai_noi_dung,noi_dung,thu_tu) values($1,$2,'Bài 1','VAN_BAN','Nội dung',1) returning id",[state[gv+'c'],state[gv+'d']])).id;
  });
 });
 await test('06 Document metadata, storage RLS and RAG chunks',async()=>{
  state.doc=(await as('authenticated','gv1',()=>one("insert into public.tai_lieu(khoa_hoc_id,nguoi_tai_len_id,ten_file,duong_dan) values($1,$2,'test.pdf',$3) returning id",[state.gv1,ids.gv1,`${state.gv1}/test.pdf`]))).id;
  await as('authenticated','gv1',()=>db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['tai-lieu',`${state.gv1}/test.pdf`]));
  await as('authenticated','gv2',()=>denied('insert into storage.objects(bucket_id,name) values($1,$2)',['tai-lieu',`${state.gv1}/other.pdf`]));
  await as('authenticated','hv1',async()=>assert((await q('select * from storage.objects')).length===0));
  await as('service_role',null,async()=>{
   await db.query("update public.tai_lieu set noi_dung_trich_xuat='Văn bản',so_trang=1,trang_thai_xu_ly='HOAN_TAT',ngay_xu_ly=now() where id=$1",[state.doc]);
   state.chunk=(await one("insert into public.doan_tai_lieu(tai_lieu_id,noi_dung,trang_bat_dau,trang_ket_thuc,thu_tu) values($1,'Đoạn',1,1,1) returning id",[state.doc])).id;
  });
 });
 async function question(key,gv){
  state[key]=(await one("insert into public.cau_hoi(chu_de_id,nguoi_tao_id,noi_dung) values($1,$2,$3) returning id",[state[gv+'d'],ids[gv],key])).id;
  state[key+'a']=(await one("insert into public.lua_chon(cau_hoi_id,noi_dung,thu_tu) values($1,'Đúng',1) returning id",[state[key]])).id;
  state[key+'b']=(await one("insert into public.lua_chon(cau_hoi_id,noi_dung,thu_tu) values($1,'Sai',2) returning id",[state[key]])).id;
  await db.query("insert into public.dap_an values($1,$2,'Lời giải')",[state[key],state[key+'a']]);
  await db.query("update public.cau_hoi set trang_thai_duyet='DA_DUYET',nguoi_duyet_id=$1 where id=$2",[ids[gv],state[key]]);
 }
 await test('07-08 Approved questions and exactly one answer',async()=>{
  await as('authenticated','gv1',async()=>{await question('q1','gv1');await question('practice','gv1')});
  await as('authenticated','gv2',()=>question('q2','gv2'));
  await db.query('insert into public.cau_hoi_doan_tai_lieu values($1,$2)',[state.q1,state.chunk]);
 });
 await test('Approved question cannot lose its answer/options',async()=>{
  await denied('delete from public.dap_an where cau_hoi_id=$1',[state.q1]);
  await denied('delete from public.lua_chon where id=$1',[state.q1b]);
 });
 await test('09 Publish exams; reject empty exam',async()=>{
  for(const gv of ['gv1','gv2'])await as('authenticated',gv,async()=>{
    state[gv+'exam']=(await one("insert into public.bai_kiem_tra(khoa_hoc_id,tieu_de,loai,nguoi_tao_id) values($1,'Đề','KHOA_HOC',$2) returning id",[state[gv],ids[gv]])).id;
    await db.query('insert into public.bai_kiem_tra_cau_hoi values($1,$2,1,1)',[state[gv+'exam'],state[gv==='gv1'?'q1':'q2']]);
    await db.query("update public.bai_kiem_tra set trang_thai='DA_XUAT_BAN' where id=$1",[state[gv+'exam']]);
  });
  await as('authenticated','gv1',()=>denied("insert into public.bai_kiem_tra(khoa_hoc_id,tieu_de,loai,nguoi_tao_id,trang_thai) values($1,'Rỗng','KHOA_HOC',$2,'DA_XUAT_BAN')",[state.gv1,ids.gv1]));
 });
 await test('Duplicate exam ordering and publication of unapproved question rejected',async()=>{
  const draft=(await one("insert into public.bai_kiem_tra(khoa_hoc_id,tieu_de,loai,nguoi_tao_id) values($1,'Nháp','KHOA_HOC',$2) returning id",[state.gv1,ids.gv1])).id;
  await db.query('insert into public.bai_kiem_tra_cau_hoi values($1,$2,1,1)',[draft,state.q1]);
  const unapproved=(await one("insert into public.cau_hoi(chu_de_id,nguoi_tao_id,noi_dung) values($1,$2,'Nháp') returning id",[state.gv1d,ids.gv1])).id;
  await denied('insert into public.bai_kiem_tra_cau_hoi values($1,$2,1,1)',[draft,unapproved]);
  await db.query('insert into public.bai_kiem_tra_cau_hoi values($1,$2,2,1)',[draft,unapproved]);
  await denied("update public.bai_kiem_tra set trang_thai='DA_XUAT_BAN' where id=$1",[draft]);
  await denied("update public.cau_hoi set trang_thai_duyet='CHO_DUYET' where id=$1",[state.q1]);
 });
 await test('10 Students enroll by RPC; direct progress write denied',async()=>{
  for(const hv of ['hv1','hv2'])state[hv+'dk']=(await as('authenticated',hv,()=>one('select public.dang_ky_khoa_hoc($1) as id',[state.gv1]))).id;
  await as('authenticated','hv1',()=>denied('update public.dang_ky_khoa_hoc set tien_do_phan_tram=100'));
 });
 await test('11 Students start valid own attempts',async()=>{
  for(const hv of ['hv1','hv2']) state[hv+'attempt']=(await as('authenticated',hv,()=>one('select public.bat_dau_bai($1) as id',[state.gv1exam]))).id;
 });
 await test('12 Valid answer accepted by RPC',async()=>as('authenticated','hv1',()=>db.query('select public.gui_tra_loi($1,$2,$3)',[state.hv1attempt,state.q1,state.q1a])));
 await test('13 Wrong exam question and mismatched option rejected',async()=>as('authenticated','hv1',async()=>{
  await denied('select public.gui_tra_loi($1,$2,$3)',[state.hv1attempt,state.q2,state.q2a]);
  await denied('select public.gui_tra_loi($1,$2,$3)',[state.hv1attempt,state.q1,state.q2a]);
  await denied('insert into public.tra_loi(luot_lam_bai_id,cau_hoi_id) values($1,$2)',[state.hv1attempt,state.q2]);
 }));
 await test('14 Client cannot alter grade or AI/mastery results',async()=>as('authenticated','hv1',async()=>{
  await denied('update public.luot_lam_bai set tong_diem=100');await denied('update public.tra_loi set dung=true');
  await denied('insert into public.nang_luc_hoc_vien(hoc_vien_id,chu_de_id,xac_suat_thanh_thao) values($1,$2,1)',[ids.hv1,state.gv1d]);
 }));
 await test('15 No answers via SELECT, JOIN, RPC or correctness column',async()=>as('authenticated','hv1',async()=>{
  assert((await q('select * from public.dap_an')).length===0);
  assert((await q('select d.* from public.dap_an d join public.lua_chon l on l.id=d.lua_chon_id')).length===0);
  await denied('select dung from public.tra_loi');await denied('select * from public.xem_loi_giai($1)',[state.hv1attempt]);
 }));
 await test('17-18 Submit, grade, evaluate and update true BKT',async()=>{
  const res=await as('authenticated','hv1',()=>one('select public.nop_bai($1) as result',[state.hv1attempt]));assert(res.result.tong_diem===1);
  const m=await one('select * from public.nang_luc_hoc_vien where hoc_vien_id=$1',[ids.hv1]);
  assert(Math.abs(m.xac_suat_thanh_thao-0.5764705882352942)<1e-9);assert(m.tong_so_cau_da_lam===1);
  assert((await one('select count(*)::int as n from public.danh_gia_nang_luc')).n===1);
 });
 await test('Submission retry does not duplicate grade or BKT',async()=>{
  await as('authenticated','hv1',()=>db.query('select public.nop_bai($1)',[state.hv1attempt]));
  assert((await one('select tong_so_cau_da_lam as n from public.nang_luc_hoc_vien where hoc_vien_id=$1',[ids.hv1])).n===1);
 });
 await test('16 Post-submission edits denied; used exam and question immutable',async()=>{
  await as('authenticated','hv1',()=>denied('select public.gui_tra_loi($1,$2,$3)',[state.hv1attempt,state.q1,state.q1b]));
  await as('authenticated','gv1',async()=>{
   await denied("update public.cau_hoi set noi_dung='Thay đổi' where id=$1",[state.q1]);
   await denied('update public.bai_kiem_tra_cau_hoi set diem=9 where bai_kiem_tra_id=$1',[state.gv1exam]);
   await denied("update public.lua_chon set noi_dung='X' where id=$1",[state.q1a]);
  });
 });
 await test('19 Prerequisite relation and 20 cycle rejection including self-loop',async()=>{
  state.topic2=(await one("insert into public.chu_de(chuong_id,ten) values($1,'Hàm') returning id",[state.gv1c])).id;
  await as('authenticated','gv1',()=>db.query('insert into public.chu_de_tien_quyet values($1,$2)',[state.topic2,state.gv1d]));
  await denied('insert into public.chu_de_tien_quyet values($1,$2)',[state.gv1d,state.topic2]);
  await denied('insert into public.chu_de_tien_quyet values($1,$1)',[state.gv1d]);
 });
 await test('21 Personal practice quiz, stored answers and evidence-based path',async()=>{
  state.pexam=(await one("insert into public.bai_kiem_tra(khoa_hoc_id,tieu_de,loai,nguoi_tao_id,muc_dich,pham_vi,hoc_vien_id) values($1,'Luyện tập','KHOA_HOC',$2,'LUYEN_TAP','CA_NHAN',$3) returning id",[state.gv1,ids.gv1,ids.hv1])).id;
  await db.query('insert into public.bai_kiem_tra_cau_hoi values($1,$2,1,1)',[state.pexam,state.practice]);
  await db.query("update public.bai_kiem_tra set trang_thai='DA_XUAT_BAN' where id=$1",[state.pexam]);
  state.path=(await one("insert into public.lo_trinh_hoc_tap(hoc_vien_id,khoa_hoc_id,luot_lam_bai_id,tieu_de) values($1,$2,$3,'Ôn tập') returning id",[ids.hv1,state.gv1,state.hv1attempt])).id;
  state.step=(await one("insert into public.buoc_lo_trinh(lo_trinh_id,thu_tu,loai_buoc,chu_de_id,bai_kiem_tra_id,so_cau_luyen_tap) values($1,1,'LAM_CAU_HOI_LUYEN_TAP',$2,$3,1) returning id",[state.path,state.gv1d,state.pexam])).id;
  await as('authenticated','hv1',async()=>{
   await denied('select public.hoan_thanh_buoc($1,null)',[state.step]);
   state.pattempt=(await one('select public.bat_dau_bai($1) as id',[state.pexam])).id;
   await db.query('select public.gui_tra_loi($1,$2,$3)',[state.pattempt,state.practice,state.practicea]);
   await db.query('select public.nop_bai($1)',[state.pattempt]);
   assert((await q('select * from public.xem_loi_giai($1)',[state.pattempt])).length===1);
   await db.query('select public.hoan_thanh_buoc($1,$2)',[state.step,state.pattempt]);
  });
 });
 await test('No answer leak from practice to any assessment',async()=>{
  await denied('insert into public.bai_kiem_tra_cau_hoi values($1,$2,2,1)',[state.gv2exam,state.practice]);
  const x=(await one("insert into public.bai_kiem_tra(khoa_hoc_id,tieu_de,loai,nguoi_tao_id) values($1,'Khác','KHOA_HOC',$2) returning id",[state.gv1,ids.gv1])).id;
  await denied('insert into public.bai_kiem_tra_cau_hoi values($1,$2,1,1)',[x,state.practice]);
  await as('authenticated','hv1',()=>denied('select * from public.xem_loi_giai($1)',[state.hv1attempt]));
 });
 await test('22 pgvector HNSW search filters hidden courses and wrong dimensions',async()=>{
  const emb='['+Array.from({length:384},(_,i)=>i===0?1:0).join(',')+']';
  await db.query("update public.khoa_hoc set embedding=$1::extensions.vector,embedding_model='sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2',embedding_updated_at=now()",[emb]);
  await db.query("update public.doan_tai_lieu set embedding=$1::extensions.vector,embedding_model='sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'",[emb]);
  await as('anon',null,async()=>assert((await q('select * from public.tim_khoa_hoc($1::extensions.vector)',[emb])).length===2));
  await as('authenticated','gv1',async()=>assert((await q('select * from public.tim_doan_tai_lieu($1,$2::extensions.vector)',[state.gv1,emb])).length===1));
  await as('authenticated','gv2',async()=>assert((await q('select * from public.tim_doan_tai_lieu($1,$2::extensions.vector)',[state.gv1,emb])).length===0));
  await db.query("update public.khoa_hoc set trang_thai='AN' where id=$1",[state.gv2]);
  await as('anon',null,async()=>assert((await q('select * from public.tim_khoa_hoc($1::extensions.vector)',[emb])).length===1));
  await denied('update public.khoa_hoc set embedding=$1::extensions.vector',[ '[1,2,3]' ]);
 });
 await test('23 Locked account loses protected access immediately',async()=>{
  await db.query("update public.nguoi_dung set trang_thai='BI_KHOA' where id=$1",[ids.hv2]);
  await as('authenticated','hv2',async()=>{
   assert((await q('select * from public.luot_lam_bai')).length===0);
   await denied('select public.nop_bai($1)',[state.hv2attempt]);
   await denied('select public.dang_ky_khoa_hoc($1)',[state.gv1]);
  });
  await db.query("update public.nguoi_dung set trang_thai='HOAT_DONG' where id=$1",[ids.hv2]);
 });
 await test('24 No cross-student attempts, personal exams or answers',async()=>as('authenticated','hv2',async()=>{
  assert((await q('select * from public.luot_lam_bai where id=$1',[state.hv1attempt])).length===0);
  assert((await q('select * from public.bai_kiem_tra where id=$1',[state.pexam])).length===0);
  await denied('select public.bat_dau_bai($1)',[state.pexam]);
  await denied('select public.gui_tra_loi($1,$2,$3)',[state.hv1attempt,state.q1,state.q1a]);
 }));
 await test('25 No cross-instructor management or learner data',async()=>as('authenticated','gv2',async()=>{
  assert((await q('update public.chuong set tieu_de=$1 where id=$2 returning id',['Chiếm quyền',state.gv1c])).length===0);
  assert((await q('select * from public.nang_luc_hoc_vien')).length===0);
  assert((await q('select * from public.dap_an where cau_hoi_id=$1',[state.q1])).length===0);
 }));
 await test('Admin reads protected course data; anon sees only public catalog',async()=>{
  await as('authenticated','admin',async()=>assert((await q('select * from public.luot_lam_bai')).length>=3));
  await as('anon',null,async()=>{await denied('select * from public.luot_lam_bai');await denied('select public.bat_dau_bai(1)')});
 });
 await test('Backend lesson completion calculates enrollment percent',async()=>{
  await as('authenticated','hv1',()=>denied('select public.xac_nhan_bai_hoc($1,$2)',[ids.hv1,state.gv1h]));
  await as('service_role',null,()=>db.query('select public.xac_nhan_bai_hoc($1,$2)',[ids.hv1,state.gv1h]));
  assert((await one('select tien_do_phan_tram from public.dang_ky_khoa_hoc where id=$1',[state.hv1dk])).tien_do_phan_tram==='100.00');
 });
 await test('Canceled enrollment cannot record progress or answer',async()=>{
  await as('authenticated','hv2',()=>db.query('select public.huy_dang_ky($1)',[state.hv2dk]));
  await as('service_role',null,()=>denied('select public.xac_nhan_bai_hoc($1,$2)',[ids.hv2,state.gv1h]));
  await as('authenticated','hv2',()=>denied('select public.gui_tra_loi($1,$2,$3)',[state.hv2attempt,state.q1,state.q1a]));
 });
 await test('Parent moves/deletion cannot invalidate child scope/history',async()=>{
  await denied('update public.chu_de set chuong_id=$1 where id=$2',[state.gv2c,state.gv1d]);
  await denied('delete from public.khoa_hoc where id=$1',[state.gv1]);
  await denied('delete from public.bai_kiem_tra where id=$1',[state.gv1exam]);
  await denied('delete from public.bai_kiem_tra where id=$1',[state.pexam]);
 });
 await test('Deadline blocks late answers, expired submission still grades existing data',async()=>{
  await as('authenticated','hv2',()=>db.query('select public.dang_ky_khoa_hoc($1)',[state.gv1]));
  await db.query("update public.luot_lam_bai set thoi_gian_bat_dau=now()-interval '2 hours',han_nop=now()-interval '1 hour' where id=$1",[state.hv2attempt]);
  await as('authenticated','hv2',async()=>{
   await denied('select public.gui_tra_loi($1,$2,$3)',[state.hv2attempt,state.q1,state.q1a]);
   const r=await one('select public.nop_bai($1) as r',[state.hv2attempt]);assert(r.r.trang_thai==='HET_GIO'&&r.r.tong_diem===0);
  });
 });
 await test('Database constraints reject cross-course records even for trusted backend',async()=>{
  await denied("insert into public.bai_hoc(chuong_id,chu_de_id,tieu_de,loai_noi_dung,noi_dung,thu_tu) values($1,$2,'Sai','VAN_BAN','X',2)",[state.gv1c,state.gv2d]);
  await denied('insert into public.chu_de_tien_quyet values($1,$2)',[state.gv1d,state.gv2d]);
  await denied("insert into public.tai_lieu(khoa_hoc_id,chuong_id,nguoi_tai_len_id,ten_file,duong_dan) values($1,$2,$3,'x.pdf',$4)",[state.gv1,state.gv2c,ids.gv1,`${state.gv1}/x.pdf`]);
  await denied("insert into public.bai_kiem_tra(khoa_hoc_id,chuong_id,tieu_de,loai,nguoi_tao_id) values($1,$2,'Sai','CHUONG',$3)",[state.gv1,state.gv2c,ids.gv1]);
  await denied("insert into public.cau_hoi(chu_de_id,tai_lieu_id,nguoi_tao_id,noi_dung) values($1,$2,$3,'Sai nguồn')",[state.gv2d,state.doc,ids.gv2]);
  await denied('insert into public.cau_hoi_doan_tai_lieu values($1,$2)',[state.q2,state.chunk]);
  await denied('insert into public.tien_do_bai_hoc(dang_ky_khoa_hoc_id,bai_hoc_id) values($1,$2)',[state.hv1dk,state.gv2h]);
  await denied('insert into public.tra_loi(luot_lam_bai_id,cau_hoi_id) values($1,$2)',[state.hv1attempt,state.q2]);
  await denied("insert into public.danh_gia_nang_luc(luot_lam_bai_id,hoc_vien_id,chu_de_id,so_cau,so_cau_dung,ty_le_dung,muc_do) values($1,$2,$3,1,1,100,'GIOI')",[state.hv1attempt,ids.hv2,state.topic2]);
  await denied("insert into public.lo_trinh_hoc_tap(hoc_vien_id,khoa_hoc_id,luot_lam_bai_id,tieu_de) values($1,$2,$3,'Sai')",[ids.hv2,state.gv1,state.hv1attempt]);
  await denied("insert into public.buoc_lo_trinh(lo_trinh_id,thu_tu,loai_buoc,bai_hoc_id) values($1,2,'XEM_BAI_HOC',$2)",[state.path,state.gv2h]);
 });
 await test('Checks reject invalid probability, lesson type, counts and sequence',async()=>{
  await denied('update public.chu_de set bkt_p_t=1.1 where id=$1',[state.gv1d]);
  await denied("update public.bai_hoc set noi_dung=null where id=$1",[state.gv1h]);
  await denied('update public.bai_hoc set thu_tu=0 where id=$1',[state.gv1h]);
  await denied('update public.nang_luc_hoc_vien set tong_so_cau_dung=999 where hoc_vien_id=$1',[ids.hv1]);
  await denied('update public.doan_tai_lieu set trang_ket_thuc=2 where id=$1',[state.chunk]);
  await denied('update public.nguoi_dung set vai_tro_id=2 where id=$1',[ids.hv1]);
 });
 await test('Student-facing vs internal Storage metadata controls access; clients cannot overwrite',async()=>{
  await as('authenticated','hv1',async()=>assert((await q('select * from storage.objects')).length===0));
  await as('authenticated','gv1',()=>db.query("update public.tai_lieu set pham_vi='HOC_VIEN' where id=$1",[state.doc]));
  await as('authenticated','hv1',async()=>{
   assert((await q('select * from storage.objects')).length===1);
   assert((await q("select * from storage.objects where name='999/test.pdf'")).length===0);
  });
  await as('authenticated','gv1',async()=>assert((await q("update storage.objects set name='bad.pdf' returning id")).length===0));
 });
 await test('Raw question/answer/source permissions do not permit AI client writes',async()=>as('authenticated','gv1',async()=>{
  await denied("update public.khoa_hoc set embedding_model='arbitrary' where id=$1",[state.gv1]);
  await denied("update public.tai_lieu set noi_dung_trich_xuat='Fake' where id=$1",[state.doc]);
  await denied('update public.doan_tai_lieu set noi_dung=$1 where id=$2',['Fake',state.chunk]);
 }));
 await test('Instructor roster RPC is course scoped and omits email',async()=>{
  await as('authenticated','gv1',async()=>{
   const rows=await q('select * from public.danh_sach_hoc_vien($1)',[state.gv1]);
   assert(rows.length===2&&!('email' in rows[0]));
  });
  await as('authenticated','gv2',()=>denied('select * from public.danh_sach_hoc_vien($1)',[state.gv1]));
  await as('authenticated','hv1',()=>denied('select * from public.danh_sach_hoc_vien($1)',[state.gv1]));
 });
 await test('Recommendation feedback changes only the owning learner feedback',async()=>{
  state.rec=(await one('insert into public.goi_y_khoa_hoc(hoc_vien_id,khoa_hoc_id,diem_phu_hop) values($1,$2,0.8) returning id',[ids.hv1,state.gv1])).id;
  await as('authenticated','hv1',()=>db.query("select public.phan_hoi_goi_y($1,'HUU_ICH')",[state.rec]));
  await as('authenticated','hv2',()=>denied("select public.phan_hoi_goi_y($1,'KHONG_PHU_HOP')",[state.rec]));
  assert((await one('select phan_hoi from public.goi_y_khoa_hoc where id=$1',[state.rec])).phan_hoi==='HUU_ICH');
 });
 await test('Initialization migration refuses an existing database without changing data',async()=>{
  let blocked;try{await db.exec(readFileSync('supabase_hoc_tap_thong_minh.sql','utf8'))}catch(e){blocked=e}
  await db.exec('rollback');assert(blocked?.code==='P0001'&&blocked.message.includes('Database đã có bảng public'));
  assert((await one('select count(*)::int as n from public.khoa_hoc')).n===2);
 });
 const catalog=await q("select tablename from pg_tables where schemaname='public' order by tablename");
 mkdirSync('docs/evidence',{recursive:true});
 writeFileSync('docs/evidence/local-catalog.json',JSON.stringify({engine:(await one('select version()')).version,tables:catalog},null,2));
 const dictionary={
  columns:await q("select c.table_name,c.column_name,format_type(a.atttypid,a.atttypmod) as formatted_type,c.data_type,c.udt_schema,c.udt_name,c.is_nullable,c.column_default,c.is_identity,c.character_maximum_length,c.numeric_precision,c.numeric_scale from information_schema.columns c join pg_class t on t.relname=c.table_name and t.relnamespace='public'::regnamespace join pg_attribute a on a.attrelid=t.oid and a.attname=c.column_name where c.table_schema='public' order by c.table_name,c.ordinal_position"),
  constraints:await q("select c.conrelid::regclass::text as table_name,c.conname,c.contype,pg_get_constraintdef(c.oid) as definition from pg_constraint c where c.connamespace='public'::regnamespace order by c.conrelid::regclass::text,c.conname"),
  indexes:await q("select tablename,indexname,indexdef from pg_indexes where schemaname='public' order by tablename,indexname"),
  policies:await q("select tablename,policyname,permissive,roles,cmd,qual,with_check from pg_policies where schemaname in ('public','storage') order by tablename,policyname"),
  functions:await q("select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) as arguments,p.prosecdef,p.proconfig,p.proacl::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('private','public') order by n.nspname,p.proname"),
  triggers:await q("select tgrelid::regclass::text as table_name,tgname,pg_get_triggerdef(oid) as definition from pg_trigger where not tgisinternal order by tgrelid::regclass::text,tgname"),
  extensions:await q('select extname,extversion from pg_extension'),
  buckets:await q('select * from storage.buckets')
 };
 writeFileSync('docs/evidence/local-schema.json',JSON.stringify(dictionary,null,2));
} catch(e){console.error(e.message);process.exitCode=1}
finally{
 writeFileSync('docs/evidence-local-tests.json',JSON.stringify({environment:'PGlite PostgreSQL; local Auth/Storage contracts, no hosted authentication or file service',results},null,2));
 await db.close();
 if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
 console.log(`${results.filter(r=>r.status==='PASS').length} PASS / ${results.filter(r=>r.status==='FAIL').length} FAIL`);
}
