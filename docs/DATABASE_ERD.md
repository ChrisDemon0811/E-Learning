# Sơ đồ ERD

31 bảng public; auth.users và storage.objects do Supabase quản lý, không tính vào 31. Nguồn liên kết là catalog FK đã được thực thi cục bộ. Mỗi quan hệ N:N được biểu diễn bằng bảng nối; quan hệ năng lực có khóa chính kết hợp. `dap_an` là 1:0..1 với `cau_hoi`; `nguoi_dung` là 1:0..1 với `auth.users`.

```mermaid
erDiagram
    bai_hoc {
        int8 id PK
    }
    bai_kiem_tra {
        int8 id PK
    }
    bai_kiem_tra_cau_hoi {
        int8 bai_kiem_tra_id PK
        int8 cau_hoi_id PK
    }
    buoc_lo_trinh {
        int8 id PK
    }
    cau_hoi {
        int8 id PK
    }
    cau_hoi_doan_tai_lieu {
        int8 cau_hoi_id PK
        int8 doan_tai_lieu_id PK
    }
    chu_de {
        int8 id PK
    }
    chu_de_tien_quyet {
        int8 chu_de_id PK
        int8 chu_de_tien_quyet_id PK
    }
    chuong {
        int8 id PK
    }
    dang_ky_khoa_hoc {
        int8 id PK
    }
    danh_gia_nang_luc {
        int8 id PK
    }
    dap_an {
        int8 cau_hoi_id PK
    }
    doan_tai_lieu {
        int8 id PK
    }
    goi_y_khoa_hoc {
        int8 id PK
    }
    hoc_vien_quan_tam {
        uuid hoc_vien_id PK
        int8 linh_vuc_id PK
    }
    khoa_hoc {
        int8 id PK
    }
    khoa_hoc_the {
        int8 khoa_hoc_id PK
        int8 the_id PK
    }
    lich_su_tim_kiem {
        int8 id PK
    }
    linh_vuc {
        int8 id PK
    }
    lo_trinh_hoc_tap {
        int8 id PK
    }
    lua_chon {
        int8 id PK
    }
    luot_lam_bai {
        int8 id PK
    }
    luot_xem_khoa_hoc {
        int8 id PK
    }
    nang_luc_hoc_vien {
        uuid hoc_vien_id PK
        int8 chu_de_id PK
    }
    nguoi_dung {
        uuid id PK
    }
    nhat_ky_ai {
        int8 id PK
    }
    tai_lieu {
        int8 id PK
    }
    the {
        int8 id PK
    }
    tien_do_bai_hoc {
        int8 id PK
    }
    tra_loi {
        int8 id PK
    }
    vai_tro {
        int2 id PK
    }
    auth_users {
        uuid id PK
    }
    chu_de ||--o{ bai_hoc : "chu_de_id"
    chuong ||--o{ bai_hoc : "chuong_id"
    chuong ||--o{ bai_kiem_tra : "chuong_id"
    nguoi_dung ||--o{ bai_kiem_tra : "hoc_vien_id"
    khoa_hoc ||--o{ bai_kiem_tra : "khoa_hoc_id"
    nguoi_dung ||--o{ bai_kiem_tra : "nguoi_tao_id"
    bai_kiem_tra ||--o{ bai_kiem_tra_cau_hoi : "bai_kiem_tra_id"
    cau_hoi ||--o{ bai_kiem_tra_cau_hoi : "cau_hoi_id"
    bai_hoc ||--o{ buoc_lo_trinh : "bai_hoc_id"
    bai_kiem_tra ||--o{ buoc_lo_trinh : "bai_kiem_tra_id"
    chu_de ||--o{ buoc_lo_trinh : "chu_de_id"
    lo_trinh_hoc_tap ||--o{ buoc_lo_trinh : "lo_trinh_id"
    luot_lam_bai ||--o{ buoc_lo_trinh : "luot_hoan_thanh_id"
    chu_de ||--o{ cau_hoi : "chu_de_id"
    nguoi_dung ||--o{ cau_hoi : "nguoi_duyet_id"
    nguoi_dung ||--o{ cau_hoi : "nguoi_tao_id"
    tai_lieu ||--o{ cau_hoi : "tai_lieu_id"
    cau_hoi ||--o{ cau_hoi_doan_tai_lieu : "cau_hoi_id"
    doan_tai_lieu ||--o{ cau_hoi_doan_tai_lieu : "doan_tai_lieu_id"
    chuong ||--o{ chu_de : "chuong_id"
    chu_de ||--o{ chu_de_tien_quyet : "chu_de_id"
    chu_de ||--o{ chu_de_tien_quyet : "chu_de_tien_quyet_id"
    khoa_hoc ||--o{ chuong : "khoa_hoc_id"
    nguoi_dung ||--o{ dang_ky_khoa_hoc : "hoc_vien_id"
    khoa_hoc ||--o{ dang_ky_khoa_hoc : "khoa_hoc_id"
    chu_de ||--o{ danh_gia_nang_luc : "chu_de_id"
    nguoi_dung ||--o{ danh_gia_nang_luc : "hoc_vien_id"
    luot_lam_bai ||--o{ danh_gia_nang_luc : "luot_lam_bai_id"
    cau_hoi ||--o| dap_an : "cau_hoi_id"
    lua_chon ||--o{ dap_an : "lua_chon_id, cau_hoi_id"
    tai_lieu ||--o{ doan_tai_lieu : "tai_lieu_id"
    nguoi_dung ||--o{ goi_y_khoa_hoc : "hoc_vien_id"
    khoa_hoc ||--o{ goi_y_khoa_hoc : "khoa_hoc_id"
    nguoi_dung ||--o{ hoc_vien_quan_tam : "hoc_vien_id"
    linh_vuc ||--o{ hoc_vien_quan_tam : "linh_vuc_id"
    nguoi_dung ||--o{ khoa_hoc : "giang_vien_id"
    linh_vuc ||--o{ khoa_hoc : "linh_vuc_id"
    khoa_hoc ||--o{ khoa_hoc_the : "khoa_hoc_id"
    the ||--o{ khoa_hoc_the : "the_id"
    nguoi_dung ||--o{ lich_su_tim_kiem : "nguoi_dung_id"
    nguoi_dung ||--o{ lo_trinh_hoc_tap : "hoc_vien_id"
    khoa_hoc ||--o{ lo_trinh_hoc_tap : "khoa_hoc_id"
    luot_lam_bai ||--o{ lo_trinh_hoc_tap : "luot_lam_bai_id"
    cau_hoi ||--o{ lua_chon : "cau_hoi_id"
    bai_kiem_tra ||--o{ luot_lam_bai : "bai_kiem_tra_id"
    nguoi_dung ||--o{ luot_lam_bai : "hoc_vien_id"
    khoa_hoc ||--o{ luot_xem_khoa_hoc : "khoa_hoc_id"
    nguoi_dung ||--o{ luot_xem_khoa_hoc : "nguoi_dung_id"
    chu_de ||--o{ nang_luc_hoc_vien : "chu_de_id"
    nguoi_dung ||--o{ nang_luc_hoc_vien : "hoc_vien_id"
    auth_users ||--o| nguoi_dung : "id"
    vai_tro ||--o{ nguoi_dung : "vai_tro_id"
    nguoi_dung ||--o{ nhat_ky_ai : "nguoi_dung_id"
    chuong ||--o{ tai_lieu : "chuong_id"
    khoa_hoc ||--o{ tai_lieu : "khoa_hoc_id"
    nguoi_dung ||--o{ tai_lieu : "nguoi_tai_len_id"
    bai_hoc ||--o{ tien_do_bai_hoc : "bai_hoc_id"
    dang_ky_khoa_hoc ||--o{ tien_do_bai_hoc : "dang_ky_khoa_hoc_id"
    cau_hoi ||--o{ tra_loi : "cau_hoi_id"
    lua_chon ||--o{ tra_loi : "lua_chon_id, cau_hoi_id"
    luot_lam_bai ||--o{ tra_loi : "luot_lam_bai_id"
```

Storage liên kết logic: `tai_lieu.duong_dan` khớp duy nhất `storage.objects.name` trong bucket `tai-lieu`. Không thêm FK vào schema Storage do Supabase quản lý; dùng bước đặt metadata → tải file → backend kiểm tra → xử lý và job đối soát.
