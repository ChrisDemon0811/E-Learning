# Hiện trạng triển khai — Phase 06

**Bảo trì bổ sung 14/12/2026:** Đã chuẩn bị README/setup/start cho clone chạy Windows, kiểm thử clone và rà soát chia sẻ Git hoàn tất tại mục 16. Project hiện có Git/GitHub; các ghi chép “chưa khởi tạo Git” bên dưới là lịch sử các phase trước. Không triển khai phase nghiệp vụ tiếp theo hoặc đổi Supabase.

**Cập nhật:** 14/12/2026, Asia/Saigon. **Phase 06 hoàn thành trong phạm vi bàn giao: API/UI, migration được duyệt/applied, local/hosted tests PASS và luồng giảng viên thật đã được nghiệm thu. Dừng tại Phase 06.** Kết quả tại mục 15. Phase 00–02, Phase 04–05 đã bàn giao; Phase 03 còn giới hạn recovery/logout hosted đã ghi. Chưa triển khai học viên đăng ký học, upload PDF, bài kiểm tra hoặc AI. Mục 1–14 giữ lịch sử các phase trước.

Trong **Phase 00**, chỉ tạo [ARCHITECTURE.md](ARCHITECTURE.md) và tài liệu này; không thay database, migration hoặc mã ứng dụng. Trong **Phase 01**, thêm backend/README/config/test và lockfile riêng, sửa .gitignore và cập nhật trạng thái; vẫn không thay schema/migration hoặc phát triển chức năng ngoài foundation.

Trong **Phase 02**, thêm frontend/ với dependency/lockfile riêng, layouts/pages/components/API client/tests, cập nhật README và ignore test artifacts; giữ nguyên backend, schema/migration và root npm manifest/lockfile.

## 1. Nguồn và cách kiểm tra

Đã đọc AGENTS.md ở root, `supabase/README.md`, package.json/lockfile, cấu trúc thư mục, các tài liệu DATABASE_DESIGN/ERD/CHANGELOG/OPERATIONS/TEST_REPORT, SQL nguồn liên quan, migration và kết quả kiểm thử đã lưu. Root **chưa có README.md** và trước Phase 00 chưa có IMPLEMENTATION_STATUS.md.

Supabase MCP: `get_project`, `list_migrations`, truy vấn SELECT trên catalog `pg_*`/`information_schema`, định nghĩa hàm và quyền thực thi, cấu hình bucket và đếm dòng; `get_advisors(type=security)` để đọc cảnh báo. Không gọi RPC làm bài hoặc RPC có tác dụng ghi. Không truy vấn email/secret/nội dung cá nhân. Mọi truy vấn SQL ở Phase 00 là SELECT, không chạy `supabase/tests-hosted.sql`.

Đã so sánh **47 thân hàm ứng dụng live với migration local** sau chuẩn hóa xuống dòng: không sai khác. Ràng buộc live so với snapshot `docs/evidence/remote-schema.json`: không có định nghĩa mới/khác trong tập so sánh; số lượng cùng khớp. Đây là đối chiếu phạm vi đã đọc, không phải công cụ schema diff hoàn chỉnh chứng nhận mọi setting/quyền hosted.

## 2. Repository và Git

| Hạng mục | Hiện trạng |
|---|---|
| Thư mục làm việc | `D:\Study\Thực tập tốt nghiệp\E-Learning` |
| Git | `git status --short --branch` và `git log -1` báo `fatal: not a git repository`; không có branch/commit để báo cáo |
| Git runtime | 2.52.0.windows.1, lệnh git có sẵn; chưa chạy git init |
| Root README | Chưa có; chỉ có README chung của Supabase |
| Frontend/backend | Chưa có `frontend/`, `backend/`, entrypoint, API/router hay UI |
| npm root | `e-learning-database`, private, ES module; công cụ database, không phải React app |
| Supabase | Có config.jsonc, 1 migration, SQL nguồn, SQL kiểm kê/đối soát/test |
| Tài liệu/evidence | Có thiết kế, ERD, changelog, vận hành, báo cáo và snapshot local/remote |
| Kiểm thử | `tests/database.test.mjs`, fixture local và `supabase/tests-hosted.sql` |
| Secrets | `.env*`, node_modules, trạng thái CLI/local được gitignore; không cần đọc giá trị secret |

### Cấu trúc đã có

```text
.agents/skills/                  Hướng dẫn Supabase/PostgreSQL
.vscode/mcp.json                 Cấu hình MCP scoped đúng project
AGENTS.md                       Quy tắc triển khai và ranh giới nghiệp vụ
package.json / package-lock.json Công cụ npm cho database
scripts/                        build-schema, database-docs, deployment-docs
supabase/config.jsonc            Local API/config; không chứng minh hosted settings
supabase/sql/                    10_entities, 20_integrity, 30_access, 40_workflows
supabase/migrations/             20261213125412_khoi_tao_hoc_tap_an_toan.sql
supabase/preflight.sql           Kiểm kê có sẵn; không chạy nguyên file trong phase này
supabase/storage-audit.sql       Đối soát metadata/object
supabase/tests-hosted.sql        Fixture rollback; không chạy lại Phase 00
supabase_hoc_tap_thong_minh.sql   Schema đầy đủ cho database mới
tests/                          Local database test và bootstrap
docs/                           Thiết kế, kiểm thử, evidence và archive v1
```

File schema đầy đủ và migration local có SHA-256 trùng nhau:
`9421D7CDB38964B4A128F313D225D7A5E313A4BF9B72C69A92485126253E1761`.
Không chạy builder trong Phase 00 vì builder ghi lại schema/migration.

## 3. Công nghệ đã xác minh

| Công nghệ | Kiểm tra thực tế | Ý nghĩa |
|---|---|---|
| Node.js | v24.18.0 | Runtime trên máy |
| npm | 11.16.0 | Đang có package-lock, tiếp tục dùng npm |
| PGlite | @electric-sql/pglite 0.6.3 | devDependency project, kiểm thử PostgreSQL local |
| pgvector PGlite | @electric-sql/pglite-pgvector 0.1.3 | devDependency project |
| Python | 3.13.14 từ `python --version` | Có runtime; chưa có môi trường/backend manifest của repo |
| FastAPI / Pydantic / Uvicorn | Metadata môi trường Python: 0.115.0 / 2.12.5 / 0.30.6 | Cài ở interpreter hiện tại, chưa phải dependency project |
| PyMuPDF / NetworkX / google-genai / pytest | Metadata lần lượt 2.1 / 3.7 / 1.54.0 / 8.4.2 | Chỉ đọc metadata distribution, chưa kiểm tra import/API/tương thích hoặc chức năng |
| supabase Python / sentence-transformers | Không có distribution trong interpreter được kiểm tra | Còn thiếu cho kế hoạch backend nếu chọn các package này |
| React/TypeScript/Vite/Tailwind/shadcn | Không có trong manifest project; không có frontend | Stack định hướng, chưa được cài cho project |
| Docker | Có docker.exe; `docker info` không kết nối được Linux engine pipe | Không có Supabase stack local hoạt động được xác minh |
| PostgreSQL hosted | 17.12.0.002 / major 17 | Project ACTIVE_HEALTHY |
| Supabase CLI | Repo/evidence trước dùng 3.6.0 qua npx | Phase 00 dùng MCP; không tải/cài/chạy lại CLI |

Lệnh Python dùng `importlib.metadata` để đọc version, không import thư viện AI, không tải model. Không coi các package toàn cục là bộ môi trường chạy backend có thể tái lập. Đặc biệt metadata PyMuPDF cần kiểm tra API/import khi thiết lập backend, không suy diễn từ tên/version.

## 4. Supabase hiện tại — đối chiếu live chỉ đọc

| Hạng mục | Kết quả hiện tại |
|---|---|
| Project | E-Learning, `derkuplzvtyulpobwyew`, ap-northeast-1, ACTIVE_HEALTHY |
| Migration | Duy nhất `20261213125412_khoi_tao_hoc_tap_an_toan`, khớp file local |
| Bảng public | **31**, tất cả bật RLS |
| Cột public | 219 |
| Ràng buộc | 31 PK, 61 FK, 70 CHECK, 16 UNIQUE; 33 constraint trigger trong pg_constraint |
| Index | 93, gồm 2 HNSW cosine |
| Policy | **81 public + 2 storage = 83**; không nhầm tổng 83 với 81 trong báo cáo cũ chỉ tính public |
| Hàm | 48 public/private: **12 RPC ứng dụng public + 35 hàm private + 1 hàm hệ thống public** |
| Trigger | **101 public + 1 Auth = 102** trong phạm vi đọc; không tính trigger nội bộ/Storage managed |
| Auth trigger | `khi_tao_tai_khoan`, AFTER INSERT OR UPDATE OF email, gọi `private.dong_bo_auth()` |
| pgvector | `vector` 0.8.2 ở schema extensions |
| Embedding | `khoa_hoc.embedding` và `doan_tai_lieu.embedding`: vector(384) |
| HNSW | `ix_khoa_vector`, `ix_doan_vector`, cosine ops |
| Model | Schema ràng buộc `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`; chưa có vector/dataset thật |
| Bucket | `tai-lieu`, private, 20,971,520 bytes, MIME application/pdf |
| Storage policy | `tai_lieu_doc` SELECT và `tai_lieu_them` INSERT, authenticated; kiểm tra metadata/path/ownership |
| Dữ liệu | `vai_tro` có 3 dòng; **30 bảng còn lại đều 0 dòng**; Auth 0 tài khoản; bucket 0 object |
| PostgREST exposed schemas | Setting session `pgrst.db_schemas` trả null; chưa đủ xác nhận config hosted. Local expose public/graphql_public, không private |

### Danh sách đủ 31 bảng

| Nhóm | Bảng live đã thấy |
|---|---|
| Vai trò/hồ sơ | vai_tro, nguoi_dung |
| Phân loại/khóa | linh_vuc, the, khoa_hoc, khoa_hoc_the |
| Nội dung/nguồn | chuong, chu_de, bai_hoc, tai_lieu, doan_tai_lieu |
| Ngân hàng câu/đề | cau_hoi, cau_hoi_doan_tai_lieu, lua_chon, dap_an, bai_kiem_tra, bai_kiem_tra_cau_hoi |
| Học tập/kết quả | dang_ky_khoa_hoc, tien_do_bai_hoc, luot_lam_bai, tra_loi, danh_gia_nang_luc, nang_luc_hoc_vien |
| Thích ứng | chu_de_tien_quyet, lo_trinh_hoc_tap, buoc_lo_trinh |
| Hành vi/gợi ý | hoc_vien_quan_tam, lich_su_tim_kiem, luot_xem_khoa_hoc, goi_y_khoa_hoc |
| Kỹ thuật | nhat_ky_ai |

### RPC, RLS và quyền đã đọc

12 RPC có đầy đủ signature/quyền trong [ARCHITECTURE.md, mục 5](ARCHITECTURE.md#5-hợp-đồng-rpc-đã-có). Chín RPC chỉ grant authenticated: đăng ký/hủy, bắt đầu/trả lời/nộp, lời giải, hoàn thành bước, roster và feedback. `xac_nhan_bai_hoc` chỉ service_role; `tim_khoa_hoc` anon/authenticated/service_role; `tim_doan_tai_lieu` authenticated/service_role. Helper tiếp tục kiểm tra app role và ownership.

31 bảng có policy restrictive `tai_khoan_hoat_dong` cùng policy permissive theo nghiệp vụ. Profile role được đọc từ DB đang HOAT_DONG, không từ user_metadata. ACL cột không grant authenticated SELECT email/vai_tro_id/trang_thai hồ sơ hoặc dung của trả lời. Tiến độ % và trạng thái đăng ký chỉ có SELECT client, không UPDATE client. Quyền lớp ứng dụng phải bám đúng GRANT, không giả định service_role được EXECUTE mọi RPC.

Public RPC ứng dụng là invoker, search_path rỗng; private helpers/trigger có search_path rỗng và EXECUTE theo whitelist. Chưa chạy lại test phân quyền với JWT thật trong Phase 00; khảo sát này xác minh cấu hình/implementation, không phải chứng minh toàn bộ API hoạt động.

## 5. Nghiệp vụ đã có, phải tái sử dụng

| Khả năng | Đã có trong DB | Còn thiếu ngoài DB |
|---|---|---|
| Auth/profile | Trigger tạo học viên, bỏ qua role client, đồng bộ email | UI Auth, session, JWT verification, `/me`, quản trị tài khoản |
| Nội dung/kiểm duyệt | Bảng, ACL/RLS, scope, duyệt câu, xuất bản đề hợp lệ | UI/HTTP CRUD và workflow biên tập |
| Đăng ký | RPC đăng ký/hủy, kiểm tra khóa xuất bản | Trang khóa học, UI/API enrollment |
| Làm bài | RPC bắt đầu, trả lời, deadline DB, đúng câu/đề/lựa chọn | Màn hình làm bài, autosave có kiểm soát, API/DTO |
| **Chấm điểm** | **`private.nop_bai` chấm theo dap_an, cộng trọng số, tính tỷ lệ và lưu kết quả; public.nop_bai là wrapper** | API gọi lại RPC, trình bày kết quả; không viết grader Python |
| **BKT** | **Cùng transaction nop_bai: posterior + learning transition, cập nhật tích lũy và lịch sử tham số/xác suất; retry không đếm lại** | UI năng lực, đọc/giải thích kết quả; không cập nhật BKT lần hai |
| Tiến độ | Backend-only RPC xác nhận bài + trigger tính tổng % | Quy tắc/bằng chứng hoàn thành ở backend và UI |
| Knowledge Graph | Bảng cạnh, cùng khóa, trigger chống chu trình | NetworkX/topological planning và giải thích đường học |
| Lộ trình | Bảng lộ trình/bước, scope, bằng chứng hoàn thành, đề luyện cá nhân dùng chung schema | Service tạo/cập nhật lộ trình, transaction và idempotency |
| Recommendation | Vector, cosine RPC, lịch sử/feedback, dữ liệu hành vi | Model runtime, tạo vector, ranking, cold-start, thu thập hành vi và đánh giá |
| Quiz AI/RAG | PDF metadata/chunks/vector/nguồn N:N/nháp/đáp án/duyệt | Download/parse/chunk/embed, RAG theo scope, Gemini adapter, validation và lưu nháp nguyên tử |
| Storage | Bucket private và policy SELECT/INSERT; audit SQL | HTTP upload/finalize/signed URL, đối soát tự động và cleanup an toàn |

`nop_bai` **không tự sinh lộ trình hoặc gọi Gemini**. Các cột câu hỏi AI và bảng log không chứng minh pipeline LLM đã được triển khai. Đồ thị và hàm cosine không đồng nghĩa thuật toán recommendation/adaptive hoàn chỉnh.

## 6. Rủi ro, khoảng trống và sai khác cần giữ lại

1. **Chưa có Git repository**, nên không thể báo clean/dirty, branch hoặc diff Git; không tự git init. Root README và hướng dẫn chạy ứng dụng còn thiếu.
2. **Chưa có app scaffold/manifests**. Python global đã có một số package nhưng thiếu supabase/Sentence Transformers và chưa có virtualenv/lockfile project; Docker engine không hoạt động. Không đánh dấu backend đã cài xong.
3. **Hai WARN Security Advisors hiện tại** trên managed `public.rls_auto_enable()` (anon/authenticated EXECUTE SECURITY DEFINER). Giữ nguyên trong khảo sát; không kết luận không rủi ro chỉ vì là hàm hệ thống. Các RPC ứng dụng public đều invoker.
4. **Global write lock và validator quét dữ liệu**: throughput/concurrency chưa được đo. Luồng API không được bỏ qua transaction/ràng buộc để tối ưu sớm.
5. **Profile DTO**: không có RPC đọc role/status cho client; cần `/me` có lookup hẹp, không mở SELECT toàn hồ sơ.
6. **Atomicity/idempotency cho AI**: chưa có transaction RPC tạo bộ nháp nhiều bảng hoặc bảo đảm một lộ trình cho cùng nguồn lượt. Thiết kế ở backend trước; mọi schema change tương lai cần review/cho phép riêng.
7. **Scope RAG**: RPC chỉ lọc khóa, chưa có tham số chương/chủ đề; service phải lọc nguồn đúng phạm vi trước gửi LLM và lưu câu.
8. **Storage không có transaction với metadata**: cần đặt metadata trước upload, finalize và compensation. Không cấp quyền overwrite/delete client để tiện UI. Signed URL đã phát có thể còn dùng được đến TTL dù tài khoản vừa khóa.
9. **Một vai trò/người dùng, FK phân cấp bất biến**: không tự chuyển người đã có lịch sử từ học viên sang giảng viên; Admin không được gán làm chủ khóa nếu không mang vai trò GIANG_VIEN. UI quản trị phải thể hiện đúng giới hạn; đa vai trò/move nội dung là yêu cầu migration riêng.
10. **Lịch sử đánh giá bất biến**: không cập nhật `nhan_xet` của đánh giá đã ghi như một bước LLM hậu xử lý tùy tiện; cần quyết định nơi trả/lưu diễn giải phù hợp hợp đồng hiện tại. Không sửa trigger trong phase này.
11. **Chưa có dữ liệu thật/nhãn**, embedding chưa được tạo, BKT prior chưa hiệu chỉnh; chưa có bằng chứng chất lượng ba chức năng AI.
12. **Chưa xác minh config Auth signing/JWKS, exposed schemas hosted, CORS/redirect URL ứng dụng**. Chưa có frontend/backend origin triển khai. Catalog DB không thay thế cấu hình dịch vụ.

Số policy 83 và trigger 102 không phải drift: báo cáo baseline đếm riêng 81 policy public/101 trigger public; Phase 00 cộng thêm 2 policy Storage/1 Auth trigger. Dictionary PGlite có thể ghi constraint NOT NULL theo PostgreSQL 19; so sánh hosted phải theo PostgreSQL 17, không kết luận thiếu vì cách catalog khác.

## 7. Module/công cụ đã tồn tại — tránh xây trùng

| Thành phần hiện hữu | Đường dẫn / nguồn | Quy tắc tái sử dụng |
|---|---|---|
| Schema/migration baseline | supabase_hoc_tap_thong_minh.sql, supabase/migrations/ | Không bootstrap lại DB đang có bảng; không sửa migration đã áp dụng |
| Entity/constraints/security/workflows | supabase/sql/10_entities.sql → 40_workflows.sql | Tham khảo implementation thật; sửa tương lai bằng migration được review |
| Builder | scripts/build-schema.mjs | Đã đồng bộ schema và migration khởi tạo; không dùng làm migration nâng cấp |
| Generator tài liệu | scripts/database-docs.mjs, deployment-docs.mjs | Sinh tài liệu DB/evidence; không coi trạng thái deployment hardcode là kiểm kê mới |
| Local DB tests | tests/database.test.mjs, bootstrap.sql | Bộ hồi quy có sẵn, không tạo bộ test giả lập trùng mục đích |
| Hosted tests | supabase/tests-hosted.sql | Fixture rollback khi được phép kiểm thử ghi; chưa chạy Phase 00 |
| Preflight/storage audit | supabase/preflight.sql, storage-audit.sql | Tái sử dụng ý tưởng truy vấn; preflight có DO nên Phase 00 dùng SELECT riêng |
| DB operations đã đóng gói | 12 public RPC + trigger/helpers private | Gọi wrapper đúng credential; không triển khai grader/BKT Python hoặc client private |
| Frontend/backend/AI pipelines | Chưa có mã | Được thiết kế ở ARCHITECTURE.md, chưa tạo placeholder/module trong khảo sát |

## 8. Xác minh Phase 00 và trạng thái kiểm thử

| Kiểm tra/lệnh thực tế | Trạng thái | Ghi chú |
|---|---|---|
| Đọc AGENTS, README hiện có, docs, manifests, SQL/migration | PASS | Root README không tồn tại, đã ghi nhận |
| `rg --files --hidden` với loại trừ dependency/state | PASS | Không có frontend/backend/manifests Python |
| `git status --short --branch`, `git log -1 --format=...` | FAIL / hiện trạng | Không phải Git repo; không sửa tự động |
| `node --version`, `npm.cmd --version`, `git --version`, `python --version` | PASS | Version ở mục 3 |
| `npm.cmd ls --depth=0`, Python importlib.metadata | PASS | Chỉ kiểm tra cây cài đặt/metadata, không kiểm tra tương thích runtime |
| `docker info --format '{{.ServerVersion}}'` | FAIL / môi trường | Linux engine pipe không có |
| MCP get_project/list_migrations + SELECT catalog/quyền/count | PASS | Đúng project, 31 bảng, 12 RPC, 81+2 policy, bucket và vector |
| So thân 47 hàm với migration, constraints với snapshot | PASS | Chưa thấy drift trong phạm vi đối chiếu |
| Security Advisors read | PASS có WARN | Hai warning managed function như mục 6 |
| Kiểm thử chức năng DB/fixture/JWT/Auth HTTP/Storage HTTP | NOT RUN trong Phase 00 | Người dùng yêu cầu chỉ đọc |
| Frontend/backend lint/typecheck/build/API/E2E | NOT RUN | Chưa có cấu hình/ứng dụng |

Lịch sử từ tài liệu/evidence trước Phase 00: **42 nhóm test local PASS** và **19 nhóm hosted PASS**, dữ liệu fixture đã rollback. Đây là kết quả cũ đã đọc, **không phải test chạy lại ở Phase 00**. HTTP Auth/Storage, signed URL, concurrency đa kết nối và một số kịch bản hosted vẫn chưa được chứng minh bởi báo cáo đó.

Không chạy `npm run build:db`, `test:db`, `docs:db` ở Phase 00 vì chúng tạo/ghi artifact hoặc thực thi fixture; kiểm tra tài liệu mới bằng đọc nội dung, liên kết và đối chiếu số liệu. Không nhận lịch sử PASS là hoàn thành frontend/backend.

## 9. Bàn giao và điểm dừng

Đã có: bản kiểm kê current state, bảng trách nhiệm/tái sử dụng, kiến trúc frontend/backend, hợp đồng 12 RPC và luồng giao tiếp. Tiêu chí Phase 00 đạt; hai file bàn giao là ARCHITECTURE.md và IMPLEMENTATION_STATUS.md.

Bước kế tiếp **chỉ khi có nhiệm vụ mới**: thống nhất quản lý Git/môi trường, scaffold app, định nghĩa API/DTO và tích hợp Auth/`me` với database hiện có. Không tự khởi tạo phase tiếp theo, không thay quyền hoặc thêm migration để giải quyết các khoảng trống vừa nêu.

## 10. Phase 01 — Backend Foundation

**Trạng thái: HOÀN THÀNH.** Tài liệu chạy: [backend/README.md](../backend/README.md). Entry point: `backend/app/main.py`; `create_app` tách riêng trong factory để kiểm thử không đọc cấu hình thật. Root [README.md](../README.md) đã được bổ sung.

### 10.1 Phần đã xây dựng

| Hạng mục | Implementation |
|---|---|
| Cấu trúc backend | app/api/v1/routers, core, schemas, integrations, tests; chưa tạo module nghiệp vụ rỗng |
| Môi trường Python | Virtualenv backend/.venv, Python 3.13.14; không dùng package global để chạy app |
| Dependency | pyproject.toml pin FastAPI 0.168.0, Pydantic 2.14.4, pydantic-settings 2.16.4, HTTPX 0.29.0, Uvicorn 0.56.0 |
| Lockfile | requirements.txt (19 runtime packages) và requirements-dev.txt, transitive pin + SHA-256, pip-tools 7.7.0; runtime/dev versions đã đối chiếu khớp |
| Environment | backend/.env.example chỉ placeholder; .env local dùng modern publishable key, được ignore. Không có service_role/secret key trong foundation |
| Settings validation | Bắt buộc ref/URL/key; URL HTTPS phải khớp ref, timeout 0.1–10 giây, CORS origin cụ thể; startup fail khi config không hợp lệ |
| Supabase connection | HTTPX AsyncClient trong lifespan, timeout hữu hạn, đóng khi shutdown, không redirect/retry tự động; chưa có SDK Auth/user/admin gateway |
| API versioning | /api/v1; hiện chỉ health và health/ready |
| Pydantic | Settings, response/error models, request validation error handler; test-only payload route để kiểm tra 422, không đăng ký trong app thật |
| CORS | Origin allowlist, GET-only, không cookie credentials; expose X-Request-ID; preflight do Starlette xử lý |
| Logging | Application JSON/stdout, request ID, method/route template/status/duration; không log headers/query/body/key/upstream message. Uvicorn chạy --no-access-log |
| Lỗi tập trung | API JSON envelope error.code/message/details/request_id cho 404/405/422/503/500; không traceback/raw upstream body |
| Health | GET /api/v1/health: liveness 200 độc lập Supabase |
| Readiness | GET /api/v1/health/ready: GET Data API linh_vuc chỉ select=id, limit=1 bằng publishable key; 200 khi truy vấn hợp lệ, 503 khi dependency lỗi |
| Test foundation | Pytest + AnyIO/HTTPX ASGITransport và lifespan; MockTransport cho offline, opt-in live readiness |
| Quality | Ruff check/format, mypy strict với Pydantic plugin, pip check |

Readiness với `linh_vuc` rỗng vẫn PASS vì mục tiêu là kiểm tra kết nối/quyền SELECT, không yêu cầu seed dữ liệu. Probe không chứng minh đầy đủ Auth, Storage, RPC protected hoặc khả năng ghi database. Không có kiểm tra/đăng nhập JWT người dùng trong phase này.

### 10.2 Kiểm thử đã chạy thực tế

Các lệnh sau chạy từ `backend/`, dùng đúng virtualenv:

| Lệnh / kiểm tra | Kết quả cuối |
|---|---|
| `python -m venv backend/.venv` từ root; cài bằng pip --require-hashes | PASS; runtime và dev lock được tạo/cài thành công |
| `.venv/Scripts/python.exe -m pytest -q` | **37 PASS, 1 SKIP** (live opt-in); không còn warning collection/deprecation sau chuyển ASGITransport |
| `$env:RUN_LIVE_SUPABASE='1'; .venv/Scripts/python.exe -m pytest -q -m live` | **1 PASS, 37 deselected**; Supabase thật, chỉ đọc |
| `.venv/Scripts/python.exe -m ruff check app tests` | PASS |
| `.venv/Scripts/python.exe -m ruff format --check app tests` | PASS, 24 file đã format |
| `.venv/Scripts/python.exe -m mypy app` | PASS, 18 file nguồn |
| `.venv/Scripts/python.exe -m pip check` | PASS, no broken requirements |
| Đối chiếu runtime/dev lock | PASS, 19 runtime packages cùng version trong dev lock |
| Chạy Uvicorn thật trên 127.0.0.1:8000 | PASS, startup thành công; probe qua TCP/HTTP, không chỉ ASGI test |
| HTTP GET /api/v1/health | **200**, status ok, service e-learning-backend, version 0.1.0 |
| HTTP GET /api/v1/health/ready | **200**, status ready, checks.supabase ok, nối Supabase thật |
| HTTP GET với Origin localhost:5173 và request ID | PASS, CORS origin và X-Request-ID khớp |
| HTTP GET /not-found; POST /api/v1/health | **404 NOT_FOUND; 405 METHOD_NOT_ALLOWED**, error envelope chuẩn |
| HTTP OpenAPI | PASS, chỉ có 2 health endpoints; không có /me/courses/AI |
| Đọc lại Supabase qua MCP SELECT | PASS, vẫn 31 bảng/RLS, migration duy nhất 20261213125412; 0 Auth user, 0 khóa học, 0 lượt làm |

Offline tests bao gồm upstream 401/403/404/429/500/302, ConnectError/ReadTimeout, response JSON sai, sai target/config/CORS/timeout, liveness không gọi mạng, 404/405/422/500 an toàn, kiểm tra log không chứa dữ liệu sentinel nhạy cảm, CORS cho response lỗi, correlation ID, production tắt docs và lifespan đóng client. Tổng **38 test riêng biệt**: 37 offline và 1 live; không cộng test deselected/skip thành PASS.

Các lỗi lint/typecheck và cảnh báo test phát hiện trong quá trình thực hiện đã được sửa trước kết quả cuối: format file, kiểu headers Mapping, bật Pydantic mypy plugin, tránh TestClient deprecated của Starlette mới bằng ASGITransport/AnyIO hiện có. Không che warning bằng filter và không thêm HTTP library trùng chức năng.

### 10.3 File thay đổi

- Thêm `backend/app/`: factory/main, API v1/health, settings, errors, middleware/logging, DTO và Supabase read-only adapter.
- Thêm `backend/tests/`: fixtures, ASGI client helper, health/config/HTTP và live probe.
- Thêm `backend/pyproject.toml`, `requirements.txt`, `requirements-dev.txt`, `.env.example`, `backend/README.md`.
- Thêm root `README.md`; cập nhật `.gitignore` để ignore Python virtualenv/cache/build; cập nhật tài liệu trạng thái này.
- Có `.env` và `.venv` local để chạy thử, không đưa vào Git/tài liệu. Không thay root npm manifest/lockfile, SQL, migration, AGENTS.md hoặc kiến trúc Phase 00.

### 10.4 Giới hạn và bước kế tiếp

Git vẫn chưa khởi tạo nên không có branch/commit/diff Git để báo; không tự git init/commit/push. Docker engine không cần cho phase này. Chỉ kiểm chứng Windows/Python 3.13, không tuyên bố build/container/production đã kiểm thử.

NOT RUN: Auth HTTP/JWT người dùng, quyền nghiệp vụ theo role, Storage upload/signed URL, CRUD khóa học, LLM/embedding/BKT pipeline ngoài DB, concurrency DB và frontend/E2E. Không triển khai các phần này trong Phase 01. Điểm/BKT hiện hữu trong DB không bị sửa hoặc tính lại. Các cảnh báo managed RLS function và giới hạn global write lock ghi ở Phase 00 vẫn còn nguyên.

Backend đã chạy thật và health/readiness đều PASS. Lệnh chạy/dừng bằng Ctrl+C và demo Windows ở backend README. Chỉ dùng URL/modern publishable key của đúng project; không thêm backend service_role khi chưa có tác vụ/phân quyền cần thiết.

Sau kiểm thử HTTP, đã dừng Uvicorn bằng Ctrl+C; log xác nhận application shutdown complete và tiến trình kết thúc. Server không được để chạy ngầm sau bàn giao. Kiểm tra liên kết/code fence của README và status PASS; so giá trị key cấu hình thực với source/test/example/docs/lockfile không thấy key bị chép vào các file bàn giao. Chuỗi sb_secret_do_not_print_this trong test là sentinel để kiểm tra từ chối cấu hình, không phải credential. Hash schema/migration vẫn khớp baseline Phase 00.

**Điểm dừng:** Phase 01 kết thúc ở foundation. Chờ nhiệm vụ tiếp theo trước khi xây Auth, /me, frontend, nghiệp vụ hoặc thay database.

## 11. Phase 02 — Frontend Foundation

**Trạng thái: HOÀN THÀNH.** Hướng dẫn Windows, routes, design system và lệnh test tại [frontend/README.md](../frontend/README.md). Tên giao diện **Luma** là tên tạm; không thay tên Supabase project E-Learning.

### 11.1 Phần đã xây dựng

| Hạng mục | Implementation |
|---|---|
| Stack | React/ReactDOM 19.3.1, TypeScript 6.0.3 strict, Vite 8.4.2, Tailwind 4.3.5; Node 24.18.0/npm 11.16.0 |
| Quản lý package | frontend/package.json và package-lock.json riêng, version trực tiếp pin chính xác; không biến root database package thành frontend |
| Design system | Nền kem, xanh đậm #164d3f, chữ #202d29, accent sage/peach/lavender; token màu/ring/radius/spacing trong CSS, @theme inline kết nối Tailwind |
| Typography | Be Vietnam Pro self-host Latin/tiếng Việt qua Fontsource, 400/500/600/700; không gọi Google Fonts runtime |
| Primitives | Button/CVA/Radix Slot, Badge, Card, Skeleton, Sheet/Radix Dialog theo quy ước shadcn/ui; components.json + alias @/; Sonner toast |
| Layout public | Header, nav, menu mobile, footer, skip link và vùng main; landing với minh họa SVG/CSS trang trí |
| Layout dashboard | Sidebar, header/breadcrumb, footer, menu mobile; avatar generic chưa đăng nhập; nhãn bản xem trước rõ ràng |
| Routing | React Router, 12 route cụ thể + fallback 404; active nav, title trang, focus/scroll khi điều hướng, deep link/trailing slash |
| API client | GET fetch tới FastAPI /api/v1; URL validation, runtime type guard, timeout 8s, hủy/cleanup request, lỗi an toàn; không cookie/token/Supabase key |
| Trạng thái dùng chung | EmptyState, ErrorState/retry, LoadingState/skeleton, FrameNotice, ErrorBoundary; toast từ kết quả kiểm tra lại thật |
| Kết nối thật | /trang-thai gọi health và health/ready, chỉ báo thành công nếu cả hai hợp đồng hợp lệ; không polling liên tục |
| Responsive/a11y | Desktop/tablet/mobile, menu dialog có focus trap/Escape/focus return, focus-visible, reduced motion, kiểm tra contrast và semantic ARIA |
| Tài liệu | README root cập nhật, frontend README và .env.example chỉ public API URL; status Phase 02 |

TypeScript 7.0.2 ban đầu xung đột peer range của typescript-eslint 8.75.0 (`>=4.8.4 <6.1.0`); đã chọn **6.0.3 tương thích**, không dùng --force/--legacy-peer-deps. TypeScript strict không dùng any cho dữ liệu API chưa được validate.

### 11.2 Trang đã có và giới hạn dữ liệu

Public: `/`, `/khoa-hoc`, `/lo-trinh`, `/ve-luma`, `/trang-thai`. Dashboard preview: `/hoc-tap`, `/hoc-tap/khoa-hoc`, `/hoc-tap/nang-luc`, `/hoc-tap/lo-trinh`, `/hoc-tap/goi-y`, `/giang-day`, `/quan-tri`. Đường dẫn khác là trang 404 có link về trang chủ.

Tất cả trang nghiệp vụ đều có nhãn Trang khung/Bản xem trước và giải thích chưa kết nối. Không có khóa học giả, số học viên/đánh giá/điểm/tiến độ giả, biểu đồ năng lực mô phỏng hoặc session hardcode. Menu Admin/Giảng viên chỉ xem bố cục, không thể hiện quyền truy cập đã được triển khai. Số 01–03 là thứ tự giới thiệu trải nghiệm; sổ tay/vòng tròn là hình trang trí, không phải dữ liệu học tập. Không fetch endpoint khóa học chưa có hoặc gọi Supabase trực tiếp để lấp dữ liệu.

Health fixtures chỉ dùng trong Vitest/Playwright test để kiểm tra lỗi/retry, được ghi rõ trong code và README; test CORS/health thật không mock. Ngoài trang trạng thái, giao diện chưa thực hiện request nghiệp vụ.

Đã tham khảo trực tiếp https://learningvn.com/ bằng Chromium: điều hướng khám phá, nhóm nội dung và dẫn hướng hành trình học. Không sao chép logo, tên thương hiệu, ảnh, CSS, course copy, khóa học hoặc số liệu của trang tham khảo; không thêm thương mại/chứng chỉ/đăng nhập ngoài phạm vi.

### 11.3 Kết quả kiểm tra Phase 02

Từ `frontend/`, trừ dòng ghi rõ kiểm tra backend:

| Lệnh / kiểm tra | Kết quả cuối |
|---|---|
| npm install --save-exact, cài dev dependencies đã pin | PASS; lockfile tạo thành công, npm audit lúc cài báo 0 vulnerability |
| `npm.cmd run lint` | PASS, ESLint |
| `npm.cmd run typecheck` | PASS, tsc -b strict |
| `npm.cmd run format:check` | PASS, Prettier |
| `npm.cmd test` | **18 PASS**, Vitest API client/contracts |
| `npm.cmd run build` | PASS, TypeScript + Vite production output dist/ |
| `npx.cmd playwright install chromium` | PASS, cài browser kiểm thử local |
| `npm.cmd run dev` + backend Uvicorn Phase 01 | PASS, frontend 127.0.0.1:5173, backend 127.0.0.1:8000 |
| `npm.cmd run test:e2e` | **12 PASS**, Chromium; không có test bị skip ở lần chạy cuối |
| Kết nối trực tiếp trình duyệt → FastAPI | PASS, health/readiness HTTP 200, đúng body; qua CORS thật giữa 5173 và 8000 |
| Responsive | PASS trong E2E ở 390/768/1440px, không tràn ngang trên các route đại diện |
| Mobile navigation | PASS mở/đóng, Escape, trả focus, chọn route và đóng menu; cả public/dashboard |
| Loading/error/retry/toast | PASS, lỗi upstream không bị phản chiếu raw body ra UI |
| Routes/title/404 | PASS, gồm reload deep link với trailing slash |
| Accessibility tự động | PASS: axe WCAG A/AA, không violation trong phạm vi 6 trang đại diện tại 390/1440px |
| Quan sát ảnh chụp | Đã xem landing desktop/mobile và dashboard desktop/mobile; kiểm tra runtime không có pageerror trong lượt chụp |

Đã sửa các lỗi phát hiện trước kết quả cuối: cập nhật probe effect để không setState đồng bộ trong effect, cleanup/race request, sửa title/trang khi URL có dấu `/` cuối, tăng tương phản nhãn phụ/sidebar và bổ sung role hợp lệ cho avatar. Kiểm tra axe không thay thế audit WCAG đầy đủ hoặc test screen reader thủ công. Công cụ Playwright có warning NO_COLOR/FORCE_COLOR do môi trường console; không phải warning ứng dụng hay lỗi test, không che test fail.

Production build hiện có main JS khoảng **401.70 kB (gzip 125.86 kB)**, CSS khoảng **33.31 kB (gzip 8.07 kB)**, trang trạng thái lazy chunk khoảng 6.28 kB; font self-host tách thành asset. Đây là kích thước build thực, chưa phải đo Core Web Vitals/Lighthouse hay SLA. Không tuyên bố hiệu năng ở tải production.

### 11.4 Thay đổi file và môi trường

- Thêm `frontend/`: entry/index/favicon, app/layout/router, feature public/dashboard/system, shared API/components, style tokens, config Vite/TypeScript/ESLint/Prettier/shadcn, Vitest/Playwright/axe tests, package/lockfile, .env.example và README.
- Cập nhật root README và .gitignore (ignore playwright-report/test-results); cập nhật tài liệu trạng thái này.
- Không thay backend, AGENTS.md, kiến trúc Phase 00, SQL, migration, root package.json/package-lock.json. Không gọi công cụ ghi Supabase hoặc chạy fixture DB trong Phase 02.
- Test artifacts/screenshots/trace, node_modules và dist được ignore. Frontend không cần .env thật ở máy hiện tại vì API URL local có default hợp lệ; không copy backend key sang frontend.
- CORS backend có sẵn cho 5173 nên không sửa backend. Preview build ở 4173 muốn nối API cần cấu hình origin tương ứng có chủ đích; chưa kiểm tra API/CORS ở preview 4173.

### 11.5 Giới hạn và điểm dừng

NOT RUN/ngoài phạm vi: Auth/JWT/role guards, dữ liệu thật của khóa học/đăng ký/năng lực, thao tác quản trị, pipeline AI, Storage HTTP, Firefox/Safari, screen reader audit, production deploy và test tải. Không coi việc mở dashboard/giảng viên/quản trị là đã có authentication hoặc authorization. DB tiếp tục là nguồn duy nhất cho chấm điểm/BKT ở các phase sau.

Git vẫn chưa được khởi tạo, không có branch/commit/clean-dirty để báo; không tự init/commit/push. Lệnh chạy Windows và cách mở UI/health ở frontend README. Sau xác minh, dừng các server dev thử nghiệm, không để chạy ngầm sau bàn giao.

**Điểm dừng: hoàn thành Phase 02, chờ nhiệm vụ mới.** Chưa triển khai Auth, nghiệp vụ/AI, frontend gọi Supabase trực tiếp hoặc thay đổi schema.

## 12. Phase 03 — Authentication and Authorization

**Trạng thái: đã xây dựng và kiểm thử tự động; chưa nghiệm thu toàn phase vì thiếu kiểm chứng email/Auth hosted bằng tài khoản có hộp thư nhận được.** Không đánh dấu luồng thật hoàn thành từ kết quả mock. Không chuyển sang Phase 04. Hợp đồng, cấu hình và hướng dẫn demo tại [AUTHENTICATION.md](AUTHENTICATION.md).

### 12.1 Phạm vi đã triển khai

| Hạng mục | Kết quả |
|---|---|
| Đăng ký | Supabase JS signUp email/password, chỉ gửi metadata ho_ten; trigger DB cấp HOC_VIEN, không tạo bảng tài khoản |
| Đăng nhập / đăng xuất | signInWithPassword / signOut; thông báo tiếng Việt; xóa phiên và trở về đăng nhập |
| Khôi phục phiên | SDK persist/auto-refresh, getSession + auth events; backend xác minh lại, không tin session client làm căn cứ quyền |
| Quên / đặt lại mật khẩu | Gửi recovery email, PKCE callback, updateUser password rồi logout; cần cấu hình email/redirect hợp lệ |
| Hồ sơ | GET/PATCH /api/v1/me, chỉ bản thân; whitelist họ tên, trình độ, mục tiêu, giới thiệu; cấm ID/email/role/status/password |
| JWT | PyJWT[crypto] ES256/RS256, JWKS cache, signature/issuer/audience/expiry/iat/UUID sub, online Auth user check |
| Phân quyền | DB nguoi_dung/vai_tro mỗi request; dependency require_roles, ba endpoint scope learning/teaching/administration |
| Frontend guards | /hoc-tap/* chỉ học viên, /giang-day chỉ giảng viên, /quan-tri chỉ Admin; /ho-so cả ba; anonymous → login, sai role → trang từ chối |
| Khóa tài khoản | Backend 403 ACCOUNT_LOCKED; frontend đọc lại khi token/focus đổi; RLS hiện hữu chặn ghi trực tiếp |
| Bảo mật | Không dùng service_role hoặc lưu mật khẩu; user JWT qua HTTPX tới RPC/RLS, không ghi token vào log; return path có allowlist |

Thư viện thêm: frontend @supabase/supabase-js 2.120.0; backend PyJWT[crypto] 2.15.1. Runtime/dev lock Python được compile lại có hash và cài thành công; npm giữ package-lock riêng. CORS mở thêm PATCH có chủ đích. Trang học tập vẫn có nhãn trang khung, không thêm dữ liệu khóa học giả hoặc nghiệp vụ/AI. Không sửa grader/BKT hay trigger tạo hồ sơ.

### 12.2 Database và migration

- Đã kiểm tra đúng project **E-Learning / derkuplzvtyulpobwyew**. Trước Phase 03 có 31 bảng/RLS, 0 Auth user và thiếu API đọc role/status của chính mình do column grants hiện hữu.
- Người dùng đã cho phép áp dụng RPC hồ sơ sau review file và local test. Migration CLI tạo ban đầu `20261213142326_ho_so_cua_toi.sql`; MCP ghi version **20261213142705**, local đã đổi tên khớp remote: `supabase/migrations/20261213142705_ho_so_cua_toi.sql`.
- Đã áp dụng và xác minh `public.ho_so_cua_toi()` invoker + `private.ho_so_cua_toi()` definer: search_path rỗng, không tham số, chỉ auth.uid() của người gọi, EXECUTE chỉ authenticated (ngoài owner). Anon/PUBLIC/service_role không được cấp EXECUTE.
- Không thêm bảng/cột, không thay policy/RLS/grant ghi, không mở SELECT toàn bộ profile. Sau kiểm thử hosted: **31 bảng, 31 RLS, 0 Auth user, 0 hồ sơ**; fixture rollback hoàn toàn.
- Giữ nguyên baseline migration và SQL khởi tạo SHA-256 `9421D7CDB38964B4A128F313D225D7A5E313A4BF9B72C69A92485126253E1761`. Môi trường mới phải áp dụng **đủ hai migration theo thứ tự**; file khởi tạo/builder chỉ chứa baseline, thiếu RPC mới nếu chạy riêng.

### 12.3 Kết quả kiểm thử

Các lệnh chạy từ thư mục tương ứng, Windows/PowerShell:

| Kiểm tra / lệnh | Kết quả |
|---|---|
| Backend `.venv/Scripts/python.exe -m pytest -q` | **60 PASS, 1 SKIP** live opt-in; gồm 23 test Auth mới, không tính SKIP thành PASS |
| Backend `$env:RUN_LIVE_SUPABASE='1'; .venv/Scripts/python.exe -m pytest -q -m live` | **1 PASS, 60 deselected**, health Supabase thật |
| Backend ruff check / ruff format --check / mypy app / pip check | PASS; 29 file format, 22 file nguồn typed; dependency không xung đột |
| Frontend `npm.cmd test` | **28 PASS**, contracts, API error handling, redirect allowlist |
| Frontend lint / typecheck / format:check | PASS |
| Frontend `npm.cmd run build` | PASS; warning chunk JS >500 kB, không che/tăng ngưỡng warning |
| Frontend `npm.cmd run test:e2e` | **26 PASS**, Chromium; 14 Auth và 12 foundation; Auth/profile transport được mock, health/CORS thật không mock |
| Root `node tests/auth-profile.test.mjs` | PASS: own profile, default student, chống nâng quyền, locked status, isolation, anon deny; PGlite local |
| Hosted `supabase/tests-auth-profile-hosted.sql` qua MCP | PASS: trigger mặc định học viên bỏ qua role metadata, profile bản thân, ba role hiện tại, update whitelist, cấm nâng quyền, RLS khóa tài khoản, cô lập người dùng, anon denied; tất cả rollback |
| Uvicorn thật + frontend Vite thật | PASS khởi động; GET /health và /health/ready 200; browser gọi FastAPI qua CORS thật |
| TCP GET /me, /auth/access/administration không token | 401 UNAUTHENTICATED |
| TCP JWT giả ký ES256 với kid hosted thật | 401, backend lấy JWKS hosted và từ chối chữ ký giả |
| TCP CORS preflight PATCH /me với Authorization | 200, allow-methods GET/PATCH |
| Auth settings + JWKS hosted bằng HTTP | 200; email bật, signup bật, confirmation bắt buộc; khóa ES256 |
| RPC profile không JWT qua Data API thật | 401 / PostgreSQL 42501, anon không có EXECUTE |
| Đăng ký email reserved example.com qua Auth HTTP | Bị từ chối HTTP 400; API-version mới trả email_address_invalid; 0 tài khoản được tạo. Chỉ xác minh case lỗi, không PASS đăng ký thành công |
| Auth email thật: signup → confirm → login → logout; recovery email → reset | **NOT RUN**: chưa có hộp thư kiểm thử có thể xác nhận, chưa xác minh redirect allowlist/SMTP hosted |
| JWT hosted người dùng thật / ba vai trò qua HTTP | **NOT RUN**: chưa có user đã xác nhận; role matrix API dùng JWT ký test + mock upstream; role DB thật kiểm tra trong rollback riêng |

API tests thực sự kiểm tra chữ ký JWT bằng khóa EC sinh trong RAM; gồm token hết hạn/sai issuer/audience/role/sub, forged signature, 3×3 role matrix, metadata giả Admin không có tác dụng, trạng thái khóa thay đổi giữa request, profile chéo người dùng bị từ chối, field nhạy cảm bị 422 và lỗi upstream 503 an toàn. Browser tests kiểm tra đăng ký/xác nhận mật khẩu, login sai, restore/reload/refresh phiên hết hạn, logout, profile, ba dashboard, role deny, khóa sau login, retry lỗi hồ sơ, PKCE confirmation/recovery và code hết hạn.

Responsive/a11y: giữ 390/768/1440px foundation; kiểm tra auth forms/profile ở 390/1440px, axe WCAG A/AA không violation trong phạm vi test. Không coi đây là audit WCAG hoặc test mọi browser. Đã sửa lỗi phát hiện: ổn định đích logout giữa guard/navigation, reset state form khi chuyển route Auth, PKCE fixture phải tạo verifier như flow thật, xử lý startup/profile errors và cleanup StrictMode.

Build cuối: main JS **645.60 kB, gzip 189.98 kB**, CSS **36.46 kB, gzip 8.71 kB**. Cảnh báo kích thước chunk còn tồn tại sau thêm SDK/Auth; chưa đo Web Vitals/tải production. Warning NO_COLOR/FORCE_COLOR của runner không phải lỗi ứng dụng.

### 12.4 File và cấu hình thay đổi

- Backend: thêm app/integrations/auth.py, app/api/auth_dependencies.py, app/api/v1/routers/auth.py, app/schemas/auth.py, tests/test_auth.py; cập nhật factory/router/errors/CORS/test routes, pyproject và hai lockfile, README.
- Frontend: thêm features/auth/ (SDK/provider/context/guards/pages/account actions/contracts/tests); cập nhật routing/layouts/CTAs/frame notices/styles/API client/env types/example, README; cập nhật npm manifest/lockfile và browser tests/fixtures.
- Database: một migration RPC được duyệt, tests/auth-profile.test.mjs và supabase/tests-auth-profile-hosted.sql; cập nhật DATABASE_CHANGELOG.md. Không chỉnh SQL/baseline migration, không tạo account/role bảng mới.
- Tài liệu: thêm AUTHENTICATION.md, cập nhật root README, backend/frontend README, kiến trúc có liên kết bổ sung Phase 03 và tài liệu trạng thái này.
- .env local đã cấu hình để chạy, chỉ URL và publishable key; không chép key vào source/docs/example/log. Artifacts/node_modules/.venv/dist được ignore. Git vẫn chưa khởi tạo, không có diff/branch/commit để báo, không tự init/commit/push.

### 12.5 Giới hạn và điểm dừng

Chưa kết luận SMTP hỏng: email reserved bị Auth từ chối không nói lên khả năng gửi tới email thật. Cần quản trị viên xác nhận email provider và hai redirect /xac-thuc/callback, /dat-lai-mat-khau trên đúng origin, rồi nghiệm thu với hộp thư kiểm thử. Không tự tắt confirmation hoặc tạo tài khoản Admin/Giảng viên production để vượt bước này.

Logout xóa phiên client/refresh qua SDK; access JWT có thể còn hạn đến expiry. Chưa có kiểm tra auth.sessions/revocation tức thời. Backend kiểm tra Auth user còn tồn tại và role/status hiện tại, RLS vẫn chặn tài khoản bị khóa. SPA dùng localStorage theo cơ chế SDK; chưa có BFF/HttpOnly cookie. Khóa JWT legacy HS256 không được hỗ trợ, phù hợp JWKS ES256 hiện tại.

Security Advisors vẫn có hai WARN cũ về managed public.rls_auto_enable() cho anon/authenticated, không phát sinh finding trên RPC hồ sơ mới; không sửa ACL managed ngoài phạm vi. Xem [anon lint](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) và [authenticated lint](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

**Điểm dừng:** bàn giao Phase 03 với code và test tự động đã PASS, giữ trạng thái chưa nghiệm thu Auth hosted qua email. Chưa xây quản lý khóa học hoặc AI; chấm điểm/BKT tiếp tục ở database hiện hữu. Không deploy ứng dụng production.

Đã quan sát ảnh đăng nhập desktop/đăng ký mobile, không có pageerror trong lượt chụp; ảnh nằm trong artifacts được ignore. Kiểm tra link nội bộ/code fence tài liệu PASS, đối chiếu publishable key thực không thấy bị chép vào source/tests/docs. Sau kiểm thử đã dừng Vite/Uvicorn và xác minh cổng 5173/8000 đóng; không để server dev chạy ngầm.

## 13. Phase 04 — Admin User and Category Management

**Trạng thái: HOÀN THÀNH Phase 04.** API/UI, test tự động và DB hosted PASS; Admin thật được cấp sau khi người dùng xác nhận đúng UUID và cho phép. GET Admin và CRUD lĩnh vực/thẻ qua Auth thật PASS, có phản hồi thao tác của người dùng và HTTP log đối chiếu. Phạm vi role-change/lock/error dùng API tests + DB hosted rollback, chưa có JWT hosted riêng cho đủ ba vai trò. Hợp đồng/cách demo tại [ADMIN_MANAGEMENT.md](ADMIN_MANAGEMENT.md).

### 13.1 Khảo sát và quyết định

Đã đọc AGENTS.md, kiến trúc, tiến độ Phase 00–03, Auth docs, thiết kế/ERD/changelog database, migration và mã backend/frontend liên quan. Git vẫn báo `fatal: not a git repository`; không init/commit/push hoặc ghi đè các phase trước. Dùng hai skill Supabase và supabase-postgres-best-practices trong .agents/skills, đọc changelog/docs Supabase hiện hành trước khi bổ sung RPC/quyền.

MCP xác minh project **E-Learning / derkuplzvtyulpobwyew**, ACTIVE_HEALTHY, PostgreSQL 17.12.0.002. Trước triển khai: 31 bảng, 2 migration, 0 user/Auth/Admin, 0 lĩnh vực/thẻ. Đã kiểm tra cột, FK/UNIQUE, trigger/ACL/RLS/RPC: chưa có RPC Admin; column grants không cho đọc email/role/status hoặc ghi role/status dù profile SELECT policy cho Admin; lĩnh vực/thẻ đã có DML/RLS thích hợp. Không dùng service_role để lách giới hạn hoặc mở rộng GRANT toàn bảng.

### 13.2 Chức năng và API

| Module | Đã xây dựng |
|---|---|
| Người dùng | Danh sách, tìm họ tên/email, lọc vai trò/trạng thái, phân trang, chi tiết, đổi role, khóa/mở khóa, thống kê ba vai trò |
| Bảo vệ quyền | Backend require_roles(ADMIN), DB kiểm tra lại role hoạt động, từ chối tự đổi quyền/khóa mình, optimistic expected_role/expected_status chống ghi đè quyền cũ |
| Admin cuối cùng | Trigger bảo vệ Admin HOAT_DONG cuối cùng khi UPDATE/DELETE, gồm cập nhật nhiều hàng; dùng write lock READ COMMITTED đã có |
| Lĩnh vực | Danh sách/tìm/phân trang, thêm/sửa tên và mô tả, xác nhận xóa chưa tham chiếu; thông báo khi khóa học hoặc sở thích đang sử dụng |
| Thẻ | Danh sách/tìm/phân trang, thêm/sửa tên, xác nhận xóa; giữ FK/UNIQUE và quyền thẻ hiện hữu |
| Giao diện | Dashboard/design system hiện hữu, sidebar Admin, tiếng Việt, responsive, modal, loading/error/retry/empty/toast; dữ liệu từ API thật |

13 thao tác mới dưới `/api/v1/admin`:

- GET `/users`, `/users/statistics`, `/users/{user_id}`, `/roles`.
- PATCH `/users/{user_id}`.
- GET/POST `/fields` và `/tags`.
- PATCH/DELETE `/fields/{category_id}` và `/tags/{category_id}`.

Không thêm API tạo/xóa tài khoản, sửa email/password, sửa danh mục vai_tro hoặc nghiệp vụ khóa học. JSON DTO tiếng Anh ánh xạ tên DB, extra=forbid; giới hạn search 200, page_size 100, tên 120 và mô tả 2.000; query params URL-encode, không nội suy SQL. CORS thêm POST/DELETE có chủ đích, vẫn allowlist origin và không cookie. Không dependency ứng dụng mới.

Routes: `/quan-tri`, `/quan-tri/nguoi-dung`, `/quan-tri/nguoi-dung/:userId`, `/quan-tri/linh-vuc`, `/quan-tri/the`. Học viên/giảng viên bị guard chuyển trang từ chối, backend/RPC vẫn thực thi quyền độc lập. Không hardcode user/danh mục hoặc số thống kê trong source ứng dụng; fixtures chỉ ở tests/ và không được import bởi app.

### 13.3 Migration đã được phép và áp dụng

CLI tạo file review `20261213145759_quan_tri_nguoi_dung.sql`. Sau local test 33 kiểm tra PASS, đã hỏi theo AGENTS.md và người dùng trả lời **“Cho phép áp dụng migration Phase 04”**. MCP áp dụng thành công, ghi version **20261213150144**; local rename khớp remote thành `supabase/migrations/20261213150144_quan_tri_nguoi_dung.sql`, nội dung không đổi. Không áp dụng lần hai.

Migration thêm bốn RPC public invoker và bốn hàm private definer `quan_tri_danh_sach_nguoi_dung`, `quan_tri_chi_tiet_nguoi_dung`, `quan_tri_thong_ke_nguoi_dung`, `quan_tri_cap_nhat_nguoi_dung`; các hàm private kiểm tra Admin, search_path rỗng, chỉ authenticated được EXECUTE (ngoài owner). Trigger `bao_ve_admin_cuoi` không được grant EXECUTE cho client. Không thêm bảng/cột, không sửa dữ liệu đang có, không đổi table/column grants hoặc policies, không nới RLS.

History đã xác minh: baseline 20261213125412, RPC hồ sơ 20261213142705, Admin 20261213150144. Vẫn **31 bảng / 31 RLS**. Schema khởi tạo và baseline migration giữ hash cũ; môi trường mới phải áp dụng đầy đủ migration theo thứ tự, không chỉ chạy file baseline/builder. Chấm điểm/BKT, Storage và pgvector giữ nguyên.

Sau migration, người dùng đăng ký/xác nhận tài khoản thật. Đã kiểm tra duy nhất một Auth user/hồ sơ HOC_VIEN hoạt động, chuẩn bị script dữ liệu một lần `supabase/operations/bootstrap_first_admin.sql`, kiểm thử local và xin xác nhận đúng UUID. Người dùng trả lời **“Đúng tài khoản của tôi, cho phép cấp ADMIN”**; đã chạy script trên đúng project và SELECT xác minh ADMIN/HOAT_DONG/email_confirmed=true. Đây là thao tác dữ liệu được phép, không có DDL hoặc migration schema bổ sung, không tự tạo user/mật khẩu mặc định.

### 13.4 Kiểm thử đã chạy

| Lệnh / kiểm tra | Kết quả |
|---|---|
| Backend `.venv/Scripts/python.exe -m pytest -q` | **116 PASS, 1 SKIP** live opt-in; 56 test mới Phase 04 |
| Backend ruff check / format --check / mypy app / pip check | PASS; 34 file format, 26 file nguồn typed; dependency không lỗi |
| Frontend `npm.cmd test` | **38 PASS**, thêm contracts Admin/query encoding/error whitelist |
| Frontend lint / typecheck / format:check | PASS sau format cuối |
| Frontend `npm.cmd run build` | PASS; main JS 668.76 kB (gzip 195.87 kB), CSS 42.55 kB (gzip 9.84 kB); warning chunk >500 kB còn nguyên |
| Frontend `npm.cmd run test:e2e` | **37 PASS**, Chromium: 11 Admin + 26 Auth/foundation; phần Auth/Admin dùng fixture transport có nhãn |
| Responsive/axe Admin | PASS trên 390/768/1440px, 5 routes và modal; không tràn ngang trong phạm vi test, đã quan sát ảnh danh sách desktop/mobile fixture |
| Root `node tests/admin-management.test.mjs` | **33 kiểm tra PASS**, PGlite chạy đủ 3 migration; không phải concurrency nhiều session |
| Hosted `supabase/tests-admin-hosted.sql` qua MCP | **PASS**, bao gồm last_admin PASS; Auth fixtures rollback, auth_users_after=0 tại lần chạy |
| Catalog/ACL live sau migration | PASS: đúng RPC/security mode/search_path/EXECUTE, không có GRANT bảng hay RLS bị mở |
| Public PostgREST đọc lĩnh vực vượt trang trên Supabase | Xác nhận 416/PGRST103 và Content-Range */0; backend có regression tests chuyển thành trang rỗng total=0 |
| Browser → health/readiness FastAPI thật | PASS trong test CORS không mock; axe test tách health fixture để không lệ thuộc upstream |
| Admin qua user JWT hosted thật | **PASS**: /me, /admin/users/statistics, /admin/users, /admin/fields, /admin/tags đều 200 từ phiên thật người dùng sau bootstrap |
| CRUD lĩnh vực/thẻ qua UI + JWT hosted thật | **PASS**, người dùng xác nhận “Thêm, sửa và xóa đều thành công”; log từng module POST 201, PATCH 200, DELETE 200; SELECT sau đó xác nhận 0 lĩnh vực, 0 thẻ thử |
| TCP 13 thao tác Admin không JWT | **PASS**: cả 13 trả 401; CORS POST/PATCH/DELETE preflight 200 từ origin được phép |
| Root `node tests/bootstrap-admin.test.mjs` | PASS: target thiếu/chưa xác nhận/bị khóa bị từ chối; cấp đúng tài khoản xác nhận; chạy lại không thay đổi thêm |

Backend test tất cả 13 thao tác với học viên/giảng viên/locked Admin (39 case), thêm anonymous denial; danh sách/filter/page/stats/roles/detail, role/lock/unlock, truyền đúng JWT người gọi, validation, lỗi SQLSTATE an toàn, thiếu migration, lỗi schema upstream và trang vượt dữ liệu. Frontend test tìm/lọc/phân trang, chi tiết/thay quyền và hủy/xác nhận, khóa/mở khóa, self-disabled, stale/last-admin errors, CRUD field/tag, trùng tên/tham chiếu, loading/retry/not found, role guards và a11y.

Hosted role test thực sự dùng authenticated/anon, không chỉ owner/service_role; owner chỉ dựng fixture và kiểm thử trigger cho cập nhật trực tiếp. Có trigger signup cấp HOC_VIEN bỏ qua metadata, đổi role hợp lệ, stale/self deny, khóa/mở khóa, sai quyền, FK/UNIQUE, từ chối đổi vai trò có khóa học và bảo vệ Admin cuối cùng qua demote/lock/delete/bulk. Tất cả ghi nằm trong subtransaction rollback; không để tài khoản hoặc danh mục fixture.

Các lỗi kiểm thử đã sửa: locator select dùng accessible role đúng; tách dependency health thật khỏi axe để tránh timeout mạng; xử lý PostgREST 416 thực tế; không coi thuộc tính prototype là mã lỗi whitelist. Không che test fail bằng skip/retry hoặc tăng warning threshold. Hai warning console NO_COLOR/FORCE_COLOR không phải lỗi ứng dụng. Các kết quả cuối bên trên không cộng test deselected/SKIP thành PASS.

### 13.5 File thay đổi

- Backend mới: schemas/admin.py, repositories/__init__.py + admin.py, api/v1/routers/admin.py, tests/test_admin.py. Sửa router/factory(CORS)/errors và test health/OpenAPI/CORS; cập nhật README. Tái sử dụng auth_dependencies/auth gateway, không viết lại Auth.
- Frontend mới: features/administration/{contracts,data,components,users,categories} và contract tests, shared/components/ui/modal.tsx, tests/admin.spec.ts, tests/fixtures/admin.ts. Sửa routing/navigation/layouts, return path Admin, API client/tests, CSS, Auth fixture và foundation axe tests; cập nhật README. Không thêm package/runtime dependency.
- Database: migration 20261213150144, supabase/tests-admin-hosted.sql, tests/admin-management.test.mjs; cập nhật DATABASE_CHANGELOG.md. Không sửa baseline/SQL nguồn, table schema hoặc policies.
- Vận hành: supabase/operations/bootstrap_first_admin.sql, tests/bootstrap-admin.test.mjs; cập nhật role đúng một tài khoản do người dùng xác nhận và cho phép, không thêm migration/DDL cho thao tác dữ liệu này.
- Docs: thêm ADMIN_MANAGEMENT.md; cập nhật ARCHITECTURE.md, IMPLEMENTATION_STATUS.md và root/backend/frontend README.

### 13.6 Còn tồn tại và điểm dừng

Đã xác minh đúng tài khoản email được xác nhận và người dùng cho phép cấp Admin bằng script review. Thực thi và SELECT lại xác nhận ADMIN/HOAT_DONG/email_confirmed=true; Auth thật đã chạy /me và các GET Admin thành công. Không lưu email/password/token vào script hoặc báo cáo. Chỉ cập nhật một tài khoản, không tạo user mặc định hoặc bootstrap RPC. Chưa kết luận recovery/logout Phase 03 hoặc user JWT thật cho cả ba vai trò đã hoàn thành; quyền sai vai trò/khóa vẫn có test API và DB rollback riêng.

Từng có một readiness 503 do ConnectTimeout với timeout cấu hình 3 giây; probe trực tiếp và readiness sau đó đều 200 (Supabase 1,18 giây trong lượt đo). Giữ lỗi mạng hiển thị/retry đúng, không đổi timeout hoặc che 503 để ép PASS. Không có lỗi migration/constraint tồn đọng trong kết quả cuối.

Không hỗ trợ đổi vai trò khi làm sai các quan hệ nghiệp vụ hiện hữu; UI/API báo ROLE_IN_USE, không xóa/chuyển dữ liệu để ép thay. Không có audit trail bền vững cho đổi quyền ngoài request log. Giới hạn throughput global write lock, chưa test stress đa kết nối hoặc đo Web Vitals; SPA token storage/logout còn theo giới hạn Phase 03. Hai WARN managed public.rls_auto_enable() vẫn tồn tại, không có finding mới trên RPC Admin: [anon lint](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [authenticated lint](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

Chỉ tiếp tục nghiệm thu Phase 04. Không triển khai Phase 05, quản lý nội dung khóa học hay AI. Chưa deploy ứng dụng production, chưa commit/push.

**Điểm dừng cuối:** Phase 04 hoàn thành, không chuyển phase tiếp theo. Trạng thái live sau nghiệm thu: **1 Auth user / 1 hồ sơ / 1 Admin hoạt động, 0 lĩnh vực/thẻ thử, 31 bảng và 31 RLS**. Dữ liệu kiểm thử DB rollback và các danh mục thử qua UI đã dọn xong; giữ nguyên tài khoản Admin được người dùng yêu cầu. Đã đối chiếu không có publishable key thực bị chép vào source/docs/tests; baseline hash giữ nguyên; link và code fence tài liệu hợp lệ. Giữ Vite 127.0.0.1:5173 và Uvicorn 127.0.0.1:8000 chạy local để người dùng đang đăng nhập xem lại; dừng bằng Ctrl+C ở tiến trình tương ứng khi không còn cần.

## 14. Phase 05 — Instructor Course Management

**Trạng thái: Hoàn thành Phase 05 trong phạm vi quản lý metadata/trạng thái khóa học.** API/UI và migration đã triển khai, test tự động/DB hosted PASS; người dùng xác nhận thao tác thật thành công. Đã đối chiếu độc lập log tạo/đọc khóa học và dữ liệu Supabase, tách rõ các kiểm tra qua fixture. Đã xác minh có thêm một tài khoản GIANG_VIEN xác nhận email, giữ Admin hoạt động. Hướng dẫn/hợp đồng đầy đủ tại [INSTRUCTOR_COURSES.md](INSTRUCTOR_COURSES.md).

### 14.1 Khảo sát và phạm vi

Đã đọc AGENTS.md, README, kiến trúc, tiến độ, thiết kế/ERD/migration và code Auth/Admin/shared liên quan. Git vẫn chưa khởi tạo (`fatal: not a git repository`), không init/commit/push. Dùng skill Supabase/PostgreSQL và docs/changelog hiện hành. Project xác minh E-Learning / derkuplzvtyulpobwyew ACTIVE_HEALTHY, PostgreSQL 17.12, trước phase có 3 migration và 31 bảng bật RLS.

Preflight SELECT cột/constraint/FK/grants/policy/trigger/bucket: khoa_hoc có owner/lĩnh vực/title/description/level/cover/status/ngay_tao; N:N khoa_hoc_the; cấp độ CO_BAN/TRUNG_CAP/NANG_CAO, trạng thái NHAP/DA_XUAT_BAN/AN. RLS đã giới hạn mutation owner/Admin và tài khoản hoạt động, nhưng trigger chung khóa mọi FK nên chưa đổi được linh_vuc_id; chưa có RPC lưu khóa học/thẻ nguyên tử hoặc minimum-content rule xuất bản khóa học. Các ràng buộc xuất bản sẵn có chỉ dành cho bài kiểm tra.

Ban đầu chưa có giảng viên/khóa học/lĩnh vực/thẻ. Không seed khóa học thật hoặc giả số liệu. Chỉ có bucket private tai-lieu cho PDF; chọn ảnh bìa URL HTTPS theo quyền user cho phép, không tạo bucket hoặc đổi Storage policies. Chưa phát triển quản lý chương/chủ đề/bài học, upload PDF hoặc AI.

### 14.2 Chức năng và API đã xây

| Hạng mục | Implementation |
|---|---|
| Khóa học của tôi | Danh sách riêng owner, tìm tiêu đề literal, lọc status/level/lĩnh vực, phân trang và total thật |
| Tạo/sửa | Title/description, lĩnh vực, cấp độ, nhiều thẻ tối đa 50; metadata + tags nguyên tử, revision chống ghi đè |
| Chi tiết | Ảnh, trạng thái, danh mục/thẻ, ngày tạo, số chương/bài học, khả năng xuất bản/xóa từ DB |
| Ảnh bìa | Nhập/xem trước/gỡ URL HTTPS an toàn, lazy/no-referrer và fallback khi không có/lỗi ảnh; không upload |
| Trạng thái | Tạo NHAP, xuất bản khi đủ mô tả + bài học, AN giữ lịch sử; không đưa AN/published trở lại NHAP |
| Xóa | Chỉ NHAP không có dữ liệu học tập phụ thuộc, có xác nhận; dọn liên kết thẻ trong transaction, không xóa the/chapters/history |
| Quyền | Backend GIANG_VIEN hoạt động, owner từ subject, DTO owner guard; DB/RPC/RLS kiểm tra độc lập; khóa người khác trả 404 |
| Giao diện | Sidebar giảng dạy, cards/cover/filters/editor/detail/modal, loading/empty/error/retry/toast, tiếng Việt/responsive |

8 thao tác mới dưới `/api/v1/instructor`: GET/POST `/courses`; GET/PATCH/DELETE `/courses/{course_id}`; PATCH `/courses/{course_id}/status`; GET `/fields` và `/tags`. Tái sử dụng Auth, CORS hiện có, Page DTO và API client. Không service_role hoặc dependency mới. Không nhận owner_id/giang_vien_id/embedding/status trong request tạo/sửa metadata; DTO extra=forbid. Danh mục lookup tìm từ database, tối đa 100 kết quả/lượt, có hướng dẫn thu hẹp từ khóa và giữ lựa chọn thẻ khi đổi kết quả.

Frontend routes: `/giang-day`, `/giang-day/khoa-hoc`, `/giang-day/khoa-hoc/tao-moi`, `/giang-day/khoa-hoc/:courseId`, `/giang-day/khoa-hoc/:courseId/chinh-sua`. Protected theo GIANG_VIEN; Admin/học viên vào route bị từ chối. Các trang public catalog/học tập vẫn giữ phạm vi cũ, không tự triển khai luồng học viên.

### 14.3 Migration và dữ liệu remote

CLI tạo file review `20261214135036_quan_ly_khoa_hoc_giang_vien.sql`. Sau **41 kiểm tra local PASS**, user trả lời **“Cho phép áp dụng migration Phase 05”**. MCP áp dụng thành công, ghi version **20261214135414**; local đổi tên khớp history remote `supabase/migrations/20261214135414_quan_ly_khoa_hoc_giang_vien.sql`, không sửa lại nội dung đã duyệt/áp dụng.

Thêm 4 public RPC SECURITY INVOKER/search_path rỗng, chỉ authenticated có EXECUTE (ngoài owner): chi_tiet_khoa_hoc_giang_vien, luu_khoa_hoc_giang_vien, doi_trang_thai_khoa_hoc, xoa_khoa_hoc_nhap. Helper private definer chỉ đọc đúng khóa của GV hoạt động và tính điều kiện xóa từ toàn bộ tham chiếu mà không lộ dữ liệu học viên. Các trigger private không grant EXECUTE cho client. Không thêm bảng/cột, không đổi RLS/table grants hoặc bucket.

Thay riêng trigger bao_toan của khoa_hoc bằng guard cho phép đổi lĩnh vực, giữ ID/owner bất biến, kiểm tra title/mô tả/cover và bảo vệ trạng thái/xóa. Constraint triggers deferred bổ sung trên khoa_hoc/chuong/bai_hoc ngăn xuất bản rỗng và xóa nội dung cuối khi đang public, kể cả đi API trực tiếp hoặc sửa bảng cha/con. Tất cả ghi dùng lock READ COMMITTED baseline. Không sửa guard của bảng khác, chấm điểm/BKT hoặc pipeline AI.

Khóa mới từ UI chưa có bài học vì Phase 05 chưa biên tập nội dung: xuất bản bị chặn có lý do rõ ràng. Luồng xuất bản đủ điều kiện được kiểm thử bằng fixture, không tạo nội dung thật ngoài phạm vi. Nếu chọn AN ngay cho một nháp thì không thể trở lại NHAP hoặc xóa bằng API xóa nháp; quy tắc bảo toàn này đã có trong migration được duyệt và UI có giải thích.

History hiện có 4 migration (baseline, hồ sơ, Admin, giảng viên). Sau migration và DB fixture rollback vẫn **31 bảng / 31 RLS**, 0 khóa học fixture, 1 Auth user có sẵn lúc chạy. Người dùng sau đó tự tạo/xác nhận tài khoản thứ hai và cấp GIANG_VIEN bằng Admin; không có cấp quyền tự động trong Phase 05. Schema/baseline hash cũ giữ nguyên; môi trường mới phải áp dụng đủ migration theo thứ tự.

### 14.4 Kiểm thử

| Lệnh / kiểm tra | Kết quả |
|---|---|
| Backend `.venv/Scripts/python.exe -m pytest -q` | **163 PASS, 1 SKIP** live opt-in; thêm 46 case instructor và 1 case log Auth không lộ credential |
| Backend `$env:RUN_LIVE_SUPABASE='1'; .\.venv\Scripts\python.exe -m pytest -q -m live` | **1 PASS, 163 deselected**; readiness Supabase thật sau cấu hình timeout local 5 giây, không cộng deselected thành PASS |
| Backend ruff check / format --check / mypy app / pip check | PASS; 38 file format, 29 file nguồn typed, dependency không xung đột |
| Frontend `npm.cmd test` | **52 PASS**, thêm course contracts/URL/return paths và protected timeout |
| Frontend lint / typecheck / format:check | PASS sau format cuối |
| Frontend `npm.cmd run build` | PASS; JS chính 690,25 kB (gzip 200,67 kB), CSS 47,50 kB (gzip 10,76 kB); warning chunk >500 kB còn nguyên, không tăng ngưỡng để che |
| `npm.cmd run test:e2e` | **48 PASS** Chromium, gồm 11 instructor + 37 Auth/Admin/foundation; fixture có nhãn riêng |
| Regression Auth + instructor sau sửa giữ draft khi focus | **25 PASS**, gồm khóa tài khoản, thay role, restore/logout và nhập form → revalidate → giữ nội dung |
| Root `node tests/instructor-courses.test.mjs` | **41 kiểm tra PASS**, PostgreSQL/PGlite chạy đủ 4 migration |
| Root Admin/bootstrap regression | PASS 33 kiểm tra Admin và guard/idempotency bootstrap; không chạy script bootstrap thật lại |
| Hosted `supabase/tests-instructor-courses-hosted.sql` | **PASS**, authenticated/anon, 2 GV + 1 HV fixture rollback, remaining_courses=0, Auth user có sẵn giữ nguyên |
| Remote ACL/trigger/RLS verification | PASS, 4 RPC public invoker, search_path rỗng, ACL chỉ authenticated/owner; 31 RLS, không mở quyền bảng |
| TCP 8 Instructor API không token | PASS, cả 8 trả 401; OpenAPI có 19 đường dẫn tổng cộng |
| Health/CORS thật | GET health 200, browser real health/readiness test PASS; một số probe riêng gặp ConnectTimeout/503, ghi riêng ở mục 14.5 |
| Responsive/axe | PASS 390/768/1440px: list/create/detail/edit; không tràn ngang hoặc axe WCAG A/AA violation trong phạm vi test |
| Quan sát ảnh | Đã xem editor desktop/mobile từ fixture; ảnh nằm trong test artifacts được ignore |
| Kiểm tra bàn giao tài liệu/source | PASS: link nội bộ/code fence của 7 tài liệu; không có key cấu hình thực trong source/docs/tests; SHA256 schema nguồn và baseline vẫn 9421D7CDB38964B4A128F313D225D7A5E313A4BF9B72C69A92485126253E1761 |
| Auth giảng viên thật + GET UI | **PASS**: /me, /instructor/courses, /instructor/fields, /instructor/tags trả 200 trong phiên người dùng |
| Tạo/đọc khóa học qua JWT giảng viên thật | **PASS độc lập**: POST /instructor/courses 201 lúc 21:35:43, GET chi tiết 200; SELECT lúc 21:36:14 xác nhận 1 khóa học, 1 lĩnh vực, 1 thẻ và 1 liên kết thẻ (Asia/Saigon) |
| Sửa/trạng thái/xóa nháp qua UI thật | **PASS theo xác nhận người dùng**: “Các thao tác tạo, sửa và trạng thái/xóa nháp đều thành công”, sau đó xác nhận đã lưu và yêu cầu đối chiếu lại. Không coi đây là quan sát độc lập mọi request; các luồng còn có browser fixture + DB hosted rollback PASS |

Backend tests kiểm tra 8 API cho Admin/học viên/GV bị khóa (24 case), anonymous, lọc owner theo JWT mặc dù query khai owner khác, trường ngoài DTO/duplicate tags/URL không an toàn, RPC transaction payload, lỗi SQLSTATE an toàn, upstream owner sai bị từ chối và pagination 416. JWT test ký EC thật với Auth/PostgREST mock, không gọi đó là HTTP user hosted.

DB local/hosted thực sự kiểm tra vai trò RLS: tạo draft và tags, đổi lĩnh vực, stale/atomic fail, 2 GV không sửa/xóa/đọc chi tiết chéo, học viên/anon/locked denied, direct publish rỗng bị chặn, đủ lesson thì xuất bản được, xóa lesson cuối bị từ chối, ẩn giữ đăng ký học, không delete history/AN, xóa draft chỉ dọn metadata links. Toàn bộ dữ liệu fixture rollback trên remote; không ảnh hưởng Admin thật.

### 14.5 Sửa lỗi tích hợp và giới hạn

Mạng local có ConnectTimeout khi backend timeout 3 giây; đã đọc monitoring docs và kiểm tra log, không coi đây là lỗi RLS hoặc trả fake thành công. Chỉ backend/.env local đặt SUPABASE_TIMEOUT_SECONDS=5, default code vẫn 3; frontend token requests có budget 20 giây cho Auth/profile/RPC, public probe giữ 8 giây. Vẫn quan sát ReadTimeout/503 Auth/profile trong phiên thật sau cấu hình 5 giây; các request sau và tạo khóa học thành công. Không tuyên bố đã khắc phục hoàn toàn độ ổn định mạng. Không auto retry POST/PATCH/DELETE. Nếu phản hồi tạo khóa bị mất, cần xem lại danh sách trước khi gửi lại để tránh tạo trùng; chưa có idempotency token cho tạo metadata khóa học.

Auth gateway thêm log exception_type và nhóm auth/profile, không log message/credentials/URL query. Test timeout bảo đảm log không chứa token/key/sentinel. Khi focus lại với cùng JWT đã xác minh, giữ form trong lúc tái kiểm tra nền để không mất nội dung đang nhập; token khác vẫn load mới, response lock/error vẫn đóng protected route, backend kiểm tra mọi request. Regression browser PASS, không bỏ qua kiểm tra trạng thái hoặc dùng metadata client để cấp quyền.

URL cover chỉ kiểm tra cú pháp/origin, không chứng nhận nội dung/bản quyền/DNS; backend không fetch ảnh. Không có upload ảnh do chưa có bucket phù hợp, đã dùng URL theo yêu cầu thay vì tạo bucket. Chưa có AI embedding pipeline; metadata/thẻ thay đổi cần được xử lý freshness khi triển khai AI sau này. Lock/validator baseline còn giới hạn throughput, chưa benchmark nhiều session hoặc Core Web Vitals; SPA/logout và Auth recovery còn giới hạn lịch sử Phase 03.

Advisors trước/sau migration có 3 WARN: managed public.rls_auto_enable cho anon/authenticated và Auth leaked-password protection disabled, không có finding mới trên RPC Phase 05. Giữ ngoài phạm vi, không tự đổi Auth settings: [anon lint](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [authenticated lint](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

### 14.6 File thay đổi và điểm dừng

- Backend mới: schemas/instructor.py, repositories/instructor.py, api/v1/routers/instructor.py, tests/test_instructor.py. Cập nhật router/errors, OpenAPI test, Auth diagnostic và log regression test; không thêm dependency hoặc service credential.
- Frontend mới: features/teaching/{contracts,components,list,editor,detail}, contract tests, tests/instructor.spec.ts + fixtures/instructor.ts. Cập nhật router/navigation/layouts/role return paths/API errors/CSS; đưa hook dữ liệu và pagination/resource-state generic sang shared, giữ Admin re-export tương thích; sửa giữ form khi focus trong AuthProvider và timeout có token.
- Database: migration 20261214135414, tests/instructor-courses.test.mjs, supabase/tests-instructor-courses-hosted.sql. Không sửa baseline/schema nguồn hoặc Storage.
- Docs: INSTRUCTOR_COURSES.md mới; cập nhật kiến trúc, changelog, tiến độ và root/backend/frontend README. Backend/.env local chỉ sửa timeout không nhạy cảm, file vẫn được ignore.

**Điểm dừng cuối: Phase 05 hoàn thành trong phạm vi đã giao; dừng tại đây.** Người dùng tự tạo tài khoản giảng viên/danh mục và thao tác khóa học, không seed dữ liệu thật hoặc đổi tài khoản Admin duy nhất thành giảng viên. Lần SELECT cuối 21:36:14 (Asia/Saigon) có 1 khóa học, 1 lĩnh vực, 1 thẻ, 1 liên kết thẻ; Admin/GIANG_VIEN hoạt động được giữ nguyên. Trước đó SELECT lúc 21:34 chưa có dữ liệu; lần kiểm tra lại đã thấy POST thành công, không quy kết lỗi lưu từ snapshot sớm hơn.

History remote xác nhận đủ 4 migration, mới nhất 20261214135414; 31 bảng public bật RLS. Giữ dữ liệu người dùng nhập và Vite 127.0.0.1:5173/Uvicorn 127.0.0.1:8000 để xem lại; không tự xóa khóa học/danh mục nghiệm thu. Chưa deploy production/commit/push, chưa chuyển sang quản lý chương/chủ đề/bài học, PDF hoặc AI.

## 15. Phase 06 — Course Curriculum Management

**Trạng thái: Hoàn thành Phase 06.** API/UI/migration đã triển khai, test local và hosted rollback PASS; đọc/ghi bằng JWT giảng viên thật có log/dữ liệu kiểm chứng, người dùng xác nhận lưu và sắp xếp thành công. Hợp đồng API, quy tắc nghiệp vụ, cách demo và giới hạn tại [COURSE_CURRICULUM.md](COURSE_CURRICULUM.md).

### 15.1 Khảo sát và quyết định

Đã đọc AGENTS.md, README, kiến trúc, tiến độ, phần thiết kế/ERD/migration và mã Auth/giảng viên/shared liên quan. Git vẫn chưa khởi tạo, không init/commit/push. Dùng skill Supabase/PostgreSQL, đọc changelog và tài liệu functions/RLS hiện hành; không có breaking change liên quan stack đang dùng.

MCP xác minh E-Learning / derkuplzvtyulpobwyew ACTIVE_HEALTHY, PostgreSQL 17.12, 4 migration mới nhất 20261214135414. Preflight chỉ đọc cột, CHECK/FK/UNIQUE, trigger implementation, table grants, policy và counts: 1 khóa học thật, 0 chương/chủ đề/bài học/tiên quyết. Không sửa dữ liệu người dùng.

UNIQUE thứ tự chương/bài học đã deferred, dùng nguyên trạng; validator baseline đã ngăn khác chương, khác khóa và chu trình DAG. Không tạo bộ DAG/constraint thứ hai thay baseline. Guard cũ khóa mọi FK nên chưa đổi được chủ đề của bài học trước lịch sử; chưa có RPC batch transaction reorder. SQL gốc ghi thoi_luong theo phút, giữ cùng đơn vị tại API/UI; không tự diễn giải thành giây. Chủ đề không có cột thứ tự, hiển thị ID ổn định; chỉ sắp xếp chương và bài học theo yêu cầu.

### 15.2 Chức năng và bảo mật

- Editor tại `/giang-day/khoa-hoc/:courseId/noi-dung`, mở từ chi tiết Phase 05. Cây khóa học → chương → chủ đề/bài học; mở/thu gọn, thống kê thật, nút lên/xuống, dialog và xác nhận xóa, loading/empty/error/retry/toast, responsive.
- Tạo/sửa chương, tạo/sửa tên/mô tả chủ đề và bài học, xóa chỉ khi không có tham chiếu. Quan hệ tiên quyết thay tập nguyên tử, chọn chủ đề trong cùng khóa kể cả khác chương; từ chối tự phụ thuộc, trùng, chu trình và khác khóa.
- Bài học VAN_BAN (text thuần), VIDEO (URL trực tiếp), TAI_LIEU (URL mở tại nguồn), chọn chủ đề cùng chương, thời lượng phút nullable 1–1440. Xem trước bản đã lưu và đang nhập; văn bản không render HTML, nguồn ngoài chỉ URL HTTPS an toàn. Không upload hoặc tự công khai private Storage.
- API GET `/api/v1/instructor/courses/{course_id}/curriculum` và POST `/curriculum/commands`. Một DTO command union 9 op, extra=forbid, ID/số lượng/bounds rõ; owner từ JWT được xác minh, không nhận quyền/BKT/owner do client khai.
- GIANG_VIEN hoạt động mới dùng API/RPC; Admin/học viên bị từ chối; khóa người khác trả 404. Backend kiểm tra owner/course/quan hệ DTO; dùng JWT người gọi cho RLS, không service_role, không thêm dependency.
- Revision MD5 nội dung cây được đọc lại dưới advisory lock baseline; một transaction cho mỗi command. Reorder đủ ID đúng scope và dùng ordinality, không lỗi UNIQUE khi đổi chỗ. Lỗi/stale rollback và giữ form, không auto retry ghi.
- Lesson guard giữ ID/chuong_id, cho đổi chu_de_id cùng chương trước lịch sử. Khi có tiến độ hoặc bước lộ trình, nội dung/title/type/URL/topic/duration bất biến, thứ tự vẫn đổi được. FK RESTRICT và guard xuất bản Phase 05 vẫn áp dụng; không xóa cascade con/lịch sử để ép xóa.

### 15.3 Migration

CLI `npx.cmd --no-install supabase migration new quan_ly_noi_dung_khoa_hoc` tạo file review `20261214144102_quan_ly_noi_dung_khoa_hoc.sql`. Sau local test và review, người dùng trả lời **“Cho phép áp dụng migration Phase 06”**. MCP áp dụng trên project đã xác minh, ghi version **20261214150115**, local đổi tên khớp remote `supabase/migrations/20261214150115_quan_ly_noi_dung_khoa_hoc.sql` và giữ nguyên nội dung đã duyệt; không áp dụng hai lần.

Thêm 2 public invoker RPC/search_path rỗng, chỉ authenticated/owner EXECUTE; private trigger function không grant client. Thay riêng trigger bao_toan của bai_hoc; không đổi RLS, table grants, bảng/cột/index, Auth/Storage, điểm/BKT hoặc schema baseline. SQL có transaction và lock_timeout 10s. SELECT lại xác nhận ACL đúng, trigger mới đúng hàm private và **31 bảng/31 RLS**. History đủ 5 migration. Hosted test rollback xác nhận giữ **1 khóa học và 2 Auth user thật**, không còn 3 tài khoản fixture/chương/chủ đề/bài học fixture. Hash schema/baseline giữ nguyên.

### 15.4 Kiểm thử thực tế

| Lệnh / phạm vi | Kết quả |
|---|---|
| Backend `.\.venv\Scripts\python.exe -m pytest -q` | **202 PASS, 1 SKIP** live opt-in, gồm 39 case curriculum mới |
| Backend `$env:RUN_LIVE_SUPABASE='1'; .\.venv\Scripts\python.exe -m pytest -q -m live` | **1 PASS, 202 deselected**, kết nối Supabase read-only thật; không cộng deselected vào PASS |
| Backend ruff check / format --check / mypy app / pip check | **PASS**; 42 file format, 32 source typed, không dependency conflict |
| Frontend `npm.cmd test` | **60 PASS**, thêm 8 case curriculum contracts/URL/order/return path |
| Frontend lint / typecheck / format:check / build | **PASS**, build cuối có main JS 691,95 kB gzip 201,21; lazy curriculum JS 17,11 kB gzip 5,30, CSS 3,87 kB gzip 1,03. Warning chunk chính >500 kB còn nguyên |
| Frontend `npm.cmd run test:e2e` | **59 PASS**, gồm 11 curriculum + 48 hồi quy Phase 02–05 |
| Browser curriculum sau thống nhất phút/mobile | **11 PASS**; responsive/axe 390/768/1440px không tràn ngang hoặc WCAG A/AA violation trong phạm vi test |
| Root `node tests/curriculum.test.mjs` | **44 kiểm tra PASS**, chạy đủ 5 migration PGlite, authenticated/anon và owner fixture; script hosted rollback cũng chạy local PASS |
| Root instructor/Admin regression | **PASS 41 + 33 kiểm tra**, cùng tập migration có Phase 06 |
| Hosted `supabase/tests-curriculum-hosted.sql` | **PASS** sau migration, authenticated/anon thật tại PostgreSQL, tạo/sửa/reorder/DAG/scope/history; toàn bộ row fixture rollback, remaining_courses=1, remaining_auth_users=2 |
| Remote RPC/ACL/trigger và TCP local | **PASS**: 2 invoker/search_path rỗng, chỉ authenticated/owner EXECUTE; guard private owner-only EXECUTE, 31 RLS; health 200, OpenAPI 21 paths, cả 2 API không JWT trả 401 |
| JWT giảng viên thật ghi curriculum qua UI | **PASS**: GET curriculum 200, nhiều POST command 200; SELECT 22:05:40 ngày 14/12/2026 (Asia/Saigon) có 2 chương, 1 chủ đề, 1 bài học thật và 0 trùng thứ tự. Người dùng xác nhận “Đã thử lưu và sắp xếp thành công”. Đối chiếu độc lập được đọc/tạo và trạng thái DB; không tự gán từng POST thành op cụ thể hoặc gọi fixture là JWT hosted thật |
| Security advisor trước/sau migration | Vẫn 3 WARN có trước: managed rls_auto_enable anon/authenticated và leaked password protection disabled; không có finding mới trên RPC/guard Phase 06 |
| Kiểm tra bàn giao tài liệu/source | PASS link/code fence 7 tài liệu, key cấu hình thực không xuất hiện trong source/docs/tests; SHA256 schema nguồn/baseline giữ 9421D7CDB38964B4A128F313D225D7A5E313A4BF9B72C69A92485126253E1761 |

Backend kiểm tra 2 route cho Admin/học viên/giảng viên khóa và anon, 9 command payload/atomic RPC, validation/title/order/self/URL/content/duration/extra BKT-owner, SQLSTATE an toàn, thiếu RPC và upstream chéo owner/parent. JWT ký EC thật, Auth/PostgREST mock, không gọi đây là hosted Auth HTTP.

Local PostgreSQL kiểm tra tạo/sửa chương/chủ đề/3 loại bài học; đổi chủ đề trước lịch sử; reorder chương/bài học, thiếu/trùng/sai scope bị từ chối; chu trình nhiều bước và rollback tập cạnh; trùng tên rollback; xóa nội dung rỗng, bảo vệ chương có con, topic có tham chiếu, tiến độ và lộ trình; raw SQL/RLS không sửa chéo hoặc ghi đè lesson history; khóa tài khoản và anon. Script hosted chuẩn bị fixture rollback, không gửi email hoặc tạo phiên Auth thật; không tác động row thật.

Browser kiểm tra create/edit/all content kinds/preview text không XSS, topic options cùng chương, reorder đủ danh sách, collapse/expand, tiên quyết/cycle, xác nhận xóa/409 lịch sử, stale/error/retry/404 ownership và role guard. Đã sửa nhãn select và độ tương phản sau lỗi test; đã xem ảnh tree/editor mobile và desktop, tách hàng nút khỏi tiêu đề chương trên mobile. Không tăng timeout/skip để che lỗi.

### 15.5 File thay đổi, giới hạn và điểm dừng

- Backend mới: schemas/curriculum.py, repositories/curriculum.py, api/v1/routers/curriculum.py, tests/test_curriculum.py. Cập nhật v1 router, error mapping dùng chung với InstructorRepository, OpenAPI paths test. Không viết lại Auth hoặc chấm điểm/BKT.
- Frontend mới: features/teaching/curriculum.tsx, curriculum-contracts.ts + tests, curriculum.css; tests/curriculum.spec.ts, fixtures/curriculum.ts. Cập nhật lazy route/title/breadcrumb/return path, API errors, link Biên tập nội dung từ chi tiết. Không refactor Admin/khóa học ngoài các điểm tích hợp này.
- Database/test: migration Phase 06, tests/curriculum.test.mjs, supabase/tests-curriculum-hosted.sql. Giữ schema gốc/baseline và bucket nguyên trạng.
- Docs: COURSE_CURRICULUM.md mới; cập nhật README root/backend/frontend, ARCHITECTURE.md, DATABASE_CHANGELOG.md và tài liệu này.

Giới hạn: không upload, video chỉ URL trực tiếp, tài liệu xem ở nguồn; không HTML rich text, drag/drop hoặc version/audit history table. Toàn cây có full text, chưa benchmark khóa lớn/lazy lesson loading. Lock/validator baseline chưa stress đa session; revision có ABA, không phải sequence. Mạng Auth có thể 503 như Phase 05; không bỏ kiểm tra hoặc tự retry ghi để ép thành công. Warning chunk và 3 advisor pre-existing giữ ngoài phạm vi; không tự sửa Auth settings/quyền managed function.

**Điểm dừng cuối: Phase 06 hoàn thành, không chuyển phase tiếp theo.** Migration 20261214150115 được phép/applied/verified; dữ liệu thật được giữ nguyên, không dọn các chương/chủ đề/bài học người dùng vừa tạo. Người dùng xác nhận lưu và sắp xếp thành công, không cung cấp mật khẩu/token. Giữ Vite 127.0.0.1:5173 và Uvicorn 127.0.0.1:8000 chạy local để xem lại; server đã khởi động lại nạp route mới, OpenAPI có 21 paths. Chưa triển khai ứng dụng production/commit/push, chưa xây học viên đăng ký học, upload PDF, bài kiểm tra hoặc AI. Các giới hạn nêu trên vẫn được giữ rõ, không tuyên bố đã nghiệm thu HTTP JWT thật cho mọi case lỗi hoặc stress concurrency.

## 16. Chuẩn bị chia sẻ repository trên Windows

**Trạng thái: hoàn thành nhiệm vụ bảo trì, dừng tại đây; không phải Phase 07.** Ngày 14/12/2026, Asia/Saigon. Chi tiết phạm vi quét, bằng chứng và giới hạn tại [SHARING_AUDIT.md](SHARING_AUDIT.md).

### 16.1 Hiện trạng và thay đổi

Git hiện có branch main, origin https://github.com/ChrisDemon0811/E-Learning.git, HEAD 5a6c743 (Initial commit), working tree sạch khi bắt đầu và khớp remote main. Có 1 commit reachable, 215 tracked file/214 blob duy nhất; repository không shallow, không remote tag tại thời điểm kiểm tra. Root README trước nhiệm vụ chỉ còn tiêu đề E-Learning; đã viết lại tiếng Việt dựa trên backend/frontend README, pyproject/package.json/lock và cấu hình thực tế.

- README.md: yêu cầu Python 3.13.x/Node.js 24.x, clone/setup/chỉ điền Publishable Key/start/manual/test, cấu trúc, troubleshooting, quyền Auth và phạm vi tính năng. Không yêu cầu Service Role Key, PostgreSQL hoặc Supabase MCP.
- setup.ps1 mới: tự lấy root, kiểm tra công cụ, tạo/tái sử dụng .venv hợp lệ, pip theo development lock có hash + npm ci, copy .env.example chỉ khi thiếu bằng thao tác không overwrite. Không activate, cài công cụ DB hoặc xóa virtualenv lỗi. Python pip dùng -X utf8 để log đường dẫn có dấu đúng trên Windows.
- start.ps1 mới: kiểm tra dependency/cấu hình key/cổng, mở hai terminal Uvicorn/Vite bằng EncodedCommand và literal path an toàn; không nhúng key trong command line, không tự kill process. Cổng cố định 8000/5173 khớp CORS/API đang có, báo PID terminal và cách dừng.
- .gitattributes: source LF, PowerShell CRLF, binary không normalize. Cần vì clone core.autocrlf=true làm Prettier FAIL dù source logic không đổi; đã xác minh checkout mới dùng quy tắc này PASS.
- docs/SHARING_AUDIT.md mới và cập nhật tài liệu này. Không đổi backend/frontend source, dependency/lockfile, env examples, .env thật, evidence/MCP hoặc file Supabase.

Hai .env.example đã có đúng URL/ref E-Learning, API localhost/CORS và key placeholder; giữ nguyên, chỉ yêu cầu người dùng điền cùng Publishable Key ở backend/.env và frontend/.env. .env gốc vẫn ignore và hash sau thử giữ nguyên. Script không chạy migration đã áp dụng, reset, seed, bootstrap Admin hoặc ghi database.

### 16.2 Rà soát chia sẻ

Quét toàn bộ blob trong lịch sử Git và file tracked, kiểm tra secret/PAT/JWT/private key/API key/credential URL/password assignment, đối chiếu giá trị .env local mà không in giá trị. Kết quả **không phát hiện credential thật trong phạm vi quét**; kết quả pattern là placeholder, test âm và biến/thông báo trong code. Không rewrite history hoặc rotate credential khi chưa có phát hiện thật. Chỉ kết luận phạm vi refs đã đọc, không bảo đảm dữ liệu ngoài Git/issue/fork/deleted refs.

5 JSON evidence là dictionary schema, kết quả triển khai baseline, metadata và log preflight; không thấy literal email/JWT hoặc tập row người dùng/token/password. MCP server config chỉ type/url và project_ref/features, không headers/env/auth token. Giữ nội dung lịch sử, giải thích đây không phải runtime dependency hoặc backup để import. UUID trong script bootstrap vận hành không phải credential/default account, setup không gọi. GitHub connector lỗi; Git HTTPS clone/ls-remote đã đối chiếu thành công. Không truy cập secret store/OAuth cá nhân ngoài repository.

### 16.3 Kiểm thử

Windows PowerShell 5.1.26100.10248, Python 3.13.14, Node.js 24.18.0, npm 11.16.0. Clone HTTPS vào .local-db/ với đường dẫn tiếng Việt/khoảng trắng/nháy đơn; overlay file chuẩn bị bàn giao vì chưa commit/push. Sau chỉnh EOL, tạo working files mới từ index clone có attributes mới, không sửa index workspace chính. Không coi remote commit cũ là đã chứa script mới.

| Kiểm tra / lệnh thực tế | Kết quả |
|---|---|
| PowerShell AST ParseFile setup.ps1/start.ps1 | PASS |
| `powershell.exe -NoProfile -ExecutionPolicy Bypass -File <clone>/setup.ps1` | PASS trên clone mới: Python 3.13 venv, hashed pip install, 239 npm packages, hai .env được tạo |
| Setup chạy lại khi gọi từ TEMP | PASS: virtualenv tái sử dụng, SHA-256 hai .env không đổi |
| Setup với .venv hiện hữu thiếu executable | PASS: từ chối và giữ nguyên, không tạo .env |
| start.ps1 với key placeholder | PASS: từ chối trước launch, không in key |
| start.ps1 khi cổng 8000 bận | PASS: exit 1, không dừng tiến trình hiện hữu |
| start.ps1 với config đúng và cổng trống | PASS: hai terminal thật, FastAPI/Vite từ clone khởi động thành công |
| HTTP từ clone | PASS: frontend HTML/module, health, readiness Supabase đều 200; CORS 5173 đúng, OpenAPI 21 paths. Chỉ GET/read-only |
| Clone backend pytest | **202 PASS, 1 SKIP** live opt-in |
| Clone backend ruff check / format / mypy / pip check | PASS, 42 file format/32 source typed, dependency không conflict |
| Clone frontend lint / typecheck / format:check | PASS; trước sửa EOL format FAIL 68 file, sau fresh checkout LF PASS |
| Clone frontend `npm.cmd test` / `npm.cmd run build` | **60 PASS** unit, build PASS; warning main chunk >500 kB có trước vẫn tồn tại |
| Git .env ignore / source scope / diff --check | PASS; không có diff app source, env examples, evidence, MCP hoặc Supabase; index chính không staged changes |
| PowerShell 7 runtime / full Playwright trong clone | **NOT RUN**: máy không có pwsh; không đổi mã nghiệp vụ nên dùng unit/lint/type/build và probe server thật, không gọi đó là E2E browser PASS mới |

Đã sửa lỗi pip CP1252 bằng -X utf8 và kiểm thử lại clone mới, không che lỗi đầu. Đã khắc phục source CRLF từ Git checkout bằng attributes, không đổi Prettier hoặc format hàng loạt code. Chỉ dừng cây tiến trình test được xác minh, gỡ Publishable Key sao chép khỏi clone và khôi phục Uvicorn/Vite workspace gốc. Giữ nguyên session/dữ liệu Supabase; không đăng ký fixture Auth hoặc gọi RPC ghi trong nhiệm vụ này.

### 16.4 Điểm dừng

Sẵn sàng để người quản lý review README.md, setup.ps1, start.ps1, .gitattributes, SHARING_AUDIT.md và cập nhật status. **Chưa commit/push**; thành viên chỉ clone được các thay đổi mới sau khi người dùng đưa chúng lên GitHub. Không thay đổi architecture/business logic hoặc Supabase, không phát triển phase tiếp theo. Giới hạn quét pattern, PowerShell 7 chưa nghiệm thu và warning build được ghi rõ, không tuyên bố bảo mật tuyệt đối hoặc hỗ trợ offline/máy Windows vừa cài.
