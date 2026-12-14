-- Schema v2: dành cho Supabase database MỚI; không chạy ghi đè schema đã tồn tại.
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
create table public.vai_tro (
  id           smallint primary key,
  ma_vai_tro   text not null unique,                 -- ADMIN, GIANG_VIEN, HOC_VIEN
  ten_vai_tro  text not null,
  mo_ta        text
);

insert into public.vai_tro (id, ma_vai_tro, ten_vai_tro, mo_ta) values
  (1, 'ADMIN',      'Quản trị viên', 'Quản lý toàn hệ thống'),
  (2, 'GIANG_VIEN', 'Giảng viên',    'Tạo khóa học, tải tài liệu, duyệt câu hỏi'),
  (3, 'HOC_VIEN',   'Học viên',      'Đăng ký khóa học, học và làm bài kiểm tra');

-- Hồ sơ người dùng. id trùng với auth.users.id (Supabase Auth giữ email/mật khẩu).
create table public.nguoi_dung (
  id                uuid primary key references auth.users (id) on delete restrict,
  vai_tro_id        smallint not null references public.vai_tro (id),
  email             text not null,                   -- bản sao của auth.users.email để tiện truy vấn
  ho_ten            text not null,
  anh_dai_dien      text,
  trang_thai        text not null default 'HOAT_DONG'
                    check (trang_thai in ('HOAT_DONG', 'BI_KHOA')),
  ngay_tao          timestamptz not null default now(),

  -- Cột riêng của GIẢNG VIÊN (null với vai trò khác)
  hoc_vi            text,
  chuyen_mon        text,
  gioi_thieu        text,

  -- Cột riêng của HỌC VIÊN (null với vai trò khác)
  trinh_do          text check (trinh_do in ('CO_BAN', 'TRUNG_CAP', 'NANG_CAO')),
  muc_tieu_hoc_tap  text
);

-- ---------- NHÓM 2: PHÂN LOẠI KHÓA HỌC ----------

create table public.linh_vuc (
  id     bigint generated always as identity primary key,
  ten    text not null unique,                       -- vd: Lập trình, Thiết kế
  mo_ta  text
);

create table public.the (
  id   bigint generated always as identity primary key,
  ten  text not null unique                          -- vd: python, java, machine-learning
);

-- ---------- NHÓM 3: NỘI DUNG HỌC ----------
-- khoa_hoc -> chuong -> chu_de / bai_hoc
-- chu_de là đơn vị nhỏ nhất để đánh giá năng lực (vd: "Inheritance").

create table public.khoa_hoc (
  id             bigint generated always as identity primary key,
  giang_vien_id  uuid not null references public.nguoi_dung (id),
  linh_vuc_id    bigint not null references public.linh_vuc (id),
  tieu_de        text not null,
  mo_ta          text,
  cap_do         text not null default 'CO_BAN'
                 check (cap_do in ('CO_BAN', 'TRUNG_CAP', 'NANG_CAO')),
  anh_bia        text,
  trang_thai     text not null default 'NHAP'
                 check (trang_thai in ('NHAP', 'DA_XUAT_BAN', 'AN')),
  ngay_tao       timestamptz not null default now()
);

create table public.khoa_hoc_the (
  khoa_hoc_id  bigint not null references public.khoa_hoc (id) on delete restrict,
  the_id       bigint not null references public.the (id) on delete restrict,
  primary key (khoa_hoc_id, the_id)
);

create table public.chuong (
  id           bigint generated always as identity primary key,
  khoa_hoc_id  bigint not null references public.khoa_hoc (id) on delete restrict,
  tieu_de      text not null,
  thu_tu       integer not null,
  -- deferrable: cho phép đổi thứ tự nhiều chương trong cùng một lệnh/transaction
  unique (khoa_hoc_id, thu_tu) deferrable initially deferred
);

create table public.chu_de (
  id         bigint generated always as identity primary key,
  chuong_id  bigint not null references public.chuong (id) on delete restrict,
  ten        text not null,                          -- vd: Class, Object, Inheritance
  mo_ta      text,
  unique (chuong_id, ten)
);

create table public.bai_hoc (
  id             bigint generated always as identity primary key,
  chuong_id      bigint not null references public.chuong (id) on delete restrict,
  chu_de_id      bigint references public.chu_de (id) on delete restrict,
  tieu_de        text not null,
  loai_noi_dung  text not null check (loai_noi_dung in ('VIDEO', 'VAN_BAN', 'TAI_LIEU')),
  duong_dan      text,                               -- URL video / đường dẫn file
  noi_dung       text,
  thoi_luong     integer,                            -- phút
  thu_tu         integer not null,
  unique (chuong_id, thu_tu) deferrable initially deferred
);

-- File PDF giảng viên/admin tải lên làm nguồn để AI ra đề.
-- File thật nằm trong Supabase Storage (bucket 'tai-lieu');
-- duong_dan là đường dẫn trong bucket, quy ước: '<khoa_hoc_id>/<ten_file>'.
create table public.tai_lieu (
  id                   bigint generated always as identity primary key,
  khoa_hoc_id          bigint not null references public.khoa_hoc (id) on delete restrict,
  chuong_id            bigint references public.chuong (id) on delete restrict,
  nguoi_tai_len_id     uuid not null references public.nguoi_dung (id),
  ten_file             text not null,
  duong_dan            text not null,
  loai_file            text not null default 'PDF',
  noi_dung_trich_xuat  text,
  trang_thai_xu_ly     text not null default 'CHUA_XU_LY'
                       check (trang_thai_xu_ly in ('CHUA_XU_LY', 'DANG_XU_LY', 'HOAN_TAT', 'LOI')),
  ngay_tai_len         timestamptz not null default now()
);

-- ---------- NHÓM 4: NGÂN HÀNG CÂU HỎI VÀ BÀI KIỂM TRA ----------
-- Giả định: mỗi câu trắc nghiệm có MỘT đáp án đúng.
-- Đáp án đúng + giải thích nằm ở bảng riêng dap_an để học viên KHÔNG
-- đọc được trước khi nộp bài (RLS không ẩn được từng cột của một dòng).

create table public.cau_hoi (
  id                bigint generated always as identity primary key,
  chu_de_id         bigint not null references public.chu_de (id),
  tai_lieu_id       bigint references public.tai_lieu (id) on delete restrict,
  nguoi_tao_id      uuid not null references public.nguoi_dung (id),
  noi_dung          text not null,
  do_kho            text not null default 'TRUNG_BINH'
                    check (do_kho in ('DE', 'TRUNG_BINH', 'KHO')),
  nguon_tao         text not null default 'THU_CONG'
                    check (nguon_tao in ('THU_CONG', 'AI')),
  trang_thai_duyet  text not null default 'CHO_DUYET'
                    check (trang_thai_duyet in ('CHO_DUYET', 'DA_DUYET', 'TU_CHOI')),
  nguoi_duyet_id    uuid references public.nguoi_dung (id),
  ngay_tao          timestamptz not null default now()
);

create table public.lua_chon (
  id          bigint generated always as identity primary key,
  cau_hoi_id  bigint not null references public.cau_hoi (id) on delete restrict,
  noi_dung    text not null,
  thu_tu      integer not null,
  unique (cau_hoi_id, thu_tu),
  unique (id, cau_hoi_id)                            -- để bảng khác tham chiếu cặp (lựa chọn, câu hỏi)
);

create table public.dap_an (
  cau_hoi_id   bigint primary key references public.cau_hoi (id) on delete restrict,
  lua_chon_id  bigint not null,
  giai_thich   text,
  -- đảm bảo lựa chọn đúng phải thuộc chính câu hỏi này
  foreign key (lua_chon_id, cau_hoi_id) references public.lua_chon (id, cau_hoi_id)
);

create table public.bai_kiem_tra (
  id              bigint generated always as identity primary key,
  khoa_hoc_id     bigint not null references public.khoa_hoc (id) on delete restrict,
  chuong_id       bigint references public.chuong (id) on delete restrict,
  tieu_de         text not null,
  loai            text not null check (loai in ('CHUONG', 'KHOA_HOC')),
  thoi_gian_phut  integer not null default 30,
  diem_dat        numeric(5,2) not null default 50,  -- % tối thiểu để đạt
  trang_thai      text not null default 'NHAP'
                  check (trang_thai in ('NHAP', 'DA_XUAT_BAN', 'AN')),
  nguoi_tao_id    uuid not null references public.nguoi_dung (id),
  ngay_tao        timestamptz not null default now(),
  -- bài theo chương phải có chuong_id; bài cả khóa thì chuong_id để trống
  check ((loai = 'CHUONG' and chuong_id is not null)
      or (loai = 'KHOA_HOC' and chuong_id is null))
);

create table public.bai_kiem_tra_cau_hoi (
  bai_kiem_tra_id  bigint not null references public.bai_kiem_tra (id) on delete restrict,
  cau_hoi_id       bigint not null references public.cau_hoi (id),
  thu_tu           integer not null,
  diem             numeric(5,2) not null default 1,
  primary key (bai_kiem_tra_id, cau_hoi_id)
);

-- ---------- NHÓM 5: QUÁ TRÌNH HỌC ----------

create table public.dang_ky_khoa_hoc (
  id                 bigint generated always as identity primary key,
  hoc_vien_id        uuid not null references public.nguoi_dung (id) on delete restrict,
  khoa_hoc_id        bigint not null references public.khoa_hoc (id) on delete restrict,
  ngay_dang_ky       timestamptz not null default now(),
  trang_thai         text not null default 'DANG_HOC'
                     check (trang_thai in ('DANG_HOC', 'HOAN_THANH', 'HUY')),
  tien_do_phan_tram  numeric(5,2) not null default 0
                     check (tien_do_phan_tram between 0 and 100),
  unique (hoc_vien_id, khoa_hoc_id)
);

create table public.tien_do_bai_hoc (
  id                    bigint generated always as identity primary key,
  dang_ky_khoa_hoc_id   bigint not null references public.dang_ky_khoa_hoc (id) on delete restrict,
  bai_hoc_id            bigint not null references public.bai_hoc (id) on delete restrict,
  trang_thai            text not null default 'CHUA_HOC'
                        check (trang_thai in ('CHUA_HOC', 'DANG_HOC', 'HOAN_THANH')),
  ngay_hoan_thanh       timestamptz,
  unique (dang_ky_khoa_hoc_id, bai_hoc_id)
);

-- ---------- NHÓM 6: KẾT QUẢ LÀM BÀI VÀ ĐÁNH GIÁ NĂNG LỰC ----------

create table public.luot_lam_bai (
  id                 bigint generated always as identity primary key,
  hoc_vien_id        uuid not null references public.nguoi_dung (id) on delete restrict,
  bai_kiem_tra_id    bigint not null references public.bai_kiem_tra (id),
  thoi_gian_bat_dau  timestamptz not null default now(),
  thoi_gian_nop      timestamptz,
  so_cau_dung        integer not null default 0,
  tong_diem          numeric(6,2) not null default 0,
  ty_le_dung         numeric(5,2) not null default 0,   -- %
  trang_thai         text not null default 'DANG_LAM'
                     check (trang_thai in ('DANG_LAM', 'DA_NOP', 'HET_GIO'))
);

-- mỗi học viên chỉ có 1 lượt đang làm dở cho mỗi bài kiểm tra
create unique index uq_luot_lam_bai_dang_lam
  on public.luot_lam_bai (hoc_vien_id, bai_kiem_tra_id)
  where trang_thai = 'DANG_LAM';

create table public.tra_loi (
  id               bigint generated always as identity primary key,
  luot_lam_bai_id  bigint not null references public.luot_lam_bai (id) on delete restrict,
  cau_hoi_id       bigint not null references public.cau_hoi (id),
  lua_chon_id      bigint,                           -- null = bỏ trống
  dung             boolean not null default false,   -- backend ghi khi chấm; client KHÔNG đọc/ghi được
  unique (luot_lam_bai_id, cau_hoi_id),
  -- lựa chọn phải thuộc đúng câu hỏi (không kiểm tra khi lua_chon_id null)
  foreign key (lua_chon_id, cau_hoi_id) references public.lua_chon (id, cau_hoi_id)
);

-- Kết quả đánh giá của MỘT lượt làm bài, theo TỪNG chủ đề.
create table public.danh_gia_nang_luc (
  id               bigint generated always as identity primary key,
  luot_lam_bai_id  bigint not null references public.luot_lam_bai (id) on delete restrict,
  hoc_vien_id      uuid not null references public.nguoi_dung (id) on delete restrict,
  chu_de_id        bigint not null references public.chu_de (id),
  so_cau           integer not null,
  so_cau_dung      integer not null,
  ty_le_dung       numeric(5,2) not null,
  muc_do           text not null check (muc_do in ('YEU', 'TRUNG_BINH', 'KHA', 'GIOI')),
  nhan_xet         text,                             -- nhận xét do AI viết (nếu có)
  ngay_tao         timestamptz not null default now(),
  unique (luot_lam_bai_id, chu_de_id)
);

-- ---------- NHÓM 7: LỘ TRÌNH HỌC TẬP CÁ NHÂN HÓA ----------

create table public.lo_trinh_hoc_tap (
  id               bigint generated always as identity primary key,
  hoc_vien_id      uuid not null references public.nguoi_dung (id) on delete restrict,
  khoa_hoc_id      bigint not null references public.khoa_hoc (id) on delete restrict,
  luot_lam_bai_id  bigint references public.luot_lam_bai (id) on delete restrict,
  loai             text not null default 'CHINH' check (loai in ('CHINH', 'ON_TAP')),
  tieu_de          text not null,
  tom_tat          text,
  trang_thai       text not null default 'DANG_THUC_HIEN'
                   check (trang_thai in ('DANG_THUC_HIEN', 'HOAN_THANH', 'BO_QUA')),
  ngay_tao         timestamptz not null default now()
);

create table public.buoc_lo_trinh (
  id                bigint generated always as identity primary key,
  lo_trinh_id       bigint not null references public.lo_trinh_hoc_tap (id) on delete restrict,
  thu_tu            integer not null,
  loai_buoc         text not null
                    check (loai_buoc in ('XEM_BAI_HOC', 'LAM_CAU_HOI_LUYEN_TAP', 'LAM_BAI_KIEM_TRA')),
  chu_de_id         bigint references public.chu_de (id) on delete restrict,
  bai_hoc_id        bigint references public.bai_hoc (id) on delete restrict,
  bai_kiem_tra_id   bigint references public.bai_kiem_tra (id) on delete restrict,
  so_cau_luyen_tap  integer,
  ly_do             text,
  trang_thai        text not null default 'CHUA_LAM' check (trang_thai in ('CHUA_LAM', 'HOAN_THANH')),
  unique (lo_trinh_id, thu_tu),
  -- mỗi loại bước phải có đủ dữ liệu tương ứng
  -- (on delete restrict có thể làm rỗng bai_hoc_id/bai_kiem_tra_id; khi đó cần sửa/xóa bước)
  check (
       (loai_buoc = 'XEM_BAI_HOC'           and bai_hoc_id is not null)
    or (loai_buoc = 'LAM_BAI_KIEM_TRA'      and bai_kiem_tra_id is not null)
    or (loai_buoc = 'LAM_CAU_HOI_LUYEN_TAP' and chu_de_id is not null and so_cau_luyen_tap is not null and bai_kiem_tra_id is not null)
  )
);

-- ---------- NHÓM 8: SỞ THÍCH, HÀNH VI VÀ GỢI Ý ----------

create table public.hoc_vien_quan_tam (
  hoc_vien_id  uuid not null references public.nguoi_dung (id) on delete restrict,
  linh_vuc_id  bigint not null references public.linh_vuc (id) on delete restrict,
  primary key (hoc_vien_id, linh_vuc_id)
);

create table public.lich_su_tim_kiem (
  id             bigint generated always as identity primary key,
  nguoi_dung_id  uuid not null references public.nguoi_dung (id) on delete restrict,
  tu_khoa        text not null,
  thoi_gian      timestamptz not null default now()
);

create table public.luot_xem_khoa_hoc (
  id             bigint generated always as identity primary key,
  nguoi_dung_id  uuid not null references public.nguoi_dung (id) on delete restrict,
  khoa_hoc_id    bigint not null references public.khoa_hoc (id) on delete restrict,
  thoi_gian      timestamptz not null default now()
);

create table public.goi_y_khoa_hoc (
  id            bigint generated always as identity primary key,
  hoc_vien_id   uuid not null references public.nguoi_dung (id) on delete restrict,
  khoa_hoc_id   bigint not null references public.khoa_hoc (id) on delete restrict,
  diem_phu_hop  numeric(5,4) not null check (diem_phu_hop between 0 and 1),
  ly_do         text,
  da_xem        boolean not null default false,
  da_dang_ky    boolean not null default false,
  ngay_tao      timestamptz not null default now()
);

-- ---------- NHÓM 9 (TÙY CHỌN): NHẬT KÝ GỌI AI ----------

create table public.nhat_ky_ai (
  id             bigint generated always as identity primary key,
  nguoi_dung_id  uuid references public.nguoi_dung (id) on delete restrict,
  muc_dich       text not null
                 check (muc_dich in ('SINH_CAU_HOI', 'NHAN_XET_NANG_LUC', 'LO_TRINH', 'GOI_Y_KHOA_HOC')),
  mo_hinh        text,
  dau_vao        text,
  ket_qua        text,
  so_token       integer,
  thanh_cong     boolean not null default true,
  thoi_gian      timestamptz not null default now()
);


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

-- MVP serializes writes to avoid write skew across graph, publication and submission.
-- READ COMMITTED is required so statements after taking the lock see preceding commits.
create function private.khoa_ghi() returns trigger language plpgsql set search_path='' as $$
begin
 if current_setting('transaction_isolation')<>'read committed' then
   raise exception 'Writes require READ COMMITTED isolation';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 return null;
end $$;

-- Freeze relationships in the content hierarchy. A move requires creating a new version.
create function private.bao_toan_lich_su() returns trigger
language plpgsql security definer set search_path='' as $$
declare oldj jsonb:=to_jsonb(old); newj jsonb; r record; col text; q bigint; de bigint;
begin
 if tg_op='UPDATE' then
   newj:=to_jsonb(new);
   if oldj->'id' is distinct from newj->'id' then raise exception 'Không đổi khóa chính'; end if;
   for r in select conkey from pg_constraint where conrelid=tg_relid and contype='f' loop
     for col in select attname from pg_attribute where attrelid=tg_relid and attnum=any(r.conkey) loop
       if (oldj->col) is distinct from (newj->col) and not
          ((tg_table_name='tra_loi' and col='lua_chon_id') or
           (tg_table_name='nguoi_dung' and col='vai_tro_id') or
           (tg_table_name='cau_hoi' and col='nguoi_duyet_id') or
           (tg_table_name='buoc_lo_trinh' and col='luot_hoan_thanh_id')) then
         raise exception 'Quan hệ %.% bất biến; tạo bản ghi phiên bản mới',tg_table_name,col;
       end if;
     end loop;
   end loop;
 end if;
 if tg_table_name='bai_kiem_tra' then
   de:=old.id;
   if exists(select 1 from public.luot_lam_bai where bai_kiem_tra_id=de)
      and (tg_op='DELETE' or (oldj-'trang_thai') is distinct from (newj-'trang_thai')) then
     raise exception 'Đề đã được sử dụng: tạo phiên bản mới';
   end if;
 elsif tg_table_name='bai_kiem_tra_cau_hoi' then
   if tg_op='INSERT' then de:=new.bai_kiem_tra_id; else de:=old.bai_kiem_tra_id; end if;
   if exists(select 1 from public.luot_lam_bai where bai_kiem_tra_id=de) then
     raise exception 'Không thay cấu trúc đề đã sử dụng';
   end if;
 elsif tg_table_name in ('cau_hoi','lua_chon','dap_an','cau_hoi_doan_tai_lieu') then
   if tg_table_name='cau_hoi' then q:=old.id;
   elsif tg_op='INSERT' then q:=new.cau_hoi_id;
   else q:=old.cau_hoi_id; end if;
   if exists(select 1 from public.bai_kiem_tra_cau_hoi b join public.luot_lam_bai l on l.bai_kiem_tra_id=b.bai_kiem_tra_id where b.cau_hoi_id=q) then
     raise exception 'Câu hỏi đã sử dụng: tạo phiên bản mới';
   end if;
 elsif tg_table_name='luot_lam_bai' and oldj->>'trang_thai'<>'DANG_LAM' then
   raise exception 'Lượt đã nộp là bất biến';
 elsif tg_table_name='tra_loi' then
   if exists(select 1 from public.luot_lam_bai l where l.id=old.luot_lam_bai_id and l.trang_thai<>'DANG_LAM') then
     raise exception 'Không sửa trả lời sau nộp';
   end if;
 elsif tg_table_name='danh_gia_nang_luc' then
   raise exception 'Lịch sử đánh giá bất biến';
 elsif tg_table_name='doan_tai_lieu' then
   if exists(select 1 from public.cau_hoi_doan_tai_lieu s
     join public.bai_kiem_tra_cau_hoi x on x.cau_hoi_id=s.cau_hoi_id
     join public.luot_lam_bai l on l.bai_kiem_tra_id=x.bai_kiem_tra_id where s.doan_tai_lieu_id=old.id)
     and (tg_op='DELETE' or (oldj-'embedding'-'embedding_model') is distinct from (newj-'embedding'-'embedding_model')) then
     raise exception 'Đoạn nguồn đã dùng trong lịch sử là bất biến';
   end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

-- Cross-table constraints cannot be CHECK subqueries. These deferred constraint triggers
-- validate the committed state, including changes in parent rows, under the shared write lock.
create function private.kiem_tra_toan_ven() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.khoa_hoc k join public.nguoi_dung n on n.id=k.giang_vien_id join public.vai_tro v on v.id=n.vai_tro_id where v.ma_vai_tro<>'GIANG_VIEN') then
   raise exception 'Chủ khóa học phải là GIANG_VIEN'; end if;
 if exists(select 1 from (
   select hoc_vien_id as id from public.dang_ky_khoa_hoc union all select hoc_vien_id from public.luot_lam_bai
   union all select hoc_vien_id from public.nang_luc_hoc_vien union all select hoc_vien_id from public.lo_trinh_hoc_tap
   union all select hoc_vien_id from public.hoc_vien_quan_tam union all select hoc_vien_id from public.goi_y_khoa_hoc
   union all select hoc_vien_id from public.bai_kiem_tra where hoc_vien_id is not null
 ) s join public.nguoi_dung n on n.id=s.id join public.vai_tro v on v.id=n.vai_tro_id where v.ma_vai_tro<>'HOC_VIEN') then
   raise exception 'Quan hệ học viên cần vai trò HOC_VIEN'; end if;
 if exists(select 1 from public.bai_hoc b join public.chu_de d on d.id=b.chu_de_id where b.chuong_id<>d.chuong_id) then
   raise exception 'Chủ đề bài học khác chương'; end if;
 if exists(select 1 from public.tai_lieu t join public.chuong c on c.id=t.chuong_id where t.khoa_hoc_id<>c.khoa_hoc_id)
 or exists(select 1 from public.bai_kiem_tra b join public.chuong c on c.id=b.chuong_id where b.khoa_hoc_id<>c.khoa_hoc_id) then
   raise exception 'Chương không thuộc khóa học'; end if;
 if exists(select 1 from public.tai_lieu t join public.nguoi_dung n on n.id=t.nguoi_tai_len_id join public.vai_tro v on v.id=n.vai_tro_id
   join public.khoa_hoc k on k.id=t.khoa_hoc_id where v.ma_vai_tro<>'ADMIN' and (v.ma_vai_tro<>'GIANG_VIEN' or k.giang_vien_id<>n.id)) then
   raise exception 'Người tải tài liệu không quản lý khóa'; end if;
 if exists(select 1 from public.cau_hoi q join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   join public.tai_lieu t on t.id=q.tai_lieu_id where t.khoa_hoc_id<>c.khoa_hoc_id or (t.chuong_id is not null and t.chuong_id<>c.id)) then
   raise exception 'Tài liệu nguồn ngoài phạm vi câu hỏi'; end if;
 if exists(select 1 from public.cau_hoi_doan_tai_lieu s join public.cau_hoi q on q.id=s.cau_hoi_id
   join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   join public.doan_tai_lieu x on x.id=s.doan_tai_lieu_id join public.tai_lieu t on t.id=x.tai_lieu_id
   where t.khoa_hoc_id<>c.khoa_hoc_id or (t.chuong_id is not null and t.chuong_id<>c.id)) then
   raise exception 'Đoạn nguồn ngoài phạm vi câu hỏi'; end if;
 if exists(select 1 from public.doan_tai_lieu x join public.tai_lieu t on t.id=x.tai_lieu_id
    where t.so_trang is null or x.trang_ket_thuc>t.so_trang) then raise exception 'Đoạn vượt số trang tài liệu'; end if;
 if exists(select 1 from public.cau_hoi q join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   join public.khoa_hoc k on k.id=c.khoa_hoc_id join public.nguoi_dung n on n.id=q.nguoi_tao_id join public.vai_tro v on v.id=n.vai_tro_id
   where v.ma_vai_tro<>'ADMIN' and (v.ma_vai_tro<>'GIANG_VIEN' or n.id<>k.giang_vien_id))
 or exists(select 1 from public.cau_hoi q join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   join public.khoa_hoc k on k.id=c.khoa_hoc_id join public.nguoi_dung n on n.id=q.nguoi_duyet_id join public.vai_tro v on v.id=n.vai_tro_id
   where v.ma_vai_tro<>'ADMIN' and (v.ma_vai_tro<>'GIANG_VIEN' or n.id<>k.giang_vien_id)) then
   raise exception 'Người tạo/duyệt câu hỏi ngoài quyền quản lý'; end if;
 if exists(select 1 from public.bai_kiem_tra b join public.khoa_hoc k on k.id=b.khoa_hoc_id
   join public.nguoi_dung n on n.id=b.nguoi_tao_id join public.vai_tro v on v.id=n.vai_tro_id
   where v.ma_vai_tro<>'ADMIN' and (v.ma_vai_tro<>'GIANG_VIEN' or n.id<>k.giang_vien_id)) then
   raise exception 'Người tạo đề ngoài quyền quản lý'; end if;
 if exists(select 1 from public.cau_hoi q where q.trang_thai_duyet='DA_DUYET' and (
   (select count(*) from public.lua_chon l where l.cau_hoi_id=q.id)<2 or
   not exists(select 1 from public.dap_an a where a.cau_hoi_id=q.id))) then
   raise exception 'Câu đã duyệt cần >=2 lựa chọn và đúng một đáp án'; end if;
 if exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.bai_kiem_tra b on b.id=x.bai_kiem_tra_id
   join public.cau_hoi q on q.id=x.cau_hoi_id join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   where b.khoa_hoc_id<>c.khoa_hoc_id or (b.chuong_id is not null and b.chuong_id<>c.id)) then
   raise exception 'Câu hỏi không thuộc phạm vi đề'; end if;
 if exists(select 1 from public.bai_kiem_tra b where b.trang_thai='DA_XUAT_BAN' and (
   not exists(select 1 from public.bai_kiem_tra_cau_hoi x where x.bai_kiem_tra_id=b.id) or
   exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.cau_hoi q on q.id=x.cau_hoi_id where x.bai_kiem_tra_id=b.id and q.trang_thai_duyet<>'DA_DUYET'))) then
   raise exception 'Không xuất bản đề rỗng hoặc câu chưa duyệt'; end if;
 if exists(select 1 from public.tien_do_bai_hoc p join public.dang_ky_khoa_hoc dk on dk.id=p.dang_ky_khoa_hoc_id
   join public.bai_hoc b on b.id=p.bai_hoc_id join public.chuong c on c.id=b.chuong_id where dk.khoa_hoc_id<>c.khoa_hoc_id) then
   raise exception 'Tiến độ bài học ngoài khóa đăng ký'; end if;
 if exists(select 1 from public.luot_lam_bai l join public.bai_kiem_tra b on b.id=l.bai_kiem_tra_id
    where (b.hoc_vien_id is not null and b.hoc_vien_id<>l.hoc_vien_id) or not exists(
      select 1 from public.dang_ky_khoa_hoc dk where dk.hoc_vien_id=l.hoc_vien_id and dk.khoa_hoc_id=b.khoa_hoc_id)) then
   raise exception 'Lượt làm bài không có đăng ký hoặc sai học viên'; end if;
 if exists(select 1 from public.tra_loi t join public.luot_lam_bai l on l.id=t.luot_lam_bai_id where not exists(
   select 1 from public.bai_kiem_tra_cau_hoi x where x.bai_kiem_tra_id=l.bai_kiem_tra_id and x.cau_hoi_id=t.cau_hoi_id)) then
   raise exception 'Trả lời chứa câu không thuộc đề'; end if;
 if exists(select 1 from public.danh_gia_nang_luc g join public.luot_lam_bai l on l.id=g.luot_lam_bai_id where
   g.hoc_vien_id<>l.hoc_vien_id or l.trang_thai='DANG_LAM' or not exists(
   select 1 from public.bai_kiem_tra_cau_hoi x join public.cau_hoi q on q.id=x.cau_hoi_id
   where x.bai_kiem_tra_id=l.bai_kiem_tra_id and q.chu_de_id=g.chu_de_id)) then
   raise exception 'Đánh giá sai học viên hoặc thiếu căn cứ chủ đề'; end if;
 if exists(select 1 from public.lo_trinh_hoc_tap r join public.luot_lam_bai l on l.id=r.luot_lam_bai_id
   join public.bai_kiem_tra b on b.id=l.bai_kiem_tra_id where r.hoc_vien_id<>l.hoc_vien_id or r.khoa_hoc_id<>b.khoa_hoc_id or l.trang_thai='DANG_LAM') then
   raise exception 'Lượt nguồn lộ trình sai phạm vi'; end if;
 if exists(select 1 from public.buoc_lo_trinh s join public.lo_trinh_hoc_tap r on r.id=s.lo_trinh_id
   left join public.chu_de d on d.id=s.chu_de_id left join public.chuong cd on cd.id=d.chuong_id
   left join public.bai_hoc h on h.id=s.bai_hoc_id left join public.chuong ch on ch.id=h.chuong_id
   left join public.bai_kiem_tra b on b.id=s.bai_kiem_tra_id
   where (cd.khoa_hoc_id<>r.khoa_hoc_id) or (ch.khoa_hoc_id<>r.khoa_hoc_id) or (b.khoa_hoc_id<>r.khoa_hoc_id)
   or (s.chu_de_id is not null and h.id is not null and h.chu_de_id is distinct from s.chu_de_id)
   or (b.hoc_vien_id is not null and b.hoc_vien_id<>r.hoc_vien_id)
   or (s.loai_buoc='LAM_CAU_HOI_LUYEN_TAP' and (b.muc_dich<>'LUYEN_TAP' or b.pham_vi<>'CA_NHAN'
     or s.so_cau_luyen_tap<>(select count(*) from public.bai_kiem_tra_cau_hoi x where x.bai_kiem_tra_id=b.id)
     or exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.cau_hoi q on q.id=x.cau_hoi_id where x.bai_kiem_tra_id=b.id and q.chu_de_id<>s.chu_de_id)))) then
   raise exception 'Bước lộ trình sai phạm vi hoặc sai tập câu luyện'; end if;
 if exists(select 1 from public.buoc_lo_trinh s join public.lo_trinh_hoc_tap r on r.id=s.lo_trinh_id
   where s.trang_thai='HOAN_THANH' and (
    (s.loai_buoc='XEM_BAI_HOC' and not exists(select 1 from public.tien_do_bai_hoc p join public.dang_ky_khoa_hoc dk on dk.id=p.dang_ky_khoa_hoc_id
      where p.bai_hoc_id=s.bai_hoc_id and dk.hoc_vien_id=r.hoc_vien_id and p.trang_thai='HOAN_THANH')) or
    (s.loai_buoc<>'XEM_BAI_HOC' and not exists(select 1 from public.luot_lam_bai l join public.bai_kiem_tra b on b.id=l.bai_kiem_tra_id
      where l.id=s.luot_hoan_thanh_id and l.hoc_vien_id=r.hoc_vien_id and l.bai_kiem_tra_id=s.bai_kiem_tra_id and l.trang_thai<>'DANG_LAM'
      and case when l.diem_toi_da>0 then l.tong_diem/l.diem_toi_da*100>=b.diem_dat else false end)))) then
   raise exception 'Hoàn thành bước cần bằng chứng học/bài làm đạt'; end if;
 if exists(select 1 from public.lo_trinh_hoc_tap r where r.trang_thai='HOAN_THANH' and
    (not exists(select 1 from public.buoc_lo_trinh s where s.lo_trinh_id=r.id) or
     exists(select 1 from public.buoc_lo_trinh s where s.lo_trinh_id=r.id and s.trang_thai<>'HOAN_THANH'))) then
   raise exception 'Lộ trình chưa hoàn tất các bước'; end if;
 if exists(select 1 from public.chu_de_tien_quyet x join public.chu_de a on a.id=x.chu_de_id join public.chuong ca on ca.id=a.chuong_id
   join public.chu_de b on b.id=x.chu_de_tien_quyet_id join public.chuong cb on cb.id=b.chuong_id where ca.khoa_hoc_id<>cb.khoa_hoc_id) then
   raise exception 'Tiên quyết khác khóa'; end if;
 if exists(with recursive g(a,b) as (
    select chu_de_id,chu_de_tien_quyet_id from public.chu_de_tien_quyet
    union select g.a,x.chu_de_tien_quyet_id from g join public.chu_de_tien_quyet x on x.chu_de_id=g.b
   ) select 1 from g where a=b) then raise exception 'Chu trình kiến thức'; end if;
 return null;
end $$;

do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='public' loop
  execute format('create trigger khoa_ghi before insert or update or delete on public.%I for each statement execute function private.khoa_ghi()',t.tablename);
  execute format('create trigger bao_toan before update or delete on public.%I for each row execute function private.bao_toan_lich_su()',t.tablename);
  execute format('create constraint trigger toan_ven after insert or update or delete on public.%I deferrable initially deferred for each row execute function private.kiem_tra_toan_ven()',t.tablename);
 end loop;
end $$;
-- INSERTs can also change an already used question or exam's structure.
create trigger bao_toan_them before insert on public.bai_kiem_tra_cau_hoi for each row execute function private.bao_toan_lich_su();
create trigger bao_toan_them before insert on public.lua_chon for each row execute function private.bao_toan_lich_su();
create trigger bao_toan_them before insert on public.dap_an for each row execute function private.bao_toan_lich_su();
create trigger bao_toan_them before insert on public.cau_hoi_doan_tai_lieu for each row execute function private.bao_toan_lich_su();

create function private.vai_tro_hien_tai() returns text language sql stable security definer set search_path='' as $$
 select v.ma_vai_tro from public.nguoi_dung n join public.vai_tro v on v.id=n.vai_tro_id
 where n.id=(select auth.uid()) and n.trang_thai='HOAT_DONG'
$$;
create function private.hoat_dong() returns boolean language sql stable security definer set search_path='' as $$
 select private.vai_tro_hien_tai() is not null
$$;
create function private.la_admin() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(private.vai_tro_hien_tai()='ADMIN',false)
$$;
create function private.quan_ly_khoa_hoc(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select private.la_admin() or (private.vai_tro_hien_tai()='GIANG_VIEN' and exists(
   select 1 from public.khoa_hoc where id=p and giang_vien_id=(select auth.uid())))
$$;
create function private.khoa_chuong(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select khoa_hoc_id from public.chuong where id=p
$$;
create function private.khoa_chu_de(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select c.khoa_hoc_id from public.chu_de d join public.chuong c on c.id=d.chuong_id where d.id=p
$$;
create function private.khoa_cau_hoi(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select private.khoa_chu_de(chu_de_id) from public.cau_hoi where id=p
$$;
create function private.khoa_de(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select khoa_hoc_id from public.bai_kiem_tra where id=p
$$;
create function private.khoa_tai_lieu(p bigint) returns bigint language sql stable security definer set search_path='' as $$
 select khoa_hoc_id from public.tai_lieu where id=p
$$;
create function private.duoc_hoc(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select private.vai_tro_hien_tai()='HOC_VIEN' and exists(select 1 from public.dang_ky_khoa_hoc d
 join public.khoa_hoc k on k.id=d.khoa_hoc_id where d.khoa_hoc_id=p and d.hoc_vien_id=(select auth.uid())
 and d.trang_thai<>'HUY' and k.trang_thai='DA_XUAT_BAN')
$$;
create function private.xem_ca_nhan(h uuid,k bigint) returns boolean language sql stable security definer set search_path='' as $$
 select private.hoat_dong() and (h=(select auth.uid()) or private.quan_ly_khoa_hoc(k))
$$;
create function private.xem_de(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.bai_kiem_tra b where b.id=p and
   (private.quan_ly_khoa_hoc(b.khoa_hoc_id) or
    (private.duoc_hoc(b.khoa_hoc_id) and b.trang_thai='DA_XUAT_BAN' and (b.hoc_vien_id is null or b.hoc_vien_id=(select auth.uid())))))
$$;
create function private.xem_cau_hoi(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select private.quan_ly_khoa_hoc(private.khoa_cau_hoi(p)) or
 exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.luot_lam_bai l on l.bai_kiem_tra_id=x.bai_kiem_tra_id
 where x.cau_hoi_id=p and l.hoc_vien_id=(select auth.uid()) and private.xem_de(l.bai_kiem_tra_id))
$$;
create function private.xem_luot(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.luot_lam_bai l join public.bai_kiem_tra b on b.id=l.bai_kiem_tra_id
 where l.id=p and private.xem_ca_nhan(l.hoc_vien_id,b.khoa_hoc_id))
$$;
create function private.xem_dang_ky(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.dang_ky_khoa_hoc d where d.id=p and private.xem_ca_nhan(d.hoc_vien_id,d.khoa_hoc_id))
$$;
create function private.xem_lo_trinh(p bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lo_trinh_hoc_tap r where r.id=p and private.xem_ca_nhan(r.hoc_vien_id,r.khoa_hoc_id))
$$;
create function private.xem_file(p text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.tai_lieu t where t.duong_dan=p and
 (private.quan_ly_khoa_hoc(t.khoa_hoc_id) or (t.pham_vi='HOC_VIEN' and private.duoc_hoc(t.khoa_hoc_id))))
$$;
create function private.quan_ly_file(p text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.tai_lieu t where t.duong_dan=p and private.quan_ly_khoa_hoc(t.khoa_hoc_id))
$$;

create function private.dong_bo_auth() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.nguoi_dung(id,vai_tro_id,email,ho_ten)
 values(new.id,3,coalesce(new.email,''),coalesce(nullif(btrim(new.raw_user_meta_data->>'ho_ten'),''),'Học viên'))
 on conflict(id) do update set email=excluded.email;
 return new;
end $$;
create trigger khi_tao_tai_khoan after insert or update of email on auth.users
 for each row execute function private.dong_bo_auth();

-- Remove ALL table and column defaults, including inherited PUBLIC ACLs. No TRUNCATE grants.
do $$ declare t record; a record; begin
 for t in select tablename from pg_tables where schemaname='public' loop
   execute format('alter table public.%I enable row level security',t.tablename);
   execute format('revoke all privileges on public.%I from public, anon, authenticated',t.tablename);
   for a in select attname from pg_attribute where attrelid=format('public.%I',t.tablename)::regclass and attnum>0 and not attisdropped loop
     execute format('revoke all privileges(%I) on public.%I from public,anon,authenticated',a.attname,t.tablename);
   end loop;
   execute format('grant select,insert,update,delete on public.%I to service_role',t.tablename);
   -- Even public rows deny authenticated users who are suspended.
   execute format('create policy tai_khoan_hoat_dong on public.%I as restrictive for all to authenticated using (private.hoat_dong()) with check(private.hoat_dong())',t.tablename);
 end loop;
end $$;
grant usage on schema public to anon,authenticated,service_role;
grant usage on schema private to anon,authenticated,service_role;
grant usage on schema extensions to anon,authenticated,service_role;
revoke all on all sequences in schema public from public,anon,authenticated;
grant usage,select on all sequences in schema public to service_role;

grant select on public.vai_tro,public.linh_vuc,public.the,public.khoa_hoc,public.khoa_hoc_the to anon,authenticated;
grant select on public.chuong,public.chu_de,public.bai_hoc,public.tai_lieu,public.doan_tai_lieu,
 public.cau_hoi_doan_tai_lieu,public.lua_chon,public.dap_an,public.bai_kiem_tra,public.bai_kiem_tra_cau_hoi,
 public.dang_ky_khoa_hoc,public.tien_do_bai_hoc,public.luot_lam_bai,public.danh_gia_nang_luc,
 public.nang_luc_hoc_vien,public.chu_de_tien_quyet,public.lo_trinh_hoc_tap,public.buoc_lo_trinh,
 public.hoc_vien_quan_tam,public.lich_su_tim_kiem,public.luot_xem_khoa_hoc,public.goi_y_khoa_hoc,public.nhat_ky_ai to authenticated;
-- Source document IDs, moderation metadata, personal email and answer correctness never reach learners.
grant select(id,chu_de_id,noi_dung,do_kho,nguon_tao,trang_thai_duyet,ngay_tao) on public.cau_hoi to authenticated;
grant select(id,ho_ten,anh_dai_dien,hoc_vi,chuyen_mon,gioi_thieu,trinh_do,muc_tieu_hoc_tap) on public.nguoi_dung to authenticated;
grant update(ho_ten,anh_dai_dien,hoc_vi,chuyen_mon,gioi_thieu,trinh_do,muc_tieu_hoc_tap) on public.nguoi_dung to authenticated;
grant select(id,luot_lam_bai_id,cau_hoi_id,lua_chon_id) on public.tra_loi to authenticated;

-- Explicit content DML, filtered to course owners/admin by policy. AI fields remain backend-only.
grant insert,update,delete on public.linh_vuc,public.the,public.khoa_hoc_the,public.chuong,public.chu_de,
 public.bai_hoc,public.lua_chon,public.dap_an,public.bai_kiem_tra,public.bai_kiem_tra_cau_hoi,public.chu_de_tien_quyet to authenticated;
grant insert(giang_vien_id,linh_vuc_id,tieu_de,mo_ta,cap_do,anh_bia,trang_thai),
 update(linh_vuc_id,tieu_de,mo_ta,cap_do,anh_bia,trang_thai),delete on public.khoa_hoc to authenticated;
grant insert(khoa_hoc_id,chuong_id,nguoi_tai_len_id,ten_file,duong_dan,loai_file,pham_vi,kich_thuoc_byte,mime_type),
 update(ten_file,pham_vi),delete on public.tai_lieu to authenticated;
grant insert(chu_de_id,tai_lieu_id,nguoi_tao_id,noi_dung,do_kho,trang_thai_duyet,nguoi_duyet_id),
 update(noi_dung,do_kho,trang_thai_duyet,nguoi_duyet_id),delete on public.cau_hoi to authenticated;
-- Identity sequences for authored entities only.
do $$ declare t text; s text; begin
 foreach t in array array['linh_vuc','the','khoa_hoc','chuong','chu_de','bai_hoc','tai_lieu','cau_hoi','lua_chon','bai_kiem_tra'] loop
   s:=pg_get_serial_sequence('public.'||t,'id');
   execute format('grant usage on sequence %s to authenticated',s);
 end loop;
end $$;

create policy doc_vai_tro on public.vai_tro for select to anon,authenticated using(true);
create policy doc_linh_vuc on public.linh_vuc for select to anon,authenticated using(true);
create policy sua_linh_vuc on public.linh_vuc for all to authenticated using(private.la_admin()) with check(private.la_admin());
create policy doc_the on public.the for select to anon,authenticated using(true);
create policy sua_the on public.the for all to authenticated using(private.vai_tro_hien_tai() in ('ADMIN','GIANG_VIEN')) with check(private.vai_tro_hien_tai() in ('ADMIN','GIANG_VIEN'));
create policy doc_ho_so on public.nguoi_dung for select to authenticated using(id=(select auth.uid()) or private.la_admin());
create policy sua_ho_so on public.nguoi_dung for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy doc_khoa on public.khoa_hoc for select to anon,authenticated using(trang_thai='DA_XUAT_BAN');
create policy chu_khoa_doc on public.khoa_hoc for select to authenticated using(giang_vien_id=(select auth.uid()) or private.la_admin());
create policy tao_khoa on public.khoa_hoc for insert to authenticated with check(private.la_admin() or (private.vai_tro_hien_tai()='GIANG_VIEN' and giang_vien_id=(select auth.uid())));
create policy sua_khoa on public.khoa_hoc for update to authenticated using(private.quan_ly_khoa_hoc(id)) with check(private.quan_ly_khoa_hoc(id));
create policy xoa_khoa on public.khoa_hoc for delete to authenticated using(private.quan_ly_khoa_hoc(id));
create policy doc_the_khoa on public.khoa_hoc_the for select to anon,authenticated using(exists(select 1 from public.khoa_hoc k where k.id=khoa_hoc_id));

-- Generate consistent ownership policies for course-related entities.
do $$ declare r record; begin
 for r in select * from (values
 ('khoa_hoc_the','khoa_hoc_id','false'),
 ('chuong','khoa_hoc_id','private.duoc_hoc(khoa_hoc_id)'),
 ('chu_de','private.khoa_chuong(chuong_id)','private.duoc_hoc(private.khoa_chuong(chuong_id))'),
 ('bai_hoc','private.khoa_chuong(chuong_id)','private.duoc_hoc(private.khoa_chuong(chuong_id))'),
 ('tai_lieu','khoa_hoc_id','pham_vi=''HOC_VIEN'' and private.duoc_hoc(khoa_hoc_id)'),
 ('cau_hoi','private.khoa_chu_de(chu_de_id)','private.xem_cau_hoi(id)'),
 ('lua_chon','private.khoa_cau_hoi(cau_hoi_id)','private.xem_cau_hoi(cau_hoi_id)'),
 ('dap_an','private.khoa_cau_hoi(cau_hoi_id)','false'),
 ('bai_kiem_tra','khoa_hoc_id','private.xem_de(id)'),
 ('bai_kiem_tra_cau_hoi','private.khoa_de(bai_kiem_tra_id)','private.xem_de(bai_kiem_tra_id)'),
 ('chu_de_tien_quyet','private.khoa_chu_de(chu_de_id)','private.duoc_hoc(private.khoa_chu_de(chu_de_id))')
 ) as v(t,k,read_extra) loop
   execute format('create policy quan_ly on public.%I for all to authenticated using(private.quan_ly_khoa_hoc(%s)) with check(private.quan_ly_khoa_hoc(%s))',r.t,r.k,r.k);
   execute format('create policy doc_noi_dung on public.%I for select to authenticated using(%s)',r.t,r.read_extra);
 end loop;
end $$;
create policy doc_doan on public.doan_tai_lieu for select to authenticated using(private.quan_ly_khoa_hoc(private.khoa_tai_lieu(tai_lieu_id)));
create policy doc_nguon on public.cau_hoi_doan_tai_lieu for select to authenticated using(private.quan_ly_khoa_hoc(private.khoa_cau_hoi(cau_hoi_id)));
create policy doc_dang_ky on public.dang_ky_khoa_hoc for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,khoa_hoc_id));
create policy doc_tien_do on public.tien_do_bai_hoc for select to authenticated using(private.xem_dang_ky(dang_ky_khoa_hoc_id));
create policy doc_luot on public.luot_lam_bai for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,private.khoa_de(bai_kiem_tra_id)));
create policy doc_tra_loi on public.tra_loi for select to authenticated using(private.xem_luot(luot_lam_bai_id));
create policy doc_danh_gia on public.danh_gia_nang_luc for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,private.khoa_chu_de(chu_de_id)));
create policy doc_nang_luc on public.nang_luc_hoc_vien for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,private.khoa_chu_de(chu_de_id)));
create policy doc_lo_trinh on public.lo_trinh_hoc_tap for select to authenticated using(private.xem_ca_nhan(hoc_vien_id,khoa_hoc_id));
create policy doc_buoc on public.buoc_lo_trinh for select to authenticated using(private.xem_lo_trinh(lo_trinh_id));
create policy doc_quan_tam on public.hoc_vien_quan_tam for select to authenticated using(hoc_vien_id=(select auth.uid()) or private.la_admin());
create policy doc_tim_kiem on public.lich_su_tim_kiem for select to authenticated using(nguoi_dung_id=(select auth.uid()) or private.la_admin());
create policy doc_luot_xem on public.luot_xem_khoa_hoc for select to authenticated using(nguoi_dung_id=(select auth.uid()) or private.la_admin());
create policy doc_goi_y on public.goi_y_khoa_hoc for select to authenticated using(private.la_admin() or
 (hoc_vien_id=(select auth.uid()) and exists(select 1 from public.khoa_hoc k where k.id=khoa_hoc_id and k.trang_thai='DA_XUAT_BAN')));
create policy doc_log on public.nhat_ky_ai for select to authenticated using(private.la_admin());

-- Bucket metadata is private. Metadata must be reserved before uploading a file.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('tai-lieu','tai-lieu',false,20971520,array['application/pdf'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy tai_lieu_doc on storage.objects for select to authenticated using(bucket_id='tai-lieu' and private.xem_file(name));
create policy tai_lieu_them on storage.objects for insert to authenticated with check(bucket_id='tai-lieu' and private.quan_ly_file(name));
-- No overwrite or delete by clients: historical evidence must remain stable. Backend handles cleanup.

create function private.yeu_cau_hoc_vien() returns uuid language plpgsql security definer set search_path='' as $$
begin
 if private.vai_tro_hien_tai() is distinct from 'HOC_VIEN' then raise exception 'Cần học viên hoạt động' using errcode='42501'; end if;
 return auth.uid();
end $$;
create function private.dang_ky(p bigint) returns bigint language plpgsql security definer set search_path='' as $$
declare h uuid; i bigint;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 h:=private.yeu_cau_hoc_vien();
 if not exists(select 1 from public.khoa_hoc where id=p and trang_thai='DA_XUAT_BAN') then raise exception 'Khóa không mở'; end if;
 insert into public.dang_ky_khoa_hoc(hoc_vien_id,khoa_hoc_id) values(h,p)
 on conflict(hoc_vien_id,khoa_hoc_id) do update set trang_thai=case when dang_ky_khoa_hoc.tien_do_phan_tram=100 then 'HOAN_THANH' else 'DANG_HOC' end
 returning id into i;
 return i;
end $$;
create function private.huy_dang_ky(p bigint) returns void language plpgsql security definer set search_path='' as $$
declare h uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 update public.dang_ky_khoa_hoc set trang_thai='HUY' where id=p and hoc_vien_id=h;
 if not found then raise exception 'Không có đăng ký'; end if;
end $$;

create function private.bat_dau(p bigint) returns bigint language plpgsql security definer set search_path='' as $$
declare h uuid; b public.bai_kiem_tra; i bigint; n integer; d numeric; han timestamptz;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 select * into b from public.bai_kiem_tra where id=p for update;
 if b.id is null or not private.xem_de(p) or not private.duoc_hoc(b.khoa_hoc_id) then raise exception 'Không được làm đề này'; end if;
 -- Publication invariant is also checked synchronously, before trusting the exam.
 select count(*),coalesce(sum(x.diem),0) into n,d from public.bai_kiem_tra_cau_hoi x where x.bai_kiem_tra_id=p;
 if n=0 or exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.cau_hoi q on q.id=x.cau_hoi_id
 where x.bai_kiem_tra_id=p and (q.trang_thai_duyet<>'DA_DUYET' or not exists(select 1 from public.dap_an a where a.cau_hoi_id=q.id)
 or (select count(*) from public.lua_chon o where o.cau_hoi_id=q.id)<2)) then raise exception 'Đề chưa hợp lệ'; end if;
 select id,han_nop into i,han from public.luot_lam_bai where hoc_vien_id=h and bai_kiem_tra_id=p and trang_thai='DANG_LAM' for update;
 if i is not null then
   -- Expired attempts must be submitted (graded without late answers) before a retake.
   return i;
 end if;
 insert into public.luot_lam_bai(hoc_vien_id,bai_kiem_tra_id,thoi_gian_bat_dau,han_nop,tong_so_cau,diem_toi_da)
 values(h,p,clock_timestamp(),clock_timestamp()+make_interval(mins=>b.thoi_gian_phut),n,d) returning id into i;
 return i;
end $$;
create function private.tra_loi(p bigint,c bigint,lua_chon bigint) returns void language plpgsql security definer set search_path='' as $$
declare h uuid; a public.luot_lam_bai;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 select * into a from public.luot_lam_bai where id=p and hoc_vien_id=h for update;
 if a.id is null or a.trang_thai<>'DANG_LAM' or clock_timestamp()>=a.han_nop or
 not private.duoc_hoc(private.khoa_de(a.bai_kiem_tra_id)) then raise exception 'Lượt không cho trả lời'; end if;
 if not exists(select 1 from public.bai_kiem_tra_cau_hoi where bai_kiem_tra_id=a.bai_kiem_tra_id and cau_hoi_id=c) then
   raise exception 'Câu hỏi không thuộc đề'; end if;
 if lua_chon is not null and not exists(select 1 from public.lua_chon o where o.id=lua_chon and o.cau_hoi_id=c) then
   raise exception 'Lựa chọn không thuộc câu hỏi'; end if;
 insert into public.tra_loi(luot_lam_bai_id,cau_hoi_id,lua_chon_id) values(p,c,lua_chon)
 on conflict(luot_lam_bai_id,cau_hoi_id) do update set lua_chon_id=excluded.lua_chon_id;
end $$;

-- Submission grades stored answers; no LLM. Locking and terminal-state check make retries idempotent.
create function private.nop_bai(p bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare h uuid; a public.luot_lam_bai; d record; r record; prob double precision; prior double precision;
 den double precision; done_count integer; right_count integer; score numeric; n integer; k integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 select * into a from public.luot_lam_bai where id=p and hoc_vien_id=h for update;
 if a.id is null then raise exception 'Không sở hữu lượt' using errcode='42501'; end if;
 if a.trang_thai<>'DANG_LAM' then return jsonb_build_object('id',a.id,'trang_thai',a.trang_thai,'tong_diem',a.tong_diem,'ty_le_dung',a.ty_le_dung); end if;
 if not private.duoc_hoc(private.khoa_de(a.bai_kiem_tra_id)) then raise exception 'Đăng ký không hoạt động'; end if;
 insert into public.tra_loi(luot_lam_bai_id,cau_hoi_id)
 select p,cau_hoi_id from public.bai_kiem_tra_cau_hoi where bai_kiem_tra_id=a.bai_kiem_tra_id
 on conflict(luot_lam_bai_id,cau_hoi_id) do nothing;
 update public.tra_loi t set dung=coalesce(t.lua_chon_id=da.lua_chon_id,false)
 from public.dap_an da where t.luot_lam_bai_id=p and da.cau_hoi_id=t.cau_hoi_id;
 select count(*),count(*) filter(where t.dung),coalesce(sum(case when t.dung then x.diem else 0 end),0)
 into n,k,score from public.tra_loi t join public.bai_kiem_tra_cau_hoi x on x.cau_hoi_id=t.cau_hoi_id and x.bai_kiem_tra_id=a.bai_kiem_tra_id where t.luot_lam_bai_id=p;
 -- Learner-topic mastery uses true BKT posterior + learning transition, not percent correct.
 for d in select distinct cd.* from public.tra_loi t join public.cau_hoi q on q.id=t.cau_hoi_id
   join public.chu_de cd on cd.id=q.chu_de_id where t.luot_lam_bai_id=p order by cd.id loop
   select xac_suat_thanh_thao into prob from public.nang_luc_hoc_vien where hoc_vien_id=h and chu_de_id=d.id for update;
   prob:=coalesce(prob,d.bkt_p_l0); prior:=prob; done_count:=0; right_count:=0;
   for r in select t.dung from public.tra_loi t join public.cau_hoi q on q.id=t.cau_hoi_id
     join public.bai_kiem_tra_cau_hoi x on x.cau_hoi_id=q.id and x.bai_kiem_tra_id=a.bai_kiem_tra_id
     where t.luot_lam_bai_id=p and q.chu_de_id=d.id order by x.thu_tu loop
     if r.dung then
       den:=prob*(1-d.bkt_p_s)+(1-prob)*d.bkt_p_g;
       prob:=prob*(1-d.bkt_p_s)/den; right_count:=right_count+1;
     else
       den:=prob*d.bkt_p_s+(1-prob)*(1-d.bkt_p_g);
       prob:=prob*d.bkt_p_s/den;
     end if;
     prob:=prob+(1-prob)*d.bkt_p_t; done_count:=done_count+1;
   end loop;
   insert into public.nang_luc_hoc_vien(hoc_vien_id,chu_de_id,xac_suat_thanh_thao,tong_so_cau_da_lam,tong_so_cau_dung)
   values(h,d.id,prob,done_count,right_count) on conflict(hoc_vien_id,chu_de_id) do update
   set xac_suat_thanh_thao=excluded.xac_suat_thanh_thao,
     tong_so_cau_da_lam=nang_luc_hoc_vien.tong_so_cau_da_lam+excluded.tong_so_cau_da_lam,
     tong_so_cau_dung=nang_luc_hoc_vien.tong_so_cau_dung+excluded.tong_so_cau_dung,lan_cap_nhat_cuoi=clock_timestamp();
   insert into public.danh_gia_nang_luc(luot_lam_bai_id,hoc_vien_id,chu_de_id,so_cau,so_cau_dung,ty_le_dung,muc_do,
     bkt_phien_ban,bkt_tham_so,xac_suat_truoc,xac_suat_sau)
   values(p,h,d.id,done_count,right_count,round(right_count*100.0/done_count,2),
     case when prob<0.4 then 'YEU' when prob<0.65 then 'TRUNG_BINH' when prob<0.85 then 'KHA' else 'GIOI' end,
     d.bkt_phien_ban,jsonb_build_object('p_l0',d.bkt_p_l0,'p_t',d.bkt_p_t,'p_g',d.bkt_p_g,'p_s',d.bkt_p_s),prior,prob);
 end loop;
 update public.luot_lam_bai set thoi_gian_nop=clock_timestamp(),
   trang_thai=case when clock_timestamp()>=han_nop then 'HET_GIO' else 'DA_NOP' end,
   so_cau_dung=k,tong_diem=score,ty_le_dung=round(k*100.0/n,2) where id=p returning * into a;
 return jsonb_build_object('id',a.id,'trang_thai',a.trang_thai,'tong_diem',a.tong_diem,'ty_le_dung',a.ty_le_dung);
end $$;

create function private.xem_loi_giai(p bigint) returns table(cau_hoi_id bigint,lua_chon_id bigint,giai_thich text)
language plpgsql security definer set search_path='' as $$
declare h uuid; a public.luot_lam_bai;
begin
 h:=private.yeu_cau_hoc_vien();
 select * into a from public.luot_lam_bai where id=p and hoc_vien_id=h;
 if a.id is null or a.trang_thai='DANG_LAM' or not private.duoc_hoc(private.khoa_de(a.bai_kiem_tra_id)) then raise exception 'Chưa được xem'; end if;
 if not exists(select 1 from public.bai_kiem_tra b where b.id=a.bai_kiem_tra_id and b.muc_dich='LUYEN_TAP'
   and (b.cong_bo_dap_an_luc is null or clock_timestamp()>=b.cong_bo_dap_an_luc)) then
   raise exception 'Đề đánh giá không công bố đáp án qua API học viên'; end if;
 return query select da.cau_hoi_id,da.lua_chon_id,da.giai_thich from public.bai_kiem_tra_cau_hoi x
 join public.dap_an da on da.cau_hoi_id=x.cau_hoi_id where x.bai_kiem_tra_id=a.bai_kiem_tra_id;
end $$;

create function private.tinh_tien_do() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.dang_ky_khoa_hoc dk set tien_do_phan_tram=s.p,
   trang_thai=case when dk.trang_thai='HUY' then 'HUY' when s.p=100 then 'HOAN_THANH' else 'DANG_HOC' end
 from (select dk2.id,coalesce(round(100.0*count(p.id) filter(where p.trang_thai='HOAN_THANH')/nullif(count(b.id),0),2),0) as p
 from public.dang_ky_khoa_hoc dk2 left join public.chuong c on c.khoa_hoc_id=dk2.khoa_hoc_id
 left join public.bai_hoc b on b.chuong_id=c.id left join public.tien_do_bai_hoc p on p.bai_hoc_id=b.id and p.dang_ky_khoa_hoc_id=dk2.id
 group by dk2.id) s where dk.id=s.id and (dk.tien_do_phan_tram is distinct from s.p or
 (dk.trang_thai<>'HUY' and dk.trang_thai is distinct from case when s.p=100 then 'HOAN_THANH' else 'DANG_HOC' end));
 return null;
end $$;
create trigger tinh_tien_do after insert or update or delete on public.tien_do_bai_hoc for each statement execute function private.tinh_tien_do();
create trigger tinh_tien_do after insert or update or delete on public.bai_hoc for each statement execute function private.tinh_tien_do();

-- Backend-only completion confirms lesson progress. No arbitrary percent is accepted.
create function private.xac_nhan_bai_hoc(h uuid,b bigint) returns void language plpgsql security definer set search_path='' as $$
declare dk bigint;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 select d.id into dk from public.dang_ky_khoa_hoc d join public.chuong c on c.khoa_hoc_id=d.khoa_hoc_id
 join public.bai_hoc x on x.chuong_id=c.id join public.khoa_hoc k on k.id=c.khoa_hoc_id
 join public.nguoi_dung n on n.id=d.hoc_vien_id
 where x.id=b and d.hoc_vien_id=h and d.trang_thai<>'HUY' and k.trang_thai='DA_XUAT_BAN' and n.trang_thai='HOAT_DONG';
 if dk is null then raise exception 'Không có quyền học'; end if;
 insert into public.tien_do_bai_hoc(dang_ky_khoa_hoc_id,bai_hoc_id,trang_thai,ngay_hoan_thanh)
 values(dk,b,'HOAN_THANH',clock_timestamp()) on conflict(dang_ky_khoa_hoc_id,bai_hoc_id)
 do update set trang_thai='HOAN_THANH',ngay_hoan_thanh=excluded.ngay_hoan_thanh;
end $$;
create function private.hoan_thanh_buoc(p bigint,l bigint default null) returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); perform private.yeu_cau_hoc_vien();
 if not exists(select 1 from public.buoc_lo_trinh s join public.lo_trinh_hoc_tap r on r.id=s.lo_trinh_id
   where s.id=p and r.hoc_vien_id=auth.uid() and private.duoc_hoc(r.khoa_hoc_id)) then raise exception 'Không sở hữu bước'; end if;
 update public.buoc_lo_trinh set trang_thai='HOAN_THANH',luot_hoan_thanh_id=l where id=p;
 -- Deferred integrity trigger validates real lesson completion or passing attempt.
end $$;

-- Public RPCs are SECURITY INVOKER wrappers. Privileged implementations live in private.
create function public.dang_ky_khoa_hoc(p_khoa_hoc_id bigint) returns bigint language sql set search_path='' as $$select private.dang_ky(p_khoa_hoc_id)$$;
create function public.huy_dang_ky(p_dang_ky_id bigint) returns void language sql set search_path='' as $$select private.huy_dang_ky(p_dang_ky_id)$$;
create function public.bat_dau_bai(p_bai_kiem_tra_id bigint) returns bigint language sql set search_path='' as $$select private.bat_dau(p_bai_kiem_tra_id)$$;
create function public.gui_tra_loi(p_luot_id bigint,p_cau_hoi_id bigint,p_lua_chon_id bigint) returns void language sql set search_path='' as $$select private.tra_loi(p_luot_id,p_cau_hoi_id,p_lua_chon_id)$$;
create function public.nop_bai(p_luot_id bigint) returns jsonb language sql set search_path='' as $$select private.nop_bai(p_luot_id)$$;
create function public.xem_loi_giai(p_luot_id bigint) returns table(cau_hoi_id bigint,lua_chon_id bigint,giai_thich text) language sql set search_path='' as $$select * from private.xem_loi_giai(p_luot_id)$$;
create function public.hoan_thanh_buoc(p_buoc_id bigint,p_luot_id bigint default null) returns void language sql set search_path='' as $$select private.hoan_thanh_buoc(p_buoc_id,p_luot_id)$$;
create function public.xac_nhan_bai_hoc(p_hoc_vien_id uuid,p_bai_hoc_id bigint) returns void language sql set search_path='' as $$select private.xac_nhan_bai_hoc(p_hoc_vien_id,p_bai_hoc_id)$$;

create function private.danh_sach_hoc_vien(p bigint)
returns table(hoc_vien_id uuid,ho_ten text,trang_thai text,tien_do_phan_tram numeric)
language plpgsql security definer set search_path='' as $$
begin
 if not private.quan_ly_khoa_hoc(p) then raise exception 'Không quản lý khóa' using errcode='42501'; end if;
 return query select d.hoc_vien_id,n.ho_ten,d.trang_thai,d.tien_do_phan_tram
 from public.dang_ky_khoa_hoc d join public.nguoi_dung n on n.id=d.hoc_vien_id where d.khoa_hoc_id=p;
end $$;
create function public.danh_sach_hoc_vien(p_khoa_hoc_id bigint)
returns table(hoc_vien_id uuid,ho_ten text,trang_thai text,tien_do_phan_tram numeric)
language sql set search_path='' as $$select * from private.danh_sach_hoc_vien(p_khoa_hoc_id)$$;

create function private.phan_hoi_goi_y(p bigint,phan_hoi_moi text) returns void
language plpgsql security definer set search_path='' as $$
declare h uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(73521,1); h:=private.yeu_cau_hoc_vien();
 update public.goi_y_khoa_hoc set da_xem=true,phan_hoi=phan_hoi_moi where id=p and hoc_vien_id=h;
 if not found then raise exception 'Không sở hữu gợi ý'; end if;
end $$;
create function public.phan_hoi_goi_y(p_goi_y_id bigint,p_phan_hoi text) returns void
language sql set search_path='' as $$select private.phan_hoi_goi_y(p_goi_y_id,p_phan_hoi)$$;

create function public.tim_khoa_hoc(p_embedding extensions.vector,p_gioi_han integer default 10)
returns table(id bigint,tieu_de text,do_tuong_dong double precision) language sql stable set search_path='' as $$
 select k.id,k.tieu_de,1-(k.embedding operator(extensions.<=>) p_embedding) from public.khoa_hoc k
 where k.trang_thai='DA_XUAT_BAN' and k.embedding is not null and extensions.vector_dims(p_embedding)=384
   and extensions.vector_norm(p_embedding)>0
 order by k.embedding operator(extensions.<=>) p_embedding limit greatest(1,least(p_gioi_han,50))
$$;
-- Invoker respects document/chunk RLS, limiting RAG to the instructor's own courses.
create function public.tim_doan_tai_lieu(p_khoa_hoc_id bigint,p_embedding extensions.vector,p_gioi_han integer default 5)
returns table(id bigint,noi_dung text,tai_lieu_id bigint,do_tuong_dong double precision) language sql stable set search_path='' as $$
 select x.id,x.noi_dung,x.tai_lieu_id,1-(x.embedding operator(extensions.<=>) p_embedding)
 from public.doan_tai_lieu x join public.tai_lieu t on t.id=x.tai_lieu_id
 where t.khoa_hoc_id=p_khoa_hoc_id and t.trang_thai_xu_ly='HOAN_TAT' and x.embedding is not null
 and extensions.vector_dims(p_embedding)=384 and extensions.vector_norm(p_embedding)>0
 order by x.embedding operator(extensions.<=>) p_embedding limit greatest(1,least(p_gioi_han,20))
$$;

-- Practice explanations must never reveal questions shared with an assessment.
create function private.kiem_tra_loai_cau() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.bai_kiem_tra b on b.id=x.bai_kiem_tra_id
 group by x.cau_hoi_id having count(distinct b.muc_dich)>1) then raise exception 'Không dùng chung câu luyện và câu đánh giá'; end if;
 return null;
end $$;
create constraint trigger tach_cau after insert or update or delete on public.bai_kiem_tra_cau_hoi deferrable initially deferred for each row execute function private.kiem_tra_loai_cau();
create constraint trigger tach_cau after insert or update or delete on public.bai_kiem_tra deferrable initially deferred for each row execute function private.kiem_tra_loai_cau();

-- Default function EXECUTE is explicitly cleared at the end as well.
revoke all on all functions in schema private from public,anon,authenticated,service_role;
-- Preserve Supabase's managed event-trigger function and its original ACL.
do $$ declare f record; begin
 for f in select oid::regprocedure as sig from pg_proc where pronamespace='public'::regnamespace
  and not(proname='rls_auto_enable' and pronargs=0 and prorettype='event_trigger'::regtype) loop
   execute format('revoke all on function %s from public,anon,authenticated,service_role',f.sig);
 end loop;
end $$;
grant execute on function private.vai_tro_hien_tai(),private.hoat_dong(),private.la_admin(),
 private.quan_ly_khoa_hoc(bigint),private.khoa_chuong(bigint),private.khoa_chu_de(bigint),private.khoa_cau_hoi(bigint),
 private.khoa_de(bigint),private.khoa_tai_lieu(bigint),private.duoc_hoc(bigint),private.xem_ca_nhan(uuid,bigint),
 private.xem_de(bigint),private.xem_cau_hoi(bigint),private.xem_luot(bigint),private.xem_dang_ky(bigint),
 private.xem_lo_trinh(bigint),private.xem_file(text),private.quan_ly_file(text) to authenticated;
grant execute on function private.quan_ly_khoa_hoc(bigint),private.vai_tro_hien_tai(),private.la_admin() to anon;
grant execute on function private.dang_ky(bigint),private.huy_dang_ky(bigint),private.bat_dau(bigint),
 private.tra_loi(bigint,bigint,bigint),private.nop_bai(bigint),private.xem_loi_giai(bigint),private.hoan_thanh_buoc(bigint,bigint) to authenticated;
grant execute on function public.dang_ky_khoa_hoc(bigint),public.huy_dang_ky(bigint),public.bat_dau_bai(bigint),
 public.gui_tra_loi(bigint,bigint,bigint),public.nop_bai(bigint),public.xem_loi_giai(bigint),public.hoan_thanh_buoc(bigint,bigint),
 public.tim_doan_tai_lieu(bigint,extensions.vector,integer) to authenticated;
grant execute on function public.tim_khoa_hoc(extensions.vector,integer) to anon,authenticated;
grant execute on function public.xac_nhan_bai_hoc(uuid,bigint),private.xac_nhan_bai_hoc(uuid,bigint) to service_role;
grant execute on function public.tim_doan_tai_lieu(bigint,extensions.vector,integer),public.tim_khoa_hoc(extensions.vector,integer) to service_role;
grant execute on function public.danh_sach_hoc_vien(bigint),private.danh_sach_hoc_vien(bigint),
 public.phan_hoi_goi_y(bigint,text),private.phan_hoi_goi_y(bigint,text) to authenticated;

-- Backfill after ALL DDL, because deferred integrity events prevent ALTER TABLE in the same transaction.
insert into public.nguoi_dung(id,vai_tro_id,email,ho_ten)
 select id,3,coalesce(email,''),coalesce(nullif(btrim(raw_user_meta_data->>'ho_ten'),''),'Học viên') from auth.users
 on conflict(id) do nothing;

commit;
