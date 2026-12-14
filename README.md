# E-Learning thông minh

Website phục vụ đề tài **“Xây dựng website học tập thông minh ứng dụng AI trong gợi ý khóa học, đánh giá năng lực và cá nhân hóa lộ trình học tập”**. Giao diện tiếng Việt, ba vai trò ADMIN, GIANG_VIEN và HOC_VIEN. Tên giao diện tạm: Luma.

Hiện có Auth Supabase, quản trị người dùng/danh mục, quản lý khóa học và biên tập chương/chủ đề/bài học của giảng viên (Phase 00–06). Các màn hình học viên còn là khung; pipeline AI, upload PDF và quản lý bài kiểm tra chưa triển khai ở ứng dụng. Chấm điểm/BKT có trong database, không chạy lại trong Python. Xem [tiến độ](docs/IMPLEMENTATION_STATUS.md).

## Yêu cầu trên Windows

| Công cụ | Phiên bản / mục đích |
|---|---|
| Git | Clone repository |
| Python | **3.13.x**, theo backend/pyproject.toml; Python Launcher hỗ trợ `py -3.13` |
| Node.js + npm | **24.x**, npm đi kèm; dùng `npm.cmd` trên PowerShell |
| PowerShell | Windows PowerShell **5.1** hoặc PowerShell 7 |
| Internet | Cài dependency và kết nối Supabase |

Cài Python từ [python.org](https://www.python.org/downloads/windows/) và Node.js 24 từ [nodejs.org](https://nodejs.org/en/download), rồi mở lại terminal để cập nhật PATH. Không cần quyền Administrator, activate virtualenv, PostgreSQL, Docker, Supabase CLI hoặc Supabase MCP để chạy website. Không cần Service Role Key, database password hoặc AI key.

## Chạy nhanh

### 1. Clone

```powershell
git clone https://github.com/ChrisDemon0811/E-Learning.git
Set-Location -LiteralPath '.\E-Learning'
```

Có thể đặt project trong đường dẫn có dấu tiếng Việt, khoảng trắng. Khi nhập đường dẫn thủ công, đặt trong dấu nháy. Script tự xác định root qua `$PSScriptRoot`, cũng gọi được từ thư mục khác.

### 2. Setup

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
```

Script kiểm tra Python 3.13/Node.js 24, tạo `backend/.venv`, cài backend từ `requirements-dev.txt` có SHA-256 và frontend bằng `npm.cmd ci --no-audit --no-fund`. Chỉ sao chép `.env.example` khi chưa có `.env`; **không ghi đè `.env` hiện có**. Virtualenv Python 3.13 hợp lệ được giữ; nếu sai phiên bản/hỏng, script dừng, không tự xóa.

`-ExecutionPolicy Bypass` chỉ áp dụng cho tiến trình PowerShell vừa mở, không sửa ExecutionPolicy hệ thống/CurrentUser. Nếu Group Policy tổ chức chặn script, chạy thủ công theo [backend README](backend/README.md) và [frontend README](frontend/README.md), không thay chính sách tổ chức. Setup không cài dependency root của công cụ database và không chạy migration/reset/seed.

### 3. Điền Publishable Key

| File local được tạo | Chỉ thay placeholder tại biến |
|---|---|
| `backend/.env` | `SUPABASE_PUBLISHABLE_KEY` |
| `frontend/.env` | `VITE_SUPABASE_PUBLISHABLE_KEY` |

Dùng **cùng một Publishable Key** dạng `sb_publishable_...` của project E-Learning. Lấy từ người quản lý project hoặc **Project Settings → API Keys** trên Supabase Dashboard nếu có quyền truy cập. Không gửi key vào issue/log, không sửa `.env.example` thành key thật. Adapter hiện không chấp nhận legacy anon JWT/service_role/secret key.

Các giá trị còn lại đã điền sẵn:

| Cấu hình | Giá trị |
|---|---|
| Project ref | `derkuplzvtyulpobwyew` |
| Supabase URL hai môi trường | `https://derkuplzvtyulpobwyew.supabase.co` |
| Frontend API base URL | `http://127.0.0.1:8000/api/v1` |
| Frontend | `http://127.0.0.1:5173` |
| CORS backend | `http://127.0.0.1:5173`, `http://localhost:5173` |

`.env` được Git ignore. Biến `VITE_*` là public trong bundle, quyền dữ liệu do JWT/RLS kiểm soát; không đặt secret/AI key ở đây. Biến process có thể ưu tiên hơn `.env`; khi cấu hình không khớp, kiểm tra biến terminal mà không in key. Mỗi thành viên dùng tài khoản Auth riêng; đăng ký mặc định HOC_VIEN, Admin cấp GIANG_VIEN khi cần. Không có Admin/mật khẩu mặc định; không chạy bootstrap Admin khi setup.

### 4. Start

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start.ps1
```

Script kiểm tra dependency, hai Publishable Key và cổng **8000/5173**, rồi mở **hai terminal riêng** chạy FastAPI và Vite. Không tự dừng tiến trình đang chiếm cổng. “Opened…” xác nhận đã mở terminal; theo dõi thông báo ready/lỗi trong từng cửa sổ để biết server khởi động thành công.

- [Website](http://127.0.0.1:5173), [trạng thái kết nối](http://127.0.0.1:5173/trang-thai)
- [Health](http://127.0.0.1:8000/api/v1/health), [readiness Supabase](http://127.0.0.1:8000/api/v1/health/ready), [API docs](http://127.0.0.1:8000/docs)

Dừng bằng **Ctrl+C trong từng terminal**, rồi đóng cửa sổ. Sửa `.env` cần khởi động lại server tương ứng. Script chỉ bind loopback để phát triển local, không phải triển khai production.

## Chạy thủ công

Sau setup, terminal backend từ root:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Terminal khác từ root:

```powershell
Set-Location frontend
npm.cmd run dev
```

## Kiểm thử

Backend offline, từ root:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m ruff format --check app tests
.\.venv\Scripts\python.exe -m mypy app
.\.venv\Scripts\python.exe -m pip check
```

Terminal khác từ root:

```powershell
Set-Location frontend
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run format:check
npm.cmd test
npm.cmd run build
```

Browser tests tùy chọn, từ frontend/, cần backend chạy với cấu hình hợp lệ:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Setup không tự tải trình duyệt. Test nghiệp vụ dùng fixture có nhãn; test health/CORS gọi API thật, readiness chỉ SELECT giới hạn. Không chạy `supabase/tests-*.sql`, schema khởi tạo hoặc migration đã áp dụng như một bước setup.

## Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Thiếu/sai Python hoặc Node | Cài Python 3.13.x và Node.js 24.x rồi mở lại PowerShell |
| `npm.ps1 cannot be loaded` | Dùng `npm.cmd` như script và hướng dẫn |
| Cổng bận | Dừng đúng server cũ bằng Ctrl+C, không kill process khác |
| Thiếu key/placeholder/hai key khác nhau | Điền cùng Publishable Key trong hai `.env`, chạy start lại |
| Health 200, readiness 503 | Kiểm tra key, mạng và trạng thái Supabase. Timeout mẫu 3 giây, có thể chỉnh `SUPABASE_TIMEOUT_SECONDS` trong khoảng 0.1–10; không bỏ Auth/RLS |
| Không vào được giảng viên/Admin | Admin phải cấp vai trò tương ứng; đăng ký không tự nâng quyền |
| Email/recovery không quay về local | Người quản lý kiểm tra redirect/Auth theo [AUTHENTICATION.md](docs/AUTHENTICATION.md); setup không sửa remote |
| Cài dependency lỗi mạng | Kiểm tra Internet/proxy rồi chạy setup lại; `.env` hiện có vẫn được giữ |

## Cấu trúc và tài liệu

```text
backend/                FastAPI, Pydantic, API, tests, lockfile Python
frontend/               React + TypeScript + Vite + Tailwind
supabase/migrations/    Migration đã triển khai; không chạy lại khi clone
docs/                   Kiến trúc, database, API, tiến độ, evidence
setup.ps1               Cài môi trường local theo lockfile
start.ps1               Mở hai terminal chạy website
```

- [AGENTS.md](AGENTS.md), [kiến trúc](docs/ARCHITECTURE.md), [tiến độ](docs/IMPLEMENTATION_STATUS.md)
- [Backend](backend/README.md), [Frontend](frontend/README.md), [Auth](docs/AUTHENTICATION.md)
- [Admin](docs/ADMIN_MANAGEMENT.md), [Khóa học](docs/INSTRUCTOR_COURSES.md), [Curriculum](docs/COURSE_CURRICULUM.md)
- [Database design](docs/DATABASE_DESIGN.md), [ERD](docs/DATABASE_ERD.md)
- [Rà soát chia sẻ và kiểm thử Windows](docs/SHARING_AUDIT.md)

`docs/evidence/` là snapshot schema/kết quả theo thời điểm khảo sát, không phải backup dữ liệu hiện tại hoặc cấu hình để import. `.vscode/mcp.json` chỉ dành cho công cụ AI của lập trình viên; website không dùng MCP, không cần cài hoặc đăng nhập MCP. OAuth/token cá nhân không được lưu trong repository. Không đưa `.env`, mật khẩu, token, Service Role Key hoặc AI key vào Git.

Các thay đổi chuẩn bị Windows lần này chưa được tự commit/push. Người quản lý cần review và đưa lên GitHub trước khi thành viên khác clone được script mới.

