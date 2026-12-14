-- =====================================================================
-- CƠ SỞ DỮ LIỆU: WEBSITE HỌC TẬP THÔNG MINH ỨNG DỤNG AI
-- Nền tảng: Supabase (PostgreSQL + Auth + Row Level Security + Storage)
--
-- CÁCH CHẠY: dán toàn bộ file vào Supabase Dashboard -> SQL Editor -> Run.
--
-- Quy ước:
--  * Tên bảng/cột: tiếng Việt không dấu, snake_case.
--  * Mỗi bảng là một ĐỐI TƯỢNG của bài toán (không đặt tên theo chức năng).
--  * Mật khẩu/đăng nhập do Supabase Auth (auth.users) quản lý, KHÔNG tự lưu.
--  * Khóa chính: nguoi_dung dùng uuid (trùng auth.users.id); các bảng khác
--    dùng bigint identity.
--  * Giá trị liệt kê dùng text + CHECK (dễ sửa hơn ENUM của PostgreSQL).
--  * Bảng AI ghi kết quả (danh_gia_nang_luc, lo_trinh_hoc_tap, goi_y_khoa_hoc,
--    nhat_ky_ai...) chỉ được ghi bởi BACKEND/Edge Function dùng service_role
--    (service_role bỏ qua RLS). Người dùng đăng nhập chỉ được đọc.
-- =====================================================================


-- =====================================================================
-- PHẦN 1: BẢNG
-- =====================================================================

-- ---------- NHÓM 1: VAI TRÒ VÀ NGƯỜI DÙNG ----------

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
  id                uuid primary key references auth.users (id) on delete cascade,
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
  khoa_hoc_id  bigint not null references public.khoa_hoc (id) on delete cascade,
  the_id       bigint not null references public.the (id) on delete cascade,
  primary key (khoa_hoc_id, the_id)
);

create table public.chuong (
  id           bigint generated always as identity primary key,
  khoa_hoc_id  bigint not null references public.khoa_hoc (id) on delete cascade,
  tieu_de      text not null,
  thu_tu       integer not null,
  -- deferrable: cho phép đổi thứ tự nhiều chương trong cùng một lệnh/transaction
  unique (khoa_hoc_id, thu_tu) deferrable initially deferred
);

create table public.chu_de (
  id         bigint generated always as identity primary key,
  chuong_id  bigint not null references public.chuong (id) on delete cascade,
  ten        text not null,                          -- vd: Class, Object, Inheritance
  mo_ta      text,
  unique (chuong_id, ten)
);

create table public.bai_hoc (
  id             bigint generated always as identity primary key,
  chuong_id      bigint not null references public.chuong (id) on delete cascade,
  chu_de_id      bigint references public.chu_de (id) on delete set null,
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
  khoa_hoc_id          bigint not null references public.khoa_hoc (id) on delete cascade,
  chuong_id            bigint references public.chuong (id) on delete set null,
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
  tai_lieu_id       bigint references public.tai_lieu (id) on delete set null,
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
  cau_hoi_id  bigint not null references public.cau_hoi (id) on delete cascade,
  noi_dung    text not null,
  thu_tu      integer not null,
  unique (cau_hoi_id, thu_tu),
  unique (id, cau_hoi_id)                            -- để bảng khác tham chiếu cặp (lựa chọn, câu hỏi)
);

create table public.dap_an (
  cau_hoi_id   bigint primary key references public.cau_hoi (id) on delete cascade,
  lua_chon_id  bigint not null,
  giai_thich   text,
  -- đảm bảo lựa chọn đúng phải thuộc chính câu hỏi này
  foreign key (lua_chon_id, cau_hoi_id) references public.lua_chon (id, cau_hoi_id)
);

create table public.bai_kiem_tra (
  id              bigint generated always as identity primary key,
  khoa_hoc_id     bigint not null references public.khoa_hoc (id) on delete cascade,
  chuong_id       bigint references public.chuong (id) on delete cascade,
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
  bai_kiem_tra_id  bigint not null references public.bai_kiem_tra (id) on delete cascade,
  cau_hoi_id       bigint not null references public.cau_hoi (id),
  thu_tu           integer not null,
  diem             numeric(5,2) not null default 1,
  primary key (bai_kiem_tra_id, cau_hoi_id)
);

-- ---------- NHÓM 5: QUÁ TRÌNH HỌC ----------

create table public.dang_ky_khoa_hoc (
  id                 bigint generated always as identity primary key,
  hoc_vien_id        uuid not null references public.nguoi_dung (id) on delete cascade,
  khoa_hoc_id        bigint not null references public.khoa_hoc (id) on delete cascade,
  ngay_dang_ky       timestamptz not null default now(),
  trang_thai         text not null default 'DANG_HOC'
                     check (trang_thai in ('DANG_HOC', 'HOAN_THANH', 'HUY')),
  tien_do_phan_tram  numeric(5,2) not null default 0
                     check (tien_do_phan_tram between 0 and 100),
  unique (hoc_vien_id, khoa_hoc_id)
);

create table public.tien_do_bai_hoc (
  id                    bigint generated always as identity primary key,
  dang_ky_khoa_hoc_id   bigint not null references public.dang_ky_khoa_hoc (id) on delete cascade,
  bai_hoc_id            bigint not null references public.bai_hoc (id) on delete cascade,
  trang_thai            text not null default 'CHUA_HOC'
                        check (trang_thai in ('CHUA_HOC', 'DANG_HOC', 'HOAN_THANH')),
  ngay_hoan_thanh       timestamptz,
  unique (dang_ky_khoa_hoc_id, bai_hoc_id)
);

-- ---------- NHÓM 6: KẾT QUẢ LÀM BÀI VÀ ĐÁNH GIÁ NĂNG LỰC ----------

create table public.luot_lam_bai (
  id                 bigint generated always as identity primary key,
  hoc_vien_id        uuid not null references public.nguoi_dung (id) on delete cascade,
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
  luot_lam_bai_id  bigint not null references public.luot_lam_bai (id) on delete cascade,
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
  luot_lam_bai_id  bigint not null references public.luot_lam_bai (id) on delete cascade,
  hoc_vien_id      uuid not null references public.nguoi_dung (id) on delete cascade,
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
  hoc_vien_id      uuid not null references public.nguoi_dung (id) on delete cascade,
  khoa_hoc_id      bigint not null references public.khoa_hoc (id) on delete cascade,
  luot_lam_bai_id  bigint references public.luot_lam_bai (id) on delete set null,
  loai             text not null default 'CHINH' check (loai in ('CHINH', 'ON_TAP')),
  tieu_de          text not null,
  tom_tat          text,
  trang_thai       text not null default 'DANG_THUC_HIEN'
                   check (trang_thai in ('DANG_THUC_HIEN', 'HOAN_THANH', 'BO_QUA')),
  ngay_tao         timestamptz not null default now()
);

create table public.buoc_lo_trinh (
  id                bigint generated always as identity primary key,
  lo_trinh_id       bigint not null references public.lo_trinh_hoc_tap (id) on delete cascade,
  thu_tu            integer not null,
  loai_buoc         text not null
                    check (loai_buoc in ('XEM_BAI_HOC', 'LAM_CAU_HOI_LUYEN_TAP', 'LAM_BAI_KIEM_TRA')),
  chu_de_id         bigint references public.chu_de (id) on delete set null,
  bai_hoc_id        bigint references public.bai_hoc (id) on delete set null,
  bai_kiem_tra_id   bigint references public.bai_kiem_tra (id) on delete set null,
  so_cau_luyen_tap  integer,
  ly_do             text,
  trang_thai        text not null default 'CHUA_LAM' check (trang_thai in ('CHUA_LAM', 'HOAN_THANH')),
  unique (lo_trinh_id, thu_tu),
  -- mỗi loại bước phải có đủ dữ liệu tương ứng
  -- (on delete set null có thể làm rỗng bai_hoc_id/bai_kiem_tra_id; khi đó cần sửa/xóa bước)
  check (
       (loai_buoc = 'XEM_BAI_HOC'           and bai_hoc_id is not null)
    or (loai_buoc = 'LAM_BAI_KIEM_TRA'      and bai_kiem_tra_id is not null)
    or (loai_buoc = 'LAM_CAU_HOI_LUYEN_TAP' and chu_de_id is not null and so_cau_luyen_tap is not null)
  )
);

-- ---------- NHÓM 8: SỞ THÍCH, HÀNH VI VÀ GỢI Ý ----------

create table public.hoc_vien_quan_tam (
  hoc_vien_id  uuid not null references public.nguoi_dung (id) on delete cascade,
  linh_vuc_id  bigint not null references public.linh_vuc (id) on delete cascade,
  primary key (hoc_vien_id, linh_vuc_id)
);

create table public.lich_su_tim_kiem (
  id             bigint generated always as identity primary key,
  nguoi_dung_id  uuid not null references public.nguoi_dung (id) on delete cascade,
  tu_khoa        text not null,
  thoi_gian      timestamptz not null default now()
);

create table public.luot_xem_khoa_hoc (
  id             bigint generated always as identity primary key,
  nguoi_dung_id  uuid not null references public.nguoi_dung (id) on delete cascade,
  khoa_hoc_id    bigint not null references public.khoa_hoc (id) on delete cascade,
  thoi_gian      timestamptz not null default now()
);

create table public.goi_y_khoa_hoc (
  id            bigint generated always as identity primary key,
  hoc_vien_id   uuid not null references public.nguoi_dung (id) on delete cascade,
  khoa_hoc_id   bigint not null references public.khoa_hoc (id) on delete cascade,
  diem_phu_hop  numeric(5,4) not null check (diem_phu_hop between 0 and 1),
  ly_do         text,
  da_xem        boolean not null default false,
  da_dang_ky    boolean not null default false,
  ngay_tao      timestamptz not null default now()
);

-- ---------- NHÓM 9 (TÙY CHỌN): NHẬT KÝ GỌI AI ----------

create table public.nhat_ky_ai (
  id             bigint generated always as identity primary key,
  nguoi_dung_id  uuid references public.nguoi_dung (id) on delete set null,
  muc_dich       text not null
                 check (muc_dich in ('SINH_CAU_HOI', 'NHAN_XET_NANG_LUC', 'LO_TRINH', 'GOI_Y_KHOA_HOC')),
  mo_hinh        text,
  dau_vao        text,
  ket_qua        text,
  so_token       integer,
  thanh_cong     boolean not null default true,
  thoi_gian      timestamptz not null default now()
);


-- =====================================================================
-- PHẦN 2: INDEX
-- PostgreSQL KHÔNG tự tạo index cho khóa ngoại; các index dưới đây giúp
-- truy vấn và RLS chạy nhanh hơn.
-- =====================================================================

create index on public.nguoi_dung (vai_tro_id);
create index on public.khoa_hoc (giang_vien_id);
create index on public.khoa_hoc (linh_vuc_id);
create index on public.khoa_hoc (trang_thai);
create index on public.khoa_hoc_the (the_id);
create index on public.chu_de (chuong_id);
create index on public.bai_hoc (chuong_id);
create index on public.bai_hoc (chu_de_id);
create index on public.tai_lieu (khoa_hoc_id);
create index on public.cau_hoi (chu_de_id, trang_thai_duyet);
create index on public.cau_hoi (tai_lieu_id);
create index on public.lua_chon (cau_hoi_id);
create index on public.bai_kiem_tra (khoa_hoc_id);
create index on public.bai_kiem_tra (chuong_id);
create index on public.bai_kiem_tra_cau_hoi (cau_hoi_id);
create index on public.dang_ky_khoa_hoc (khoa_hoc_id);
create index on public.tien_do_bai_hoc (bai_hoc_id);
create index on public.luot_lam_bai (hoc_vien_id);
create index on public.luot_lam_bai (bai_kiem_tra_id);
create index on public.tra_loi (cau_hoi_id);
create index on public.danh_gia_nang_luc (hoc_vien_id, chu_de_id);
create index on public.danh_gia_nang_luc (chu_de_id);
create index on public.lo_trinh_hoc_tap (hoc_vien_id);
create index on public.lo_trinh_hoc_tap (khoa_hoc_id);
create index on public.buoc_lo_trinh (chu_de_id);
create index on public.hoc_vien_quan_tam (linh_vuc_id);
create index on public.lich_su_tim_kiem (nguoi_dung_id, thoi_gian);
create index on public.luot_xem_khoa_hoc (nguoi_dung_id, thoi_gian);
create index on public.luot_xem_khoa_hoc (khoa_hoc_id);
create index on public.goi_y_khoa_hoc (hoc_vien_id, diem_phu_hop desc);
create index on public.goi_y_khoa_hoc (khoa_hoc_id);


-- =====================================================================
-- PHẦN 3: HÀM TRỢ GIÚP CHO RLS (schema "private" - không lộ ra API)
-- Các hàm là SECURITY DEFINER để đọc bảng mà không bị RLS chặn/đệ quy.
-- Schema private không nằm trong danh sách schema Supabase mở ra API.
-- =====================================================================

create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.ma_vai_tro_cua_toi()
returns text language sql stable security definer set search_path = ''
as $$
  select vt.ma_vai_tro
  from public.nguoi_dung nd
  join public.vai_tro vt on vt.id = nd.vai_tro_id
  where nd.id = (select auth.uid())
$$;

create or replace function private.la_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(private.ma_vai_tro_cua_toi() = 'ADMIN', false) $$;

create or replace function private.la_giang_vien()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(private.ma_vai_tro_cua_toi() = 'GIANG_VIEN', false) $$;

create or replace function private.khoa_hoc_cua_chuong(p bigint)
returns bigint language sql stable security definer set search_path = ''
as $$ select khoa_hoc_id from public.chuong where id = p $$;

create or replace function private.khoa_hoc_cua_chu_de(p bigint)
returns bigint language sql stable security definer set search_path = ''
as $$
  select c.khoa_hoc_id
  from public.chu_de d join public.chuong c on c.id = d.chuong_id
  where d.id = p
$$;

create or replace function private.khoa_hoc_cua_cau_hoi(p bigint)
returns bigint language sql stable security definer set search_path = ''
as $$
  select c.khoa_hoc_id
  from public.cau_hoi q
  join public.chu_de d on d.id = q.chu_de_id
  join public.chuong c on c.id = d.chuong_id
  where q.id = p
$$;

create or replace function private.khoa_hoc_cua_bai_kiem_tra(p bigint)
returns bigint language sql stable security definer set search_path = ''
as $$ select khoa_hoc_id from public.bai_kiem_tra where id = p $$;

-- Admin, hoặc giảng viên sở hữu khóa học
create or replace function private.quan_ly_khoa_hoc(p bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.la_admin()
      or exists (select 1 from public.khoa_hoc
                 where id = p and giang_vien_id = (select auth.uid()))
$$;

-- Người đang đăng nhập đã đăng ký (và chưa hủy) khóa học này
create or replace function private.da_dang_ky(p bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.dang_ky_khoa_hoc
                 where khoa_hoc_id = p
                   and hoc_vien_id = (select auth.uid())
                   and trang_thai <> 'HUY')
$$;

create or replace function private.la_dang_ky_cua_toi(p bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.dang_ky_khoa_hoc
                 where id = p and hoc_vien_id = (select auth.uid()))
$$;

create or replace function private.luot_dang_lam_cua_toi(p bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.luot_lam_bai
                 where id = p
                   and hoc_vien_id = (select auth.uid())
                   and trang_thai = 'DANG_LAM')
$$;

create or replace function private.lo_trinh_cua_toi(p bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.lo_trinh_hoc_tap
                 where id = p and hoc_vien_id = (select auth.uid()))
$$;

-- Giảng viên đang đăng nhập có dạy học viên p không
create or replace function private.giang_vien_day_hoc_vien(p uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.dang_ky_khoa_hoc dk
    join public.khoa_hoc kh on kh.id = dk.khoa_hoc_id
    where dk.hoc_vien_id = p and kh.giang_vien_id = (select auth.uid())
  )
$$;

-- Học viên đã NỘP một lượt làm bài có chứa câu hỏi này (được xem đáp án sau khi nộp)
create or replace function private.hoc_vien_da_nop_cau_hoi(p bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.tra_loi t
    join public.luot_lam_bai l on l.id = t.luot_lam_bai_id
    where t.cau_hoi_id = p
      and l.hoc_vien_id = (select auth.uid())
      and l.trang_thai <> 'DANG_LAM'
  )
$$;


-- =====================================================================
-- PHẦN 4: TỰ TẠO HỒ SƠ KHI CÓ TÀI KHOẢN MỚI
-- Khi đăng ký qua Supabase Auth, trigger tạo dòng nguoi_dung với vai trò
-- HOC_VIEN. Vai trò KHÔNG lấy từ dữ liệu client gửi lên (client có thể giả mạo).
-- Muốn có giảng viên/admin: đổi vai_tro_id trong SQL Editor hoặc bằng backend
-- dùng service_role.
-- =====================================================================

create or replace function public.xu_ly_tai_khoan_moi()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.nguoi_dung (id, vai_tro_id, email, ho_ten)
  values (
    new.id,
    (select id from public.vai_tro where ma_vai_tro = 'HOC_VIEN'),
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'ho_ten', ''), split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger khi_tao_tai_khoan
  after insert on auth.users
  for each row execute function public.xu_ly_tai_khoan_moi();

-- Ví dụ nâng một tài khoản lên ADMIN hoặc GIANG_VIEN (chạy trong SQL Editor):
--   update public.nguoi_dung set vai_tro_id = 1 where email = 'admin@example.com';  -- ADMIN
--   update public.nguoi_dung set vai_tro_id = 2 where email = 'gv@example.com';     -- GIANG_VIEN


-- =====================================================================
-- PHẦN 5: QUYỀN CỘT (GRANT) - chặn client ghi vào cột nhạy cảm
-- RLS chỉ lọc theo DÒNG; muốn chặn theo CỘT phải dùng GRANT ở mức cột.
--
-- LƯU Ý khi viết code client (supabase-js):
--  * bảng nguoi_dung: client chỉ UPDATE được các cột hồ sơ, không đổi được vai_tro_id.
--  * bảng tra_loi: client không đọc được cột "dung" -> KHÔNG dùng select('*'),
--    hãy liệt kê cột: .select('id, luot_lam_bai_id, cau_hoi_id, lua_chon_id')
-- =====================================================================

-- anon (chưa đăng nhập): chỉ đọc dữ liệu công khai
revoke all on all tables in schema public from anon;
grant select on public.khoa_hoc, public.linh_vuc, public.the, public.khoa_hoc_the to anon;

-- nguoi_dung: chỉ sửa cột hồ sơ; không tự thêm/xóa dòng
revoke insert, update, delete on public.nguoi_dung from authenticated;
grant update (ho_ten, anh_dai_dien, hoc_vi, chuyen_mon, gioi_thieu, trinh_do, muc_tieu_hoc_tap)
  on public.nguoi_dung to authenticated;

-- dang_ky_khoa_hoc: học viên chỉ chọn khóa học; được cập nhật trạng thái/tiến độ
revoke insert, update on public.dang_ky_khoa_hoc from authenticated;
grant insert (hoc_vien_id, khoa_hoc_id) on public.dang_ky_khoa_hoc to authenticated;
grant update (trang_thai, tien_do_phan_tram) on public.dang_ky_khoa_hoc to authenticated;

-- luot_lam_bai: học viên chỉ bắt đầu lượt làm; điểm/nộp bài do backend ghi
revoke insert, update, delete on public.luot_lam_bai from authenticated;
grant insert (hoc_vien_id, bai_kiem_tra_id) on public.luot_lam_bai to authenticated;

-- tra_loi: học viên chỉ chọn đáp án; cột "dung" do backend chấm
revoke all on public.tra_loi from authenticated;
grant select (id, luot_lam_bai_id, cau_hoi_id, lua_chon_id) on public.tra_loi to authenticated;
grant insert (luot_lam_bai_id, cau_hoi_id, lua_chon_id) on public.tra_loi to authenticated;
grant update (lua_chon_id) on public.tra_loi to authenticated;
grant delete on public.tra_loi to authenticated;

-- lộ trình/bước lộ trình/gợi ý: do backend tạo; học viên chỉ cập nhật trạng thái
revoke insert, update, delete on public.lo_trinh_hoc_tap from authenticated;
grant update (trang_thai) on public.lo_trinh_hoc_tap to authenticated;
revoke insert, update, delete on public.buoc_lo_trinh from authenticated;
grant update (trang_thai) on public.buoc_lo_trinh to authenticated;
revoke insert, update, delete on public.goi_y_khoa_hoc from authenticated;
grant update (da_xem, da_dang_ky) on public.goi_y_khoa_hoc to authenticated;

-- đánh giá năng lực và nhật ký AI: client chỉ được đọc
revoke insert, update, delete on public.danh_gia_nang_luc from authenticated;
revoke insert, update, delete on public.nhat_ky_ai from authenticated;


-- =====================================================================
-- PHẦN 6: ROW LEVEL SECURITY (BẮT BUỘC với bảng trong schema public)
-- Bật RLS mà không có policy = không ai (ngoài service_role) truy cập được.
-- Dùng (select auth.uid()) thay vì auth.uid() để PostgreSQL cache kết quả.
-- =====================================================================

alter table public.vai_tro              enable row level security;
alter table public.nguoi_dung           enable row level security;
alter table public.linh_vuc             enable row level security;
alter table public.the                  enable row level security;
alter table public.khoa_hoc             enable row level security;
alter table public.khoa_hoc_the         enable row level security;
alter table public.chuong               enable row level security;
alter table public.chu_de               enable row level security;
alter table public.bai_hoc              enable row level security;
alter table public.tai_lieu             enable row level security;
alter table public.cau_hoi              enable row level security;
alter table public.lua_chon             enable row level security;
alter table public.dap_an               enable row level security;
alter table public.bai_kiem_tra         enable row level security;
alter table public.bai_kiem_tra_cau_hoi enable row level security;
alter table public.dang_ky_khoa_hoc     enable row level security;
alter table public.tien_do_bai_hoc      enable row level security;
alter table public.luot_lam_bai         enable row level security;
alter table public.tra_loi              enable row level security;
alter table public.danh_gia_nang_luc    enable row level security;
alter table public.lo_trinh_hoc_tap     enable row level security;
alter table public.buoc_lo_trinh        enable row level security;
alter table public.hoc_vien_quan_tam    enable row level security;
alter table public.lich_su_tim_kiem     enable row level security;
alter table public.luot_xem_khoa_hoc    enable row level security;
alter table public.goi_y_khoa_hoc       enable row level security;
alter table public.nhat_ky_ai           enable row level security;

-- ---------- vai_tro ----------
create policy "Dang nhap xem duoc vai tro"
  on public.vai_tro for select to authenticated using (true);

-- ---------- nguoi_dung ----------
create policy "Xem ho so cua minh"
  on public.nguoi_dung for select to authenticated
  using (id = (select auth.uid()));

create policy "Xem ho so giang vien"
  on public.nguoi_dung for select to authenticated
  using (vai_tro_id = (select id from public.vai_tro where ma_vai_tro = 'GIANG_VIEN'));

create policy "Admin xem tat ca nguoi dung"
  on public.nguoi_dung for select to authenticated
  using (private.la_admin());

create policy "Giang vien xem hoc vien cua minh"
  on public.nguoi_dung for select to authenticated
  using (private.giang_vien_day_hoc_vien(id));

create policy "Sua ho so cua minh"
  on public.nguoi_dung for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------- linh_vuc, the ----------
create policy "Ai cung xem duoc linh vuc"
  on public.linh_vuc for select to anon, authenticated using (true);
create policy "Admin quan ly linh vuc"
  on public.linh_vuc for all to authenticated
  using (private.la_admin()) with check (private.la_admin());

create policy "Ai cung xem duoc the"
  on public.the for select to anon, authenticated using (true);
create policy "Giang vien va admin quan ly the"
  on public.the for all to authenticated
  using (private.la_giang_vien() or private.la_admin())
  with check (private.la_giang_vien() or private.la_admin());

-- ---------- khoa_hoc ----------
create policy "Ai cung xem khoa hoc da xuat ban"
  on public.khoa_hoc for select to anon, authenticated
  using (trang_thai = 'DA_XUAT_BAN');

-- LƯU Ý: so sánh trực tiếp cột giang_vien_id, KHÔNG gọi hàm tra cứu lại bảng khoa_hoc.
-- Hàm STABLE không thấy dòng vừa INSERT trong cùng câu lệnh, nên INSERT ... RETURNING
-- (supabase-js: .insert().select()) sẽ bị chặn nếu policy đọc dùng hàm như vậy.
create policy "Chu khoa hoc xem moi trang thai"
  on public.khoa_hoc for select to authenticated
  using (giang_vien_id = (select auth.uid()) or private.la_admin());

create policy "Giang vien tao khoa hoc"
  on public.khoa_hoc for insert to authenticated
  with check ((private.la_giang_vien() and giang_vien_id = (select auth.uid()))
              or private.la_admin());

create policy "Chu khoa hoc sua khoa hoc"
  on public.khoa_hoc for update to authenticated
  using (private.quan_ly_khoa_hoc(id))
  with check (private.la_admin() or giang_vien_id = (select auth.uid()));

create policy "Chu khoa hoc xoa khoa hoc"
  on public.khoa_hoc for delete to authenticated
  using (private.quan_ly_khoa_hoc(id));

-- ---------- khoa_hoc_the ----------
create policy "Ai cung xem the cua khoa hoc"
  on public.khoa_hoc_the for select to anon, authenticated using (true);
create policy "Chu khoa hoc quan ly the cua khoa hoc"
  on public.khoa_hoc_the for all to authenticated
  using (private.quan_ly_khoa_hoc(khoa_hoc_id))
  with check (private.quan_ly_khoa_hoc(khoa_hoc_id));

-- ---------- chuong ----------
create policy "Xem chuong"
  on public.chuong for select to authenticated
  using (private.quan_ly_khoa_hoc(khoa_hoc_id) or private.da_dang_ky(khoa_hoc_id));
create policy "Chu khoa hoc quan ly chuong"
  on public.chuong for all to authenticated
  using (private.quan_ly_khoa_hoc(khoa_hoc_id))
  with check (private.quan_ly_khoa_hoc(khoa_hoc_id));

-- ---------- chu_de ----------
create policy "Xem chu de"
  on public.chu_de for select to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chuong(chuong_id))
         or private.da_dang_ky(private.khoa_hoc_cua_chuong(chuong_id)));
create policy "Chu khoa hoc quan ly chu de"
  on public.chu_de for all to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chuong(chuong_id)))
  with check (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chuong(chuong_id)));

-- ---------- bai_hoc ----------
create policy "Xem bai hoc"
  on public.bai_hoc for select to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chuong(chuong_id))
         or private.da_dang_ky(private.khoa_hoc_cua_chuong(chuong_id)));
create policy "Chu khoa hoc quan ly bai hoc"
  on public.bai_hoc for all to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chuong(chuong_id)))
  with check (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chuong(chuong_id)));

-- ---------- tai_lieu (chỉ giảng viên chủ khóa học/admin) ----------
create policy "Chu khoa hoc quan ly tai lieu"
  on public.tai_lieu for all to authenticated
  using (private.quan_ly_khoa_hoc(khoa_hoc_id))
  with check (private.quan_ly_khoa_hoc(khoa_hoc_id));

-- ---------- cau_hoi ----------
create policy "Hoc vien xem cau hoi da duyet cua khoa da dang ky"
  on public.cau_hoi for select to authenticated
  using (trang_thai_duyet = 'DA_DUYET'
         and private.da_dang_ky(private.khoa_hoc_cua_chu_de(chu_de_id)));
create policy "Chu khoa hoc quan ly cau hoi"
  on public.cau_hoi for all to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chu_de(chu_de_id)))
  with check (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chu_de(chu_de_id)));

-- ---------- lua_chon (thấy được khi thấy được câu hỏi cha; RLS của cau_hoi tự áp dụng) ----------
create policy "Xem lua chon cua cau hoi xem duoc"
  on public.lua_chon for select to authenticated
  using (exists (select 1 from public.cau_hoi c where c.id = lua_chon.cau_hoi_id));
create policy "Chu khoa hoc quan ly lua chon"
  on public.lua_chon for all to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_cau_hoi(cau_hoi_id)))
  with check (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_cau_hoi(cau_hoi_id)));

-- ---------- dap_an ----------
create policy "Chu khoa hoc quan ly dap an"
  on public.dap_an for all to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_cau_hoi(cau_hoi_id)))
  with check (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_cau_hoi(cau_hoi_id)));
create policy "Hoc vien xem dap an sau khi nop bai"
  on public.dap_an for select to authenticated
  using (private.hoc_vien_da_nop_cau_hoi(cau_hoi_id));

-- ---------- bai_kiem_tra ----------
create policy "Hoc vien xem bai kiem tra da xuat ban"
  on public.bai_kiem_tra for select to authenticated
  using (trang_thai = 'DA_XUAT_BAN' and private.da_dang_ky(khoa_hoc_id));
create policy "Chu khoa hoc quan ly bai kiem tra"
  on public.bai_kiem_tra for all to authenticated
  using (private.quan_ly_khoa_hoc(khoa_hoc_id))
  with check (private.quan_ly_khoa_hoc(khoa_hoc_id));

-- ---------- bai_kiem_tra_cau_hoi ----------
create policy "Xem cau hoi cua bai kiem tra xem duoc"
  on public.bai_kiem_tra_cau_hoi for select to authenticated
  using (exists (select 1 from public.bai_kiem_tra b where b.id = bai_kiem_tra_cau_hoi.bai_kiem_tra_id));
create policy "Chu khoa hoc quan ly cau hoi cua bai kiem tra"
  on public.bai_kiem_tra_cau_hoi for all to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_bai_kiem_tra(bai_kiem_tra_id)))
  with check (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_bai_kiem_tra(bai_kiem_tra_id)));

-- ---------- dang_ky_khoa_hoc ----------
create policy "Xem dang ky cua minh"
  on public.dang_ky_khoa_hoc for select to authenticated
  using (hoc_vien_id = (select auth.uid()));
create policy "Chu khoa hoc xem hoc vien dang ky"
  on public.dang_ky_khoa_hoc for select to authenticated
  using (private.quan_ly_khoa_hoc(khoa_hoc_id));
create policy "Dang ky khoa hoc cho chinh minh"
  on public.dang_ky_khoa_hoc for insert to authenticated
  with check (hoc_vien_id = (select auth.uid())
              and exists (select 1 from public.khoa_hoc k
                          where k.id = dang_ky_khoa_hoc.khoa_hoc_id
                            and k.trang_thai = 'DA_XUAT_BAN'));
create policy "Cap nhat dang ky cua minh"
  on public.dang_ky_khoa_hoc for update to authenticated
  using (hoc_vien_id = (select auth.uid()))
  with check (hoc_vien_id = (select auth.uid()));

-- ---------- tien_do_bai_hoc ----------
create policy "Xem tien do (cua minh hoac hoc vien cua khoa minh day)"
  on public.tien_do_bai_hoc for select to authenticated
  using (exists (select 1 from public.dang_ky_khoa_hoc d
                 where d.id = tien_do_bai_hoc.dang_ky_khoa_hoc_id));
create policy "Ghi tien do cua minh"
  on public.tien_do_bai_hoc for all to authenticated
  using (private.la_dang_ky_cua_toi(dang_ky_khoa_hoc_id))
  with check (private.la_dang_ky_cua_toi(dang_ky_khoa_hoc_id));

-- ---------- luot_lam_bai ----------
create policy "Xem luot lam bai cua minh"
  on public.luot_lam_bai for select to authenticated
  using (hoc_vien_id = (select auth.uid()));
create policy "Chu khoa hoc xem luot lam bai"
  on public.luot_lam_bai for select to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_bai_kiem_tra(bai_kiem_tra_id)));
create policy "Bat dau luot lam bai cho chinh minh"
  on public.luot_lam_bai for insert to authenticated
  with check (hoc_vien_id = (select auth.uid())
              and exists (select 1 from public.bai_kiem_tra b
                          where b.id = luot_lam_bai.bai_kiem_tra_id));

-- ---------- tra_loi ----------
create policy "Xem tra loi trong luot lam bai xem duoc"
  on public.tra_loi for select to authenticated
  using (exists (select 1 from public.luot_lam_bai l where l.id = tra_loi.luot_lam_bai_id));
create policy "Tra loi khi luot dang lam"
  on public.tra_loi for insert to authenticated
  with check (private.luot_dang_lam_cua_toi(luot_lam_bai_id));
create policy "Doi dap an khi luot dang lam"
  on public.tra_loi for update to authenticated
  using (private.luot_dang_lam_cua_toi(luot_lam_bai_id))
  with check (private.luot_dang_lam_cua_toi(luot_lam_bai_id));
create policy "Xoa tra loi khi luot dang lam"
  on public.tra_loi for delete to authenticated
  using (private.luot_dang_lam_cua_toi(luot_lam_bai_id));

-- ---------- danh_gia_nang_luc (chỉ đọc) ----------
create policy "Xem danh gia nang luc cua minh"
  on public.danh_gia_nang_luc for select to authenticated
  using (hoc_vien_id = (select auth.uid()));
create policy "Chu khoa hoc xem danh gia nang luc"
  on public.danh_gia_nang_luc for select to authenticated
  using (private.quan_ly_khoa_hoc(private.khoa_hoc_cua_chu_de(chu_de_id)));

-- ---------- lo_trinh_hoc_tap, buoc_lo_trinh ----------
create policy "Xem lo trinh cua minh"
  on public.lo_trinh_hoc_tap for select to authenticated
  using (hoc_vien_id = (select auth.uid()));
create policy "Cap nhat lo trinh cua minh"
  on public.lo_trinh_hoc_tap for update to authenticated
  using (hoc_vien_id = (select auth.uid()))
  with check (hoc_vien_id = (select auth.uid()));

create policy "Xem buoc lo trinh cua minh"
  on public.buoc_lo_trinh for select to authenticated
  using (private.lo_trinh_cua_toi(lo_trinh_id));
create policy "Cap nhat buoc lo trinh cua minh"
  on public.buoc_lo_trinh for update to authenticated
  using (private.lo_trinh_cua_toi(lo_trinh_id))
  with check (private.lo_trinh_cua_toi(lo_trinh_id));

-- ---------- hoc_vien_quan_tam, lich_su_tim_kiem, luot_xem_khoa_hoc ----------
create policy "Quan ly linh vuc quan tam cua minh"
  on public.hoc_vien_quan_tam for all to authenticated
  using (hoc_vien_id = (select auth.uid()))
  with check (hoc_vien_id = (select auth.uid()));

create policy "Xem lich su tim kiem cua minh"
  on public.lich_su_tim_kiem for select to authenticated
  using (nguoi_dung_id = (select auth.uid()));
create policy "Ghi lich su tim kiem cua minh"
  on public.lich_su_tim_kiem for insert to authenticated
  with check (nguoi_dung_id = (select auth.uid()));

create policy "Xem luot xem cua minh"
  on public.luot_xem_khoa_hoc for select to authenticated
  using (nguoi_dung_id = (select auth.uid()));
create policy "Ghi luot xem cua minh"
  on public.luot_xem_khoa_hoc for insert to authenticated
  with check (nguoi_dung_id = (select auth.uid()));

-- ---------- goi_y_khoa_hoc ----------
create policy "Xem goi y cua minh"
  on public.goi_y_khoa_hoc for select to authenticated
  using (hoc_vien_id = (select auth.uid()));
create policy "Cap nhat goi y cua minh"
  on public.goi_y_khoa_hoc for update to authenticated
  using (hoc_vien_id = (select auth.uid()))
  with check (hoc_vien_id = (select auth.uid()));

-- ---------- nhat_ky_ai (chỉ admin đọc) ----------
create policy "Admin xem nhat ky AI"
  on public.nhat_ky_ai for select to authenticated
  using (private.la_admin());


-- =====================================================================
-- PHẦN 7: SUPABASE STORAGE - kho lưu file PDF
-- Bucket riêng tư 'tai-lieu'. Quy ước đường dẫn: '<khoa_hoc_id>/<ten_file>.pdf'
-- Chỉ giảng viên sở hữu khóa học (hoặc admin) tải lên/đọc/xóa file của khóa đó.
-- Backend dùng service_role để đọc PDF và gửi cho AI.
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('tai-lieu', 'tai-lieu', false)
on conflict (id) do nothing;

create policy "Chu khoa hoc quan ly file tai lieu"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'tai-lieu'
    and case when (storage.foldername(name))[1] ~ '^[0-9]+$'
             then private.quan_ly_khoa_hoc(((storage.foldername(name))[1])::bigint)
             else false end
  )
  with check (
    bucket_id = 'tai-lieu'
    and case when (storage.foldername(name))[1] ~ '^[0-9]+$'
             then private.quan_ly_khoa_hoc(((storage.foldername(name))[1])::bigint)
             else false end
  );
