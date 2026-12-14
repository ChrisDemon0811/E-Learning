# Báo cáo kiểm thử database

Ngày 13/12/2026 (Asia/Saigon).

## Trạng thái triển khai thực tế

**Đã triển khai và xác minh trên Supabase** project E-Learning (derkuplzvtyulpobwyew), PostgreSQL 17.12. Migration 20261213125412_khoi_tao_hoc_tap_an_toan. Trước triển khai: 0 bảng public, 0 tài khoản Auth, 0 migration, bucket/policy trống; chỉ có hàm hệ thống rls_auto_enable. Sau triển khai: **31 bảng bật RLS, 219 cột, 31 PK, 61 FK, 70 CHECK, 16 UNIQUE, 93 index, 81 policy public, 101 trigger public, pgvector 0.8.2, 2 HNSW**. Bucket tai-lieu private, PDF tối đa 20 MiB. Hàm RLS hệ thống và ACL được giữ nguyên.

**Kiểm thử hosted: 19 nhóm PASS** bằng SET ROLE anon/authenticated/service_role với Admin, 2 giảng viên và 2 học viên. Dữ liệu test nằm trong subtransaction rollback; xác minh sau test 0 tài khoản Auth, 0 khóa học, 0 lượt làm bài. Script: supabase/tests-hosted.sql. Chưa kiểm thử HTTP Auth/Storage, signed URL, concurrency đa kết nối và đề luyện cá nhân trên hosted (local đã kiểm tra).

Security Advisors có 2 WARN trên hàm hệ thống có sẵn public.rls_auto_enable() do quyền EXECUTE cho anon/authenticated; không có cảnh báo hàm ứng dụng. Chưa thay quyền hàm hệ thống. Bằng chứng: docs/evidence/remote-deployment.json. Lỗi CLI 403 trước đó vẫn được giữ như lịch sử tại remote-preflight.json; MCP OAuth hiện đã hoạt động.

## Kiểm thử cục bộ

**42 PASS, 0 FAIL**. Lệnh: npm ci → npm run build:db → npm run test:db.

PostgreSQL 19.0 (PGlite 0.6.3) on wasm32-unknown-emscripten, compiled by emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 6.0.13 (e13ee988ce3d87a738dd8f3661d02223308c412a), 32-bit

Sử dụng PGlite với extension pgvector thực, tạo 31 bảng và thực thi SQL, FK/CHECK/UNIQUE, trigger, GRANT, SET ROLE và RLS thực trong PostgreSQL. Fixture auth.users/auth.uid và storage.buckets/objects là hợp đồng giả lập tối thiểu. Không gọi dịch vụ Auth/Storage hosted; không tạo tài khoản thật. Engine Docker của máy không chạy.

Các vai trò được SET ROLE riêng: anon, authenticated và service_role; auth.uid khác nhau cho Admin, hai giảng viên và hai học viên. Test RLS không chỉ dùng service_role. Test mong đợi từ chối chỉ chấp nhận mã lỗi quyền/ràng buộc nghiệp vụ; lỗi cú pháp hoặc hàm không tồn tại làm test FAIL.

| Test | Cục bộ | Hosted kiểm thử riêng bên trên |
|---|---|---|
| Schema compiles on PostgreSQL/PGlite with real pgvector | PASS | Xem phạm vi hosted bên trên |
| Exactly 31 public tables; all RLS enabled | PASS | Xem phạm vi hosted bên trên |
| Pre-existing Auth account is backfilled as student without trusting role metadata | PASS | Xem phạm vi hosted bên trên |
| Catalog confirms PK, FK indexes, HNSW, safe function paths and private PDF bucket | PASS | Xem phạm vi hosted bên trên |
| 01-02 Auth insert creates student and ignores spoofed role | PASS | Xem phạm vi hosted bên trên |
| Auth email update synchronizes profile | PASS | Xem phạm vi hosted bên trên |
| 03 Student cannot escalate role, read email, truncate or invoke internals | PASS | Xem phạm vi hosted bên trên |
| 04 Instructor creates owned course | PASS | Xem phạm vi hosted bên trên |
| 05 Instructor creates chapter, topic, lesson | PASS | Xem phạm vi hosted bên trên |
| 06 Document metadata, storage RLS and RAG chunks | PASS | Xem phạm vi hosted bên trên |
| 07-08 Approved questions and exactly one answer | PASS | Xem phạm vi hosted bên trên |
| Approved question cannot lose its answer/options | PASS | Xem phạm vi hosted bên trên |
| 09 Publish exams; reject empty exam | PASS | Xem phạm vi hosted bên trên |
| Duplicate exam ordering and publication of unapproved question rejected | PASS | Xem phạm vi hosted bên trên |
| 10 Students enroll by RPC; direct progress write denied | PASS | Xem phạm vi hosted bên trên |
| 11 Students start valid own attempts | PASS | Xem phạm vi hosted bên trên |
| 12 Valid answer accepted by RPC | PASS | Xem phạm vi hosted bên trên |
| 13 Wrong exam question and mismatched option rejected | PASS | Xem phạm vi hosted bên trên |
| 14 Client cannot alter grade or AI/mastery results | PASS | Xem phạm vi hosted bên trên |
| 15 No answers via SELECT, JOIN, RPC or correctness column | PASS | Xem phạm vi hosted bên trên |
| 17-18 Submit, grade, evaluate and update true BKT | PASS | Xem phạm vi hosted bên trên |
| Submission retry does not duplicate grade or BKT | PASS | Xem phạm vi hosted bên trên |
| 16 Post-submission edits denied; used exam and question immutable | PASS | Xem phạm vi hosted bên trên |
| 19 Prerequisite relation and 20 cycle rejection including self-loop | PASS | Xem phạm vi hosted bên trên |
| 21 Personal practice quiz, stored answers and evidence-based path | PASS | Xem phạm vi hosted bên trên |
| No answer leak from practice to any assessment | PASS | Xem phạm vi hosted bên trên |
| 22 pgvector HNSW search filters hidden courses and wrong dimensions | PASS | Xem phạm vi hosted bên trên |
| 23 Locked account loses protected access immediately | PASS | Xem phạm vi hosted bên trên |
| 24 No cross-student attempts, personal exams or answers | PASS | Xem phạm vi hosted bên trên |
| 25 No cross-instructor management or learner data | PASS | Xem phạm vi hosted bên trên |
| Admin reads protected course data; anon sees only public catalog | PASS | Xem phạm vi hosted bên trên |
| Backend lesson completion calculates enrollment percent | PASS | Xem phạm vi hosted bên trên |
| Canceled enrollment cannot record progress or answer | PASS | Xem phạm vi hosted bên trên |
| Parent moves/deletion cannot invalidate child scope/history | PASS | Xem phạm vi hosted bên trên |
| Deadline blocks late answers, expired submission still grades existing data | PASS | Xem phạm vi hosted bên trên |
| Database constraints reject cross-course records even for trusted backend | PASS | Xem phạm vi hosted bên trên |
| Checks reject invalid probability, lesson type, counts and sequence | PASS | Xem phạm vi hosted bên trên |
| Student-facing vs internal Storage metadata controls access; clients cannot overwrite | PASS | Xem phạm vi hosted bên trên |
| Raw question/answer/source permissions do not permit AI client writes | PASS | Xem phạm vi hosted bên trên |
| Instructor roster RPC is course scoped and omits email | PASS | Xem phạm vi hosted bên trên |
| Recommendation feedback changes only the owning learner feedback | PASS | Xem phạm vi hosted bên trên |
| Initialization migration refuses an existing database without changing data | PASS | Xem phạm vi hosted bên trên |

## Chưa thể xác minh

- Auth HTTP/email confirmation chưa chạy. Trigger trên auth.users thật đã kiểm tra trong rollback transaction.
- Tải/download PDF, MIME sniffing, signed URL và kích thước file qua dịch vụ Storage thật. Local chỉ kiểm tra policy đối với metadata và cấu hình bucket.
- Nộp bài/đổi đồ thị đồng thời bằng nhiều kết nối PostgreSQL độc lập; local chỉ kiểm tra retry và bất biến, không chứng minh tải đồng thời.
- Security Advisors đã chạy (2 WARN hàm hệ thống); hiệu năng HNSW/EXPLAIN ở tải thực, latency và concurrency chưa đo.
- Tích hợp backend xác nhận bài học, xử lý PDF/checksum và lưu prompt an toàn. Không triển khai backend/thuật toán AI trong nhiệm vụ database.

## Bằng chứng tái lập

- evidence-local-tests.json: kết quả test máy đọc được.
- evidence/local-catalog.json: phiên bản engine và 31 bảng local.
- evidence/local-schema.json: thuộc tính, PK/FK/CHECK/UNIQUE, index, RLS policy, function ACL, trigger, extension và bucket local.
- ../tests/database.test.mjs và ../tests/bootstrap.sql: test và fixture.
- ../supabase/preflight.sql: kiểm kê read-only để dùng khi có quyền hợp lệ.

Đã xác minh triển khai thành công trên Supabase; các kiểm thử chưa chạy vẫn được liệt kê rõ.
