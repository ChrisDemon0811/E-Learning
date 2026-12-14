# Changelog database

## 14/12/2026 — Phase 06: curriculum

Migration review `20261214144102_quan_ly_noi_dung_khoa_hoc.sql` được user cho phép và MCP áp dụng thành version **20261214150115**; file local rename khớp remote, nội dung giữ nguyên. Thêm 2 public RPC invoker đọc cây/ghi command nguyên tử, EXECUTE chỉ authenticated; private lesson guard không cấp EXECUTE client, giữ parent/ID, cho đổi chủ đề đúng chương trước lịch sử, khóa nội dung đã có tiến độ/lộ trình. Giữ deferred UNIQUE, FK/RLS và validator DAG baseline; không thêm bảng/cột/bucket hoặc thay chấm điểm/BKT. 44 kiểm tra PGlite và hosted rollback PASS; remote vẫn 31 bảng/RLS, dữ liệu thật giữ nguyên. Trạng thái nghiệm thu ở [COURSE_CURRICULUM.md](COURSE_CURRICULUM.md).

## 14/12/2026 — Phase 05: quản lý khóa học giảng viên

Đã được phép và áp dụng migration `20261214135414_quan_ly_khoa_hoc_giang_vien.sql` (file CLI review ban đầu 20261214135036). Thêm 4 public RPC SECURITY INVOKER cho chi tiết/lưu thông tin và nhiều thẻ/đổi trạng thái/xóa nháp, cùng helper private chỉ đọc đúng owner hoạt động. Thay riêng guard khoa_hoc để cho phép đổi lĩnh vực, vẫn khóa ID/chủ sở hữu; kiểm tra metadata/URL và chuyển trạng thái. Thêm constraint triggers deferred trên khoa_hoc/chuong/bai_hoc, không xuất bản thiếu mô tả/bài học và không xóa bài học cuối của khóa đang public. Không thêm bảng/cột, bucket hoặc đổi table GRANT/RLS; còn 31 bảng. Không sửa thuật toán điểm/BKT, không seed khóa học thực. Chi tiết và kết quả tại [INSTRUCTOR_COURSES.md](INSTRUCTOR_COURSES.md).

## 13/12/2026 — Phase 04: quản trị người dùng

Migration `20261213150144_quan_tri_nguoi_dung.sql` đã được người dùng cho phép và áp dụng. Thêm 4 RPC public invoker + 4 hàm private definer kiểm tra Admin, tìm/đọc/thống kê/cập nhật role-status có kiểm tra trạng thái cũ. Thêm trigger AFTER UPDATE/DELETE bảo vệ Admin HOAT_DONG cuối cùng, gồm thao tác nhiều hàng, dùng khóa ghi transaction đã có. Không thêm bảng/cột hoặc đổi GRANT bảng/RLS; bảng vẫn 31. Dữ liệu fixture hosted rollback; không tạo Admin thật tự động. Chi tiết tại [ADMIN_MANAGEMENT.md](ADMIN_MANAGEMENT.md).

## 13/12/2026 — Phase 03: RPC hồ sơ bản thân

Đã áp dụng migration `20261213142705_ho_so_cua_toi.sql` sau khi người dùng review/cho phép. Thêm `public.ho_so_cua_toi()` SECURITY INVOKER và hàm private SECURITY DEFINER, chỉ đọc theo auth.uid(), search_path rỗng, chỉ authenticated được EXECUTE. Không mở quyền SELECT email/role/status trên cả bảng, không thêm bảng/cột, không đổi quyền ghi/RLS. Vẫn 31 bảng. Kiểm thử hosted bằng role authenticated/anon và fixture rollback PASS; không còn tài khoản fixture. Chi tiết ở [AUTHENTICATION.md](AUTHENTICATION.md). Phần dưới giữ lịch sử baseline v2; schema khởi tạo/builder vẫn là baseline, môi trường mới cần áp dụng thêm migration Phase 03.

13/12/2026 — v1 → v2.

**Phạm vi:** file thiết kế gốc có 27 bảng. Schema đề xuất có 31 bảng. Remote trước triển khai: 0 bảng public. Remote sau triển khai: 31 bảng đã xác minh.

## Giữ lại và chỉnh sửa

Giữ tất cả 27 thực thể: `vai_tro`, `nguoi_dung`, `linh_vuc`, `the`, `khoa_hoc`, `khoa_hoc_the`, `chuong`, `chu_de`, `bai_hoc`, `tai_lieu`, `cau_hoi`, `lua_chon`, `dap_an`, `bai_kiem_tra`, `bai_kiem_tra_cau_hoi`, `dang_ky_khoa_hoc`, `tien_do_bai_hoc`, `luot_lam_bai`, `tra_loi`, `danh_gia_nang_luc`, `lo_trinh_hoc_tap`, `buoc_lo_trinh`, `hoc_vien_quan_tam`, `lich_su_tim_kiem`, `luot_xem_khoa_hoc`, `goi_y_khoa_hoc`, `nhat_ky_ai`. Không bảng nào bị gộp/bỏ. Không bảng nào giữ nguyên toàn bộ định nghĩa: tất cả được rà soát ACL/RLS, index FK, trigger khóa ghi, trigger kiểm tra toàn vẹn, và hạn chế xóa/đổi quan hệ. Nội dung cột được giữ nguyên ở các bảng không liệt kê bổ sung dưới đây.

## Bảng mới

- **cau_hoi_doan_tai_lieu**: Bằng chứng N:N giữa câu hỏi và các đoạn tài liệu nguồn.
- **chu_de_tien_quyet**: Cạnh kiến thức tiên quyết trong cùng khóa học, đồ thị có hướng không chu trình.
- **doan_tai_lieu**: Đoạn văn bản có tọa độ trang, thứ tự và embedding hiện hành cho RAG.
- **nang_luc_hoc_vien**: Trạng thái năng lực tích lũy hiện tại cho cặp học viên–chủ đề.

Bảng nối nguồn là thực thể quan hệ N:N cần thiết, nên tổng hợp lý là 31 thay vì bắt buộc 30.

## Thuộc tính mới trên bảng cũ

- **khoa_hoc**: `embedding` (extensions.vector(384)), `embedding_model` (text), `embedding_updated_at` (timestamp with time zone).
- **chu_de**: `bkt_p_l0` (double precision), `bkt_p_t` (double precision), `bkt_p_g` (double precision), `bkt_p_s` (double precision), `bkt_phien_ban` (text).
- **tai_lieu**: `pham_vi` (text), `kich_thuoc_byte` (bigint), `mime_type` (text), `so_trang` (integer), `ma_bam_sha256` (text), `loi_xu_ly` (text), `ngay_xu_ly` (timestamp with time zone).
- **bai_kiem_tra**: `muc_dich` (text), `pham_vi` (text), `hoc_vien_id` (uuid), `cong_bo_dap_an_luc` (timestamp with time zone).
- **luot_lam_bai**: `tong_so_cau` (integer), `diem_toi_da` (numeric(10,2)), `han_nop` (timestamp with time zone).
- **danh_gia_nang_luc**: `bkt_phien_ban` (text), `bkt_tham_so` (jsonb), `xac_suat_truoc` (double precision), `xac_suat_sau` (double precision).
- **buoc_lo_trinh**: `luot_hoan_thanh_id` (bigint).
- **goi_y_khoa_hoc**: `phien_ban_thuat_toan` (text), `phan_hoi` (text).

## Toàn vẹn và lịch sử

- FK xóa dây chuyền/SET NULL chuyển RESTRICT; FK không ghi ON DELETE giữ NO ACTION. Bước lộ trình không bị xóa tham chiếu gây xung đột CHECK. Không xóa dữ liệu hiện có.
- Trigger deferred kiểm tra phạm vi cả phía cha và con; FK vẫn được PostgreSQL thực thi. Quan hệ phân cấp không được chuyển trực tiếp; tạo phiên bản mới.
- Kiểm tra duyệt câu, >=2 phương án, một đáp án bằng PK và composite FK lựa chọn–câu hỏi; đề xuất bản không rỗng, đúng phạm vi, câu đã duyệt.
- Kiểm tra điểm, xác suất, tỷ lệ, thời gian, thứ tự, nội dung bài học, dạng bước và minh chứng hoàn thành; UNIQUE thứ tự câu trong đề.
- Khóa đồ thị theo transaction và CTE đệ quy chặn chu trình; mặc định chỉ trong cùng khóa học.
- Đề/câu đã dùng bất biến; kết quả và lịch sử đánh giá không sửa/xóa. Đoạn nguồn đã dùng không sửa văn bản/trang, vẫn được cập nhật embedding.

## Bảo mật

- Học viên chỉ ghi các thao tác làm bài qua RPC; đóng lỗ hổng tra_loi chỉ kiểm tra chủ lượt. RPC kiểm tra cả câu thuộc đề, lựa chọn thuộc câu, chủ sở hữu, đăng ký và deadline.
- Không cấp client quyền ghi điểm/đánh giá/BKT/embedding/trích xuất. Không cấp SELECT cột dung hoặc email. Roster giảng viên là RPC chỉ trả thuộc tính tối thiểu theo khóa.
- Không SELECT đáp án cho học viên; lời giải chỉ qua RPC cho lượt luyện đã nộp, sau mốc công bố nếu có. Câu luyện và câu đánh giá không dùng chung.
- Không cấp UPDATE phần trăm đăng ký hoặc trạng thái hoàn thành lộ trình cho học viên. Tiến độ dẫn xuất từ bài học được backend xác nhận.
- Auth luôn khởi tạo vai trò HOC_VIEN, đồng bộ email và backfill tài khoản sẵn có. Khóa tài khoản có hiệu lực trên mọi policy và RPC bảo vệ.
- Thu hồi quyền PUBLIC, quyền bảng/cột, sequence và EXECUTE; cấp lại tường minh. Không cấp TRUNCATE. Hàm đặc quyền nằm ở private, search_path rỗng.
- Bucket PDF riêng tư, tối đa 20 MiB, metadata đặt trước tải lên; không ghi đè/xóa file từ client.

## Migration

Tạo bằng Supabase CLI 3.6.0: 20261213125412_khoi_tao_hoc_tap_an_toan.sql. Đây là **migration khởi tạo có điều kiện**, không phải migration nâng cấp đã đối chiếu remote. Nội dung đồng bộ với file schema đầy đủ. Tự dừng khi public đã có bảng, Storage đã có policy, hoặc vector đã ở schema khác.

**Đã triển khai và xác minh trên Supabase** project E-Learning (derkuplzvtyulpobwyew), PostgreSQL 17.12. Migration 20261213125412_khoi_tao_hoc_tap_an_toan. Trước triển khai: 0 bảng public, 0 tài khoản Auth, 0 migration, bucket/policy trống; chỉ có hàm hệ thống rls_auto_enable. Sau triển khai: **31 bảng bật RLS, 219 cột, 31 PK, 61 FK, 70 CHECK, 16 UNIQUE, 93 index, 81 policy public, 101 trigger public, pgvector 0.8.2, 2 HNSW**. Bucket tai-lieu private, PDF tối đa 20 MiB. Hàm RLS hệ thống và ACL được giữ nguyên.

**Kiểm thử hosted: 19 nhóm PASS** bằng SET ROLE anon/authenticated/service_role với Admin, 2 giảng viên và 2 học viên. Dữ liệu test nằm trong subtransaction rollback; xác minh sau test 0 tài khoản Auth, 0 khóa học, 0 lượt làm bài. Script: supabase/tests-hosted.sql. Chưa kiểm thử HTTP Auth/Storage, signed URL, concurrency đa kết nối và đề luyện cá nhân trên hosted (local đã kiểm tra).

Security Advisors có 2 WARN trên hàm hệ thống có sẵn public.rls_auto_enable() do quyền EXECUTE cho anon/authenticated; không có cảnh báo hàm ứng dụng. Chưa thay quyền hàm hệ thống. Bằng chứng: docs/evidence/remote-deployment.json. Lỗi CLI 403 trước đó vẫn được giữ như lịch sử tại remote-preflight.json; MCP OAuth hiện đã hoạt động.

Bản gốc giữ tại archive/supabase_hoc_tap_thong_minh.v1.sql. Migration local được đổi timestamp khớp lịch sử MCP, không áp dụng hai lần.

Điều chỉnh theo kiểm kê thực: chốt khởi tạo cho phép riêng managed event-trigger function public.rls_auto_enable(), giữ nguyên định nghĩa/ACL; không thu hồi EXECUTE của hàm hệ thống này.
