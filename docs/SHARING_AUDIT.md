# Chuẩn bị chia sẻ repository và chạy Windows

Ngày: 14/12/2026, Asia/Saigon. Phạm vi bảo trì sau Phase 06, không phải phase nghiệp vụ mới. Không thay schema/dữ liệu Supabase, migration, Auth settings hoặc kiến trúc/chức năng ứng dụng; không commit/push.

## Repository và phạm vi rà soát

Repository: https://github.com/ChrisDemon0811/E-Learning, branch main, HEAD `5a6c743149bb32d33a4cdb6469dad831e87e7be6` (Initial commit). Lúc bắt đầu working tree sạch, khớp origin/main. `git ls-remote --heads origin` có một branch main, không có remote tag; `git rev-parse --is-shallow-repository` trả false. Lịch sử reachable local có **1 commit, 214 blob duy nhất, 215 tracked files**. Không dùng trạng thái “chưa có Git” ở các phase trước làm hiện trạng mới.

Đã dùng `git ls-files`, `git rev-list --all --objects`, `git cat-file` để quét toàn bộ nội dung blob, không chỉ diff hiện tại. Kiểm tra các dạng Supabase secret/PAT, GitHub token/PAT, JWT literal, private key, Google/OpenAI key, URL chứa user/password, gán password/token/secret và Publishable Key. Đối chiếu thêm giá trị nhạy cảm trong hai `.env` local với nội dung Git mà không in giá trị. Rà soát thêm các file chuẩn bị chia sẻ trong working tree.

**Không phát hiện secret/token/password thật trong phạm vi đã quét.** Các kết quả regex được kiểm tra ngữ cảnh: placeholder trong `.env.example`, key/credential URL giả trong negative tests, mô tả test trong docs và biến token/context hoặc thông báo weak_password. Không gọi các chuỗi giả đó là credential bị lộ. Hai `.env` thật không tracked; .gitignore đã loại `.env`, cache, virtualenv, node_modules, artifact test và `.local-db/`.

Đây là kiểm tra bằng pattern và ngữ cảnh trên refs đã có, không chứng nhận tuyệt đối mọi credential tùy ý hoặc dữ liệu trong issue, fork, GitHub Actions log, release, ref đã xóa hay máy thành viên. Không cài hoặc chạy Gitleaks/TruffleHog trong lượt này. Không có credential thật được xác định cần rotate, không rewrite lịch sử. GitHub connector không khả dụng; clone/đối chiếu remote bằng Git qua HTTPS thành công.

## Evidence và MCP

Đã kiểm tra 5 JSON trong docs/evidence:

| File | Nội dung |
|---|---|
| local-catalog.json | Danh sách bảng local |
| local-schema.json | Dictionary schema, constraint, policy, function/trigger/extension/bucket |
| remote-schema.json | Snapshot schema và số lượng fixture còn lại tại thời điểm kiểm thử |
| remote-deployment.json | Kết quả triển khai baseline, metadata project/migration, advisors và kiểm tra |
| remote-preflight.json | Lịch sử lần CLI chưa đủ quyền trước khi MCP hoạt động |

Không thấy literal email, JWT hoặc tập row người dùng/mật khẩu/token trong các JSON này. Có metadata project/organization, tên schema và implementation SQL theo mục đích tài liệu; đây không phải credential hoặc backup dữ liệu hiện tại. Giữ file để tránh mất bằng chứng lịch sử, không dùng làm bước import/setup. Không thay nội dung evidence.

`.vscode/mcp.json` chỉ chứa server HTTP và URL mcp.supabase.com với project_ref/features. Không có headers, env credential, URL userinfo hoặc token. Giữ cấu hình hiện hữu; đây là tùy chọn cho AI developer dùng quyền OAuth của mình, không phải dependency của website. Không yêu cầu thành viên cài/đăng nhập MCP khi setup. Không đọc kho OAuth/token cá nhân ngoài repository.

Script vận hành bootstrap_first_admin.sql giữ UUID tài khoản đã được người dùng cho phép ở Phase 04; UUID không phải mật khẩu/token. Đây không phải cấu hình tài khoản mặc định cho thành viên mới, không được setup/start gọi; không chạy lại khi clone.

## Thay đổi để chạy Windows

- Root README tiếng Việt: clone, yêu cầu công cụ, chỉ điền hai biến Publishable Key, setup/start/manual/test, cổng, Auth roles, troubleshooting và giới hạn.
- setup.ps1: Windows PowerShell 5.1/PowerShell 7; phát hiện Python 3.13 qua py hoặc python, kiểm tra Node.js 24/npm, tạo/tái sử dụng virtualenv hợp lệ, cài đúng lockfile/hash, chỉ copy `.env.example` khi thiếu bằng File.Copy(overwrite:false). Không tự cài Python/Node, xóa virtualenv hoặc cài dependency root database. Python chạy pip bằng `-X utf8` để đường dẫn tiếng Việt không gây lỗi encoding.
- start.ps1: kiểm tra dependency, hai key đúng dạng/không placeholder/khớp nhau, từ chối cổng đang bận, mở hai terminal riêng chạy Uvicorn/Vite. Dùng EncodedCommand UTF-16 và escape literal để hỗ trợ khoảng trắng, tiếng Việt, dấu nháy đơn; command line không chứa key. Cấp PID terminal để nhận biết tiến trình; không tự kill process cũ.
- .gitattributes: nâng quy tắc `* text=auto` thành LF tường minh cho source và CRLF cho ps1; binary giữ nguyên. Khắc phục format:check khi clone dưới core.autocrlf=true, không đổi nội dung logic hoặc cấu hình Prettier.
- Hai `.env.example` giữ nguyên toàn bộ giá trị: project ref/URL/CORS/API local đã đúng, chỉ key là placeholder. Không sửa `.env` hiện hữu của workspace.

## Kiểm thử clone

Đã clone từ GitHub vào thư mục `.local-db/` được ignore, đường dẫn có **tiếng Việt, khoảng trắng và dấu nháy đơn**. Do thay đổi chưa được commit/push, chỉ overlay README/setup/start/.gitattributes đang review để kiểm thử; không tuyên bố GitHub đã chứa các file mới. Sau phát hiện CRLF, tạo checkout mới từ index của clone thử với attributes mới; không sửa index hoặc commit của workspace chính. Không chạy migration hoặc gọi RPC ghi dữ liệu.

Môi trường thực tế: Windows PowerShell 5.1.26100.10248, Python 3.13.14, Node.js 24.18.0, npm 11.16.0. PowerShell 7 chưa cài trên máy nên **NOT RUN** runtime ở phiên bản đó. Internet/cache hiện có; không phải phép thử trên máy Windows vừa cài hoặc môi trường offline.

| Kiểm tra | Kết quả |
|---|---|
| Parse setup/start bằng PowerShell AST | PASS |
| Setup clone mới, chỉ có `.env.example`, không virtualenv/node_modules | PASS: cài backend và 239 npm packages bằng lockfile; không còn lỗi encoding sau sửa UTF-8 |
| Backend `pytest -q` trong clone | PASS **202**, SKIP **1** live opt-in |
| Backend ruff check / format / mypy / pip check trong clone | PASS, 42 file formatted / 32 source typed / không dependency conflict |
| Frontend lint / typecheck trong clone | PASS |
| Frontend format:check | PASS sau .gitattributes LF; trước sửa FAIL 68 file do CRLF, không che kết quả đó |
| Frontend unit/build trong clone | PASS **60** unit; build có warning chunk >500 kB đã có trước |
| Start với placeholder | PASS: từ chối trước khi mở terminal, không in key |
| Setup chạy lại từ ngoài thư mục project | PASS: gọi từ TEMP, tái sử dụng virtualenv và hai hash `.env` không thay đổi |
| Virtualenv hiện hữu nhưng thiếu Python executable | PASS: dừng, không ghi đè virtualenv hoặc tạo `.env` |
| Start khi cổng bận | PASS: exit 1 trước khi mở terminal, không dừng tiến trình khác |
| Start hai terminal trong clone có dấu/khoảng trắng/nháy đơn | PASS: hai terminal riêng, Uvicorn/Vite khởi động thực tế |
| Health/frontend/readiness thật | PASS: health 200, frontend HTML/module 200, Supabase readiness 200 với CORS origin 5173; OpenAPI có 21 paths |
| Bảo toàn workspace / kết thúc thử | PASS: hash hai `.env` gốc giữ nguyên; chỉ đóng cây tiến trình terminal thử đã xác minh, khôi phục server workspace; gỡ key sao chép khỏi clone |
| Full Playwright E2E trong clone | NOT RUN trong lượt bảo trì; không đổi mã nghiệp vụ, đã chạy unit/type/lint/build và sẽ probe server thật |

Lần đầu pip vẫn cài thành công nhưng log có UnicodeEncodeError do CP1252; đã sửa và setup lại trên clone mới để xác minh log UTF-8 sạch. Không báo lần đầu là không có lỗi. Các thao tác test chỉ dùng thư mục thử; key để health thật là Publishable Key local, không in hoặc commit, đã gỡ khỏi clone sau probe. Chỉ dùng GET/health/readiness để kiểm tra runtime; không gọi Supabase MCP, migration, Auth signup hoặc RPC ghi. Kết quả cuối được cập nhật tại [IMPLEMENTATION_STATUS.md mục 16](IMPLEMENTATION_STATUS.md#16-chuan-bi-chia-se-repository-tren-windows).

Sau khi người quản lý review, cần tự commit/push thay đổi để thành viên clone được scripts và quy tắc EOL mới. Hai script không cần quyền ghi database hoặc credential đặc quyền.
