# Backend FastAPI — Phase 01–06

FastAPI/Python 3.13, API `/api/v1`, Pydantic settings/DTO, CORS allowlist, request ID, application log JSON và lỗi tập trung. Kết nối Supabase qua HTTPX/Data API bằng **modern publishable key**. Phase 03 thêm xác minh JWT, hồ sơ và phân quyền; không có nghiệp vụ khóa học, AI hoặc chấm điểm/BKT Python. Luồng/cấu hình và giới hạn nghiệm thu tại [AUTHENTICATION.md](../docs/AUTHENTICATION.md).

Phase 04 thêm `/api/v1/admin`: 13 thao tác quản lý người dùng và danh mục, DTO/validation, repository gọi RPC hẹp hoặc CRUD bằng JWT người gọi và RLS. Không thêm service_role hoặc dependency mới. Hợp đồng và hướng dẫn tại [ADMIN_MANAGEMENT.md](../docs/ADMIN_MANAGEMENT.md); OpenAPI local hiển thị đầy đủ.

Phase 05 thêm 8 thao tác `/api/v1/instructor`: GET/POST courses, GET/PATCH/DELETE courses/{id}, PATCH courses/{id}/status và GET fields/tags. Tái sử dụng current_user/require_roles, chỉ GIANG_VIEN hoạt động; lọc owner từ subject và RPC ghi transaction kiểm tra quyền/revision. Không fetch ảnh qua server, thêm service_role hay dependency. DTO/lỗi/quy tắc trạng thái tại [INSTRUCTOR_COURSES.md](../docs/INSTRUCTOR_COURSES.md).

Trong nghiệm thu Phase 05, mạng local gặp ConnectTimeout: backend/.env đang đặt SUPABASE_TIMEOUT_SECONDS=5, default code vẫn 3 (giới hạn 0,1–10). Auth gateway chỉ log exception_type và nhóm tác vụ an toàn, không log lỗi/credential thô. Frontend dành 20 giây cho request có token, không tự retry các thao tác ghi để tránh tạo trùng khi phản hồi mất.

## Chạy trên Windows / PowerShell

Phase 06 bổ sung GET `courses/{course_id}/curriculum` và POST `courses/{course_id}/curriculum/commands` dưới `/api/v1/instructor`. DTO command phân biệt 9 loại thao tác theo op; transaction/RLS/revision bảo vệ ownership, thứ tự, DAG và lịch sử. Thời lượng theo phút. Hợp đồng và migration tại [COURSE_CURRICULUM.md](../docs/COURSE_CURRICULUM.md). Không thêm dependency/service_role hoặc triển khai bài kiểm tra/AI.

Từ root project, thực hiện:

```powershell
Set-Location backend
python --version
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --index-url https://pypi.org/simple --require-hashes -r requirements-dev.txt
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Yêu cầu Python **3.13.x**; nếu `python` đang trỏ phiên bản khác, dùng `py -3.13 -m venv .venv`. Không cần activate virtualenv, không thay ExecutionPolicy và không cài vào Python toàn cục. Không cần Docker cho backend này.

Mở `backend/.env`, đặt `SUPABASE_PUBLISHABLE_KEY` bằng publishable key của project. Placeholder trong `.env.example` không phải key dùng được. `.env` local đã được cấu hình khi kiểm tra Phase 01 trên máy này; không ghi đè nếu muốn giữ cấu hình. Không dùng service_role, secret key, access token, database password hoặc Gemini key cho foundation.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Giữ terminal này để server chạy; **Ctrl+C** dừng server và đóng HTTP client qua lifespan. Mở terminal thứ hai:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health/ready
Start-Process http://127.0.0.1:8000/docs
```

Lệnh Start-Process chỉ là tùy chọn tự mở trình duyệt trên máy; cũng có thể nhập URL thủ công. Nếu port 8000 đã có dịch vụ khác, chọn port khác bằng `--port`, không dừng tiến trình của người khác. Chỉ bind loopback cho demo local. Đây không phải cấu hình triển khai production.

## Cấu hình

Pydantic đọc `.env` theo đường dẫn cố định thư mục backend, không phụ thuộc current directory. Environment variables của process ưu tiên hơn `.env`. Thiếu cấu hình bắt buộc/sai target hoặc có trường lạ trong dotenv làm startup thất bại; không âm thầm dùng key mặc định. Settings che input trong thông báo validation.

| Biến | Ý nghĩa |
|---|---|
| APP_ENV | development/test/production; mặc định development; production tắt docs/OpenAPI |
| LOG_LEVEL | DEBUG/INFO/WARNING/ERROR; mặc định INFO |
| CORS_ORIGINS | Mảng JSON các origin HTTP(S) cụ thể; không wildcard/path/credentials; ví dụ localhost:5173 trong file mẫu |
| SUPABASE_PROJECT_REF | Bắt buộc, 20 chữ thường; project hiện tại `derkuplzvtyulpobwyew` |
| SUPABASE_URL | Bắt buộc, HTTPS host `<project_ref>.supabase.co`, không userinfo/path/query/fragment hoặc port khác 443 |
| SUPABASE_PUBLISHABLE_KEY | Bắt buộc, SecretStr, dạng `sb_publishable_...`; **legacy anon JWT và secret/service_role không được adapter này chấp nhận** |
| SUPABASE_TIMEOUT_SECONDS | 0.1–10 giây, mặc định 3; timeout từng thao tác HTTP, không phải SLA tổng request |

Không đưa `.env` vào Git. `.env.example` chỉ có placeholder key. HTTPX client dùng lại pool trong một lifespan, đóng khi shutdown; không auto retry, không follow redirect. Kiểm tra syntax của publishable key chỉ nhằm chặn cấu hình nhầm, không xác thực key; readiness với Supabase mới xác nhận key/query dùng được.

## API hiện có

| API | Kết quả |
|---|---|
| `GET /api/v1/health` | 200: `{"status":"ok","service":"e-learning-backend","version":"0.1.0"}`. Chỉ kiểm tra tiến trình/API, không gọi Supabase |
| `GET /api/v1/health/ready` | 200: `{"status":"ready","checks":{"supabase":"ok"}}`; lỗi dependency → 503 |
| `GET /api/v1/me` | Hồ sơ bản thân, cần Bearer JWT và tài khoản hoạt động |
| `PATCH /api/v1/me` | Cập nhật full_name/level/learning_goal/biography; cấm field khác |
| `GET /api/v1/auth/access/learning` | Chỉ HOC_VIEN |
| `GET /api/v1/auth/access/teaching` | Chỉ GIANG_VIEN |
| `GET /api/v1/auth/access/administration` | Chỉ ADMIN |
| `GET /docs`, `/openapi.json` | Tài liệu hợp đồng, chỉ bật ngoài production |

Readiness gửi đúng một GET tới `/rest/v1/linh_vuc?select=id&limit=1` bằng publishable key. Kết quả rỗng vẫn hợp lệ. Probe kiểm tra đường truyền HTTPS → Supabase Gateway → PostgREST → truy vấn SELECT có quyền anon; không đọc thông tin cá nhân, không ghi dữ liệu và không gọi RPC nghiệp vụ. Nó không chứng minh toàn bộ 31 bảng/RPC/Auth/Storage hoạt động, không kiểm tra JWT người dùng hoặc quyền service_role.

Login/signup/logout/recovery gọi Supabase JS từ frontend; backend không nhận hoặc lưu mật khẩu. Backend dùng HTTPX + PyJWT[crypto], không cần SDK Python, PostgreSQL connection string, service_role hoặc migration runner. Role/status lấy mới từ RPC ho_so_cua_toi bằng JWT người dùng; không tin user_metadata. Thiếu/sai/hết hạn token → 401, sai role/bị khóa → 403, upstream lỗi → 503. CRUD thông tin khóa học nằm ở router instructor; chưa có API quản lý nội dung hoặc AI.

### Lỗi và log

Lỗi API có envelope:

```json
{
  "error": {
    "code": "DEPENDENCY_UNAVAILABLE",
    "message": "Dịch vụ dữ liệu chưa sẵn sàng.",
    "details": [],
    "request_id": "correlation-id"
  }
}
```

404/405, request validation 422, dependency 503 và exception 500 đều theo hợp đồng chung. Chi tiết validation chỉ gồm `location`/`type`, bỏ input/ctx/message có thể chứa dữ liệu nhạy cảm. Không trả upstream response, URL, stack trace hoặc nội dung exception nội bộ. Test-only validation/error routes chỉ gắn trong test app, không có trong server/OpenAPI thực.

Request thường có `X-Request-ID` trong response, tương ứng log/error body. Chấp nhận ID đầu vào dài 1–64, chữ/số/`.`/`_`/`-`; ID khác được thay UUID. Application log JSON ra stdout gồm event, timestamp UTC, request ID, method, route template, status và thời lượng; không log body, query string, Authorization, apikey hoặc nội dung lỗi upstream. Tắt HTTPX INFO URL logs, chạy Uvicorn với `--no-access-log` để tránh access log khác ghi raw URL. Log startup của Uvicorn vẫn có định dạng riêng.

CORS là allowlist origin, cho GET/POST/PATCH/DELETE, expose `X-Request-ID`, không credential cookies. CORS không phải cơ chế Auth và không chặn client ngoài trình duyệt. Preflight OPTIONS do CORSMiddleware xử lý trước router/request middleware, dùng response CORS của Starlette (không thuộc JSON envelope/log request thông thường). GET lỗi 500 vẫn có CORS nếu origin được phép. Phase nghiệp vụ sau phải cập nhật method allowlist có chủ đích.

## Cấu trúc

```text
app/
  main.py                  ASGI entrypoint, load settings
  factory.py               app factory/lifespan/middleware
  api/dependencies.py      dependency truy cập connection
  api/v1/router.py          /api/v1
  api/v1/routers/health.py  liveness/readiness
  core/                    config, lỗi, middleware, logging
  integrations/supabase.py  probe Data API chỉ đọc
  schemas/common.py        Pydantic response/error DTO
tests/                     config, HTTP, dependency failures, opt-in live probe
pyproject.toml              nguồn dependency + lint/typecheck/test config
requirements.txt           runtime lock có SHA-256
requirements-dev.txt       runtime + dev lock, ràng buộc cùng runtime lock
.env.example               mẫu không chứa key thật
```

Phase 03 thêm api/auth_dependencies.py, api/v1/routers/auth.py, schemas/auth.py, integrations/auth.py và tests/test_auth.py. Các lớp nghiệp vụ/AI được bổ sung ở phase tương ứng, tái sử dụng grader/BKT trong DB.

## Kiểm thử và kiểm tra chất lượng

Từ `backend/`:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m ruff format --check app tests
.\.venv\Scripts\python.exe -m mypy app
.\.venv\Scripts\python.exe -m pip check
```

Mặc định test dùng HTTPX MockTransport, không mạng và không đọc `.env` thật; test live bị skip. ASGI test giữ lifespan và request trong cùng event loop qua AnyIO/ASGITransport, không dùng Starlette TestClient deprecated hoặc thêm HTTP library trùng chức năng. Test validation/lỗi dùng route fixture riêng, không thêm API giả vào production.

Để kiểm tra **read-only** với Supabase thật đã cấu hình:

```powershell
$env:RUN_LIVE_SUPABASE = "1"
.\.venv\Scripts\python.exe -m pytest -q -m live
Remove-Item Env:\RUN_LIVE_SUPABASE
```

Xem kết quả Phase 01 và Phase 03 trong [IMPLEMENTATION_STATUS.md](../docs/IMPLEMENTATION_STATUS.md). Test backend mặc định offline; RUN_LIVE_SUPABASE=1 bật health thật. Test RPC Phase 03 riêng tại supabase/tests-auth-profile-hosted.sql dùng fixture rollback trên đúng project. Readiness timeout/401/403/404/429/5xx, response sai định dạng hoặc redirect đều trả 503, liveness vẫn 200.

## Cập nhật dependency có kiểm soát

`pyproject.toml` pin dependency trực tiếp; cả hai requirements là lock transitive với hash, sinh cho Python 3.13. Không sửa lock bằng tay. Cài runtime bằng `requirements.txt`; development bằng `requirements-dev.txt`. Chỉ khi chủ động đổi dependency:

```powershell
.\.venv\Scripts\python.exe -m piptools compile --strip-extras --generate-hashes --no-emit-index-url --no-emit-trusted-host --index-url https://pypi.org/simple --output-file requirements.txt pyproject.toml
.\.venv\Scripts\python.exe -m piptools compile --extra dev --strip-extras --allow-unsafe --constraint requirements.txt --generate-hashes --no-emit-index-url --no-emit-trusted-host --index-url https://pypi.org/simple --output-file requirements-dev.txt pyproject.toml
```

pip-tools 7.7.0 đã có trong dev lock. Hai lock phải được review và test cùng nhau. Không tự động nâng package khi server khởi động. Environment đã kiểm thử là Windows/Python 3.13; chưa kiểm chứng nền tảng/phiên bản Python khác.
