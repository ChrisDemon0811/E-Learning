-- Entity extensions. Each course/document has one current 384-dimensional embedding.
alter table public.vai_tro add check((id=1 and ma_vai_tro='ADMIN') or
  (id=2 and ma_vai_tro='GIANG_VIEN') or (id=3 and ma_vai_tro='HOC_VIEN'));
alter table public.goi_y_khoa_hoc
  add column phien_ban_thuat_toan text not null default 'content-v1',
  add column phan_hoi text check(phan_hoi in ('HUU_ICH','KHONG_PHU_HOP'));
alter table public.khoa_hoc
  add column embedding extensions.vector(384),
  add column embedding_model text,
  add column embedding_updated_at timestamptz,
  add constraint ck_khoa_embedding check (
    (embedding is null and embedding_model is null and embedding_updated_at is null) or
    (embedding is not null and embedding_model = 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'
     and embedding_model is not null and embedding_updated_at is not null and extensions.vector_norm(embedding)>0));

alter table public.chu_de
  add column bkt_p_l0 double precision not null default 0.2 check(bkt_p_l0 between 0 and 1),
  add column bkt_p_t double precision not null default 0.1 check(bkt_p_t between 0 and 1),
  add column bkt_p_g double precision not null default 0.2 check(bkt_p_g > 0 and bkt_p_g < 1),
  add column bkt_p_s double precision not null default 0.1 check(bkt_p_s > 0 and bkt_p_s < 1),
  add column bkt_phien_ban text not null default 'bkt-v1',
  add constraint ck_bkt_phan_biet check(bkt_p_g + bkt_p_s < 1);

alter table public.tai_lieu
  add column pham_vi text not null default 'NOI_BO' check(pham_vi in ('NOI_BO','HOC_VIEN')),
  add column kich_thuoc_byte bigint check(kich_thuoc_byte between 1 and 20971520),
  add column mime_type text not null default 'application/pdf' check(mime_type='application/pdf'),
  add column so_trang integer check(so_trang>0),
  add column ma_bam_sha256 text check(ma_bam_sha256 ~ '^[a-f0-9]{64}$'),
  add column loi_xu_ly text,
  add column ngay_xu_ly timestamptz,
  add constraint uq_tai_lieu_duong_dan unique(duong_dan),
  add constraint ck_tai_lieu_pdf check(loai_file='PDF' and duong_dan ~ '^[1-9][0-9]*/[A-Za-z0-9_-]+[.]pdf$'
    and split_part(duong_dan,'/',1)=khoa_hoc_id::text),
  add constraint ck_tai_lieu_xu_ly check(trang_thai_xu_ly <> 'HOAN_TAT' or
    (length(btrim(noi_dung_trich_xuat))>0 and noi_dung_trich_xuat is not null and so_trang is not null and ngay_xu_ly is not null));

create table public.doan_tai_lieu (
  id bigint generated always as identity primary key,
  tai_lieu_id bigint not null references public.tai_lieu(id) on delete restrict,
  noi_dung text not null check(length(btrim(noi_dung))>0),
  trang_bat_dau integer not null check(trang_bat_dau>0),
  trang_ket_thuc integer not null check(trang_ket_thuc>=trang_bat_dau),
  thu_tu integer not null check(thu_tu>0),
  embedding extensions.vector(384),
  embedding_model text,
  ngay_tao timestamptz not null default now(),
  unique(tai_lieu_id,thu_tu),
  check ((embedding is null and embedding_model is null) or (embedding is not null
    and embedding_model is not null and embedding_model='sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'
    and extensions.vector_norm(embedding)>0))
);
-- Evidence is many-to-many: one question can cite several chunks, reused by other questions.
create table public.cau_hoi_doan_tai_lieu (
  cau_hoi_id bigint not null references public.cau_hoi(id) on delete restrict,
  doan_tai_lieu_id bigint not null references public.doan_tai_lieu(id) on delete restrict,
  primary key(cau_hoi_id, doan_tai_lieu_id)
);
create table public.nang_luc_hoc_vien (
  hoc_vien_id uuid not null references public.nguoi_dung(id) on delete restrict,
  chu_de_id bigint not null references public.chu_de(id) on delete restrict,
  xac_suat_thanh_thao double precision not null check(xac_suat_thanh_thao between 0 and 1),
  tong_so_cau_da_lam integer not null default 0 check(tong_so_cau_da_lam>=0),
  tong_so_cau_dung integer not null default 0 check(tong_so_cau_dung between 0 and tong_so_cau_da_lam),
  lan_cap_nhat_cuoi timestamptz not null default now(),
  primary key(hoc_vien_id,chu_de_id)
);
create table public.chu_de_tien_quyet (
  chu_de_id bigint not null references public.chu_de(id) on delete restrict,
  chu_de_tien_quyet_id bigint not null references public.chu_de(id) on delete restrict,
  primary key(chu_de_id,chu_de_tien_quyet_id),
  check(chu_de_id<>chu_de_tien_quyet_id)
);
alter table public.bai_kiem_tra
  add column muc_dich text not null default 'DANH_GIA' check(muc_dich in ('DANH_GIA','LUYEN_TAP')),
  add column pham_vi text not null default 'KHOA_HOC' check(pham_vi in ('KHOA_HOC','CA_NHAN')),
  add column hoc_vien_id uuid references public.nguoi_dung(id) on delete restrict,
  add column cong_bo_dap_an_luc timestamptz,
  add constraint ck_de_ca_nhan check((pham_vi='CA_NHAN')=(hoc_vien_id is not null)),
  add constraint ck_thoi_gian_de check(thoi_gian_phut between 1 and 1440),
  add constraint ck_diem_dat check(diem_dat between 0 and 100);
alter table public.luot_lam_bai
  add column tong_so_cau integer not null default 0 check(tong_so_cau>=0),
  add column diem_toi_da numeric(10,2) not null default 0 check(diem_toi_da>=0),
  add column han_nop timestamptz not null,
  add constraint ck_ket_qua_luot check(so_cau_dung between 0 and tong_so_cau and tong_diem between 0 and diem_toi_da
    and ty_le_dung between 0 and 100 and han_nop>thoi_gian_bat_dau
    and (thoi_gian_nop is null or thoi_gian_nop>=thoi_gian_bat_dau)
    and ((trang_thai='DANG_LAM')=(thoi_gian_nop is null)));
alter table public.luot_lam_bai alter column tong_diem type numeric(10,2);
alter table public.danh_gia_nang_luc
  add column bkt_phien_ban text not null default 'bkt-v1',
  add column bkt_tham_so jsonb not null default '{}'::jsonb,
  add column xac_suat_truoc double precision check(xac_suat_truoc between 0 and 1),
  add column xac_suat_sau double precision check(xac_suat_sau between 0 and 1),
  add constraint ck_danh_gia check(so_cau>0 and so_cau_dung between 0 and so_cau and ty_le_dung between 0 and 100);
alter table public.buoc_lo_trinh
  add column luot_hoan_thanh_id bigint references public.luot_lam_bai(id) on delete restrict,
  add constraint ck_buoc_loai check(
    (loai_buoc='XEM_BAI_HOC' and bai_hoc_id is not null and bai_kiem_tra_id is null and so_cau_luyen_tap is null and luot_hoan_thanh_id is null) or
    (loai_buoc='LAM_CAU_HOI_LUYEN_TAP' and bai_hoc_id is null and bai_kiem_tra_id is not null and chu_de_id is not null and so_cau_luyen_tap>0) or
    (loai_buoc='LAM_BAI_KIEM_TRA' and bai_hoc_id is null and bai_kiem_tra_id is not null and so_cau_luyen_tap is null));
alter table public.chuong add check(thu_tu>0);
alter table public.bai_hoc add check(thu_tu>0 and (thoi_luong is null or thoi_luong>0)),
  add constraint ck_noi_dung_bai check(
    (loai_noi_dung='VAN_BAN' and noi_dung is not null and length(btrim(noi_dung))>0 and duong_dan is null) or
    (loai_noi_dung in ('VIDEO','TAI_LIEU') and duong_dan is not null and length(btrim(duong_dan))>0 and noi_dung is null));
alter table public.lua_chon add check(thu_tu>0 and length(btrim(noi_dung))>0);
alter table public.cau_hoi add check(length(btrim(noi_dung))>0),
  add constraint ck_nguoi_duyet check(trang_thai_duyet<>'DA_DUYET' or nguoi_duyet_id is not null);
alter table public.bai_kiem_tra_cau_hoi add check(thu_tu>0 and diem>0),
  add unique(bai_kiem_tra_id,thu_tu) deferrable initially deferred;
alter table public.buoc_lo_trinh add check(thu_tu>0);
alter table public.nhat_ky_ai add check(so_token is null or so_token>=0);
alter table public.tien_do_bai_hoc add check((trang_thai='HOAN_THANH')=(ngay_hoan_thanh is not null));

create index ix_khoa_vector on public.khoa_hoc using hnsw(embedding extensions.vector_cosine_ops);
create index ix_doan_vector on public.doan_tai_lieu using hnsw(embedding extensions.vector_cosine_ops);
-- Build a usable prefix index for EVERY FK unless an existing index already covers that prefix.
do $$ declare r record; cols text; begin
 for r in select * from pg_constraint where contype='f' and connamespace='public'::regnamespace loop
   if not exists(select 1 from pg_index i where i.indrelid=r.conrelid and i.indisvalid
      and i.indpred is null and array(select v from unnest(i.indkey) with ordinality k(v,n)
        where n<=cardinality(r.conkey) order by n)=r.conkey) then
     select string_agg(quote_ident(a.attname),',' order by k.ord) into cols
       from unnest(r.conkey) with ordinality k(num,ord)
       join pg_attribute a on a.attrelid=r.conrelid and a.attnum=k.num;
     execute format('create index %I on %s(%s)', 'ix_fk_'||r.oid, r.conrelid::regclass, cols);
   end if;
 end loop;
end $$;
