# Xác thực và phân quyền — Phase 03

**Bổ sung trong Phase 04:** đã có một tài khoản do người dùng đăng ký và xác nhận email thật; trigger tạo HOC_VIEN và backend /me trả 200 bằng JWT hosted. Người dùng sau đó cho phép cấp ADMIN đầu tiên, các GET Admin thật đã trả 200. Phần NOT RUN của Phase 03 bên dưới là lịch sử khi kết thúc phase; chưa tự suy rộng thành đã nghiệm thu recovery/logout hoặc mọi vai trò qua HTTP. Chi tiết tại [ADMIN_MANAGEMENT.md](ADMIN_MANAGEMENT.md).

Cập nhật 13/12/2026. Phần ứng dụng đã triển khai và kiểm thử tự động; nghiệm thu Auth hosted qua hộp thư thật còn **NOT RUN**. Không phát triển khóa học, AI hoặc thay thuật toán chấm điểm/BKT.

## Luồng giao tiếp

```mermaid
sequenceDiagram
    participant UI as React / Supabase JS
    participant Auth as Supabase Auth
    participant API as FastAPI
    participant DB as PostgREST / PostgreSQL
    UI->>Auth: signUp / signInWithPassword / refresh / recovery
    Auth-->>UI: Session hoặc yêu cầu xác nhận email
    UI->>API: GET /api/v1/me + Bearer access token
    API->>Auth: JWKS (cache) + GET /user
    API->>DB: ho_so_cua_toi() bằng JWT người gọi
    DB-->>API: Hồ sơ, vai trò và trạng thái hiện tại của chính người gọi
    API-->>UI: Profile DTO hoặc 401 / 403 / 503
    UI->>API: PATCH /api/v1/me (thuộc tính được phép)
    API->>DB: PATCH nguoi_dung theo subject đã xác minh + RLS
```

Supabase Auth lưu mật khẩu. Frontend gọi SDK trực tiếp, không chuyển mật khẩu qua FastAPI. Đăng ký chỉ gửi metadata `ho_ten`; trigger `private.dong_bo_auth()` cấp vai trò học viên, không tin metadata khai báo vai trò. Không tạo bảng tài khoản, tài khoản Admin mặc định hoặc API tự cấp quyền.

JWT được xác minh chữ ký bằng PyJWT/cryptography, cho phép ES256/RS256, kiểm tra issuer chính xác của project, audience `authenticated`, `exp`, `iat`, UUID subject và role hệ thống `authenticated`; từ chối anonymous user. JWKS hiện tại của project là ES256. Không chấp nhận HS256/alg none hoặc URL khóa do token chỉ định. Cache JWKS 300 giây; kid mới có thể làm mới sau 10 giây để hạn chế request giả gây tải. Trường hợp vừa xoay khóa trong cửa sổ này có thể cần thử lại. Sau kiểm tra chữ ký, backend gọi Auth `/user` để kiểm tra người dùng còn tồn tại và khớp subject.

Vai trò nghiệp vụ lấy từ `nguoi_dung JOIN vai_tro` mỗi request, không dùng `user_metadata`/localStorage/role do client gửi. `BI_KHOA` nhận 403 trước endpoint được bảo vệ. Frontend đọc lại hồ sơ khi đổi token, tải lại trang hoặc quay về cửa sổ; backend vẫn là nơi thực thi quyền trên mọi request. Không cache hồ sơ tại backend. Lỗi Auth/database không cho phép mở dashboard.

## API và routes

| API | Quyền / kết quả |
|---|---|
| GET `/api/v1/me` | JWT hợp lệ, tài khoản hoạt động; chỉ trả hồ sơ bản thân |
| PATCH `/api/v1/me` | Chỉ `full_name` (bắt buộc), `level`, `learning_goal`, `biography`; JSON field khác bị từ chối 422 |
| GET `/api/v1/auth/access/learning` | Chỉ HOC_VIEN |
| GET `/api/v1/auth/access/teaching` | Chỉ GIANG_VIEN |
| GET `/api/v1/auth/access/administration` | Chỉ ADMIN |

Ba endpoint access chỉ kiểm tra scope vai trò, chưa có nghiệp vụ dashboard. Phase này Admin không tự động vào workspace giảng viên/học viên; quyền quản trị dữ liệu ở phase sau phải khai báo riêng. Endpoint `/me` không nhận user_id để truy cập hồ sơ khác. Email/role/status không thuộc DTO cập nhật. Trả lỗi chuẩn, không phản chiếu upstream body/password/token; các response Auth thành công và lỗi 401/403 có `Cache-Control: no-store`. CORS thêm PATCH, cho phép Authorization, không dùng cookie cross-origin.

Public Auth: `/dang-ky`, `/dang-nhap`, `/quen-mat-khau`, `/dat-lai-mat-khau`, `/xac-thuc/callback`. Protected: `/ho-so` cho cả ba vai trò; `/hoc-tap/*` cho học viên; `/giang-day` cho giảng viên; `/quan-tri` cho Admin. `/khong-gian` điều hướng theo vai trò đã xác minh. Sai quyền đến `/khong-co-quyen`; bị khóa đến `/tai-khoan-bi-khoa`. Return path chỉ cho phép các route nội bộ thuộc vai trò, chống open redirect.

## Cấu hình và chạy Windows

Giữ các bước virtualenv/pip hashes ở [backend README](../backend/README.md) và npm ci ở [frontend README](../frontend/README.md). Backend dùng `SUPABASE_URL`, `SUPABASE_PROJECT_REF`, `SUPABASE_PUBLISHABLE_KEY` sẵn có; không thêm service_role. Frontend `.env` cần:

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
VITE_SUPABASE_URL=https://derkuplzvtyulpobwyew.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_replace_with_your_key
```

Đây là URL/publishable key public, được nhúng vào bundle. Không dùng secret/service_role/token/mật khẩu trong biến VITE_*. File `.env` local được ignore. Khởi động lại Vite sau khi đổi biến môi trường. Backend vẫn dùng HTTPX, thêm `PyJWT[crypto]==2.15.1`; frontend dùng `@supabase/supabase-js==2.120.0`, có lockfile.

Chạy hai terminal từ root:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

```powershell
Set-Location frontend
npm.cmd run dev
```

## Email, PKCE và giới hạn phiên

Đã đọc Auth settings hosted: email/password bật, signup bật, **email confirmation bật**. Chưa có quyền/công cụ xác nhận SMTP, Site URL hay redirect allowlist; không thay các setting này. Cần quản trị viên kiểm tra [URL Configuration](https://supabase.com/dashboard/project/derkuplzvtyulpobwyew/auth/url-configuration) và [Email provider](https://supabase.com/dashboard/project/derkuplzvtyulpobwyew/auth/providers).

Cho môi trường local đang dùng, cần cho phép chính xác hai redirect `http://127.0.0.1:5173/xac-thuc/callback` và `http://127.0.0.1:5173/dat-lai-mat-khau`. Nếu chọn localhost, thêm hai URL tương ứng và dùng nhất quán hostname khi yêu cầu/mở email; không trộn localStorage giữa localhost và 127.0.0.1. Production cần hostname HTTPS riêng và cấu hình tương ứng, không dùng wildcard rộng.

SDK dùng PKCE, lưu verifier/phiên theo origin. Email phải mở trong cùng trình duyệt đã yêu cầu. Callback đổi `code` lấy session, xóa query khỏi thanh địa chỉ, chống trao đổi code hai lần do StrictMode. Recovery chỉ mở form khi có phiên khôi phục/code đổi thành công; `updateUser({password})`, rồi đăng xuất. Email gửi thành công chỉ hiển thị hướng dẫn chung, không tiết lộ tài khoản có tồn tại hay không. Nếu đổi mật khẩu thành công nhưng logout lỗi, UI thông báo thử đăng nhập lại thay vì khẳng định toàn luồng thành công.

Session restore/auto-refresh dùng SDK; UI không tự lưu mật khẩu. Access/refresh token được SDK lưu trong localStorage cho SPA này, nên cần giữ chống XSS và tránh script không tin cậy. Chưa triển khai mô hình BFF/HttpOnly cookie. Logout gọi SDK signOut, xóa phiên client; JWT đã cấp có thể còn hiệu lực đến expiry theo [cơ chế session của Supabase](https://supabase.com/docs/guides/auth/sessions). `/user` không được coi là bằng chứng mọi access token đã bị thu hồi ngay sau logout. Nghiệp vụ nhạy cảm cần kiểm tra session/revocation riêng ở phase tương ứng. Tài khoản bị khóa trong `nguoi_dung` vẫn bị backend/RLS chặn dù JWT còn hạn.

## Migration đã được duyệt

`20261213142705_ho_so_cua_toi.sql` đã áp dụng lên đúng project sau khi người dùng cho phép. CLI ban đầu tạo file `20261213142326_ho_so_cua_toi.sql`; MCP ghi phiên bản remote 20261213142705, file được đổi tên để khớp lịch sử remote. Không áp dụng lần hai.

Migration chỉ thêm public RPC invoker và hàm private definer đọc chính `auth.uid()`, search_path rỗng, không nhận ID, chỉ authenticated có EXECUTE. Cần definer private vì quyền SELECT cấp cột hiện hữu không cho client đọc email/role/status; không mở SELECT toàn bảng hoặc đổi quyền ghi. Trạng thái khóa của chính mình được trả để backend hiển thị đúng 403. Không thêm bảng/cột, không đổi RLS, không sửa trigger hay grader/BKT.

Database mới nên áp dụng **toàn bộ migration theo thứ tự**, gồm baseline và RPC này. File schema khởi tạo/builder baseline vẫn giữ nguyên; chỉ chạy baseline hoặc `supabase_hoc_tap_thong_minh.sql` sẽ thiếu RPC Phase 03. Không chạy lại file khởi tạo lên hosted đang có dữ liệu.

## Kiểm thử và nghiệm thu

Kết quả chi tiết tại [IMPLEMENTATION_STATUS.md mục 12](IMPLEMENTATION_STATUS.md#12-phase-03--authentication-and-authorization). Unit/API tests ký JWT ES256 bằng khóa sinh trong RAM; browser fixtures chỉ mock transport Auth/profile, có nhãn riêng, không giả dữ liệu khóa học. Các test này không chứng minh SMTP/redirect/JWT người dùng hosted đã hoạt động.

`supabase/tests-auth-profile-hosted.sql` chạy bằng authenticated/anon trên DB thật, fixture rollback, kiểm tra trigger, role, cập nhật hồ sơ, chống nâng quyền, khóa tài khoản và cô lập người dùng. Đây là database role test, không phải đăng ký HTTP. Không lưu user thử. Hai lần probe đăng ký bằng email reserved `example.com` bị HTTP 400; lần có API-version header xác nhận `email_address_invalid`, không tạo tài khoản. Lỗi này không chứng minh SMTP hỏng hoặc đăng ký cho email thật không hoạt động.

Còn cần nghiệm thu với một hộp thư kiểm thử có thể nhận email: đăng ký → xác nhận → đăng nhập → reload phiên → sửa hồ sơ → đăng xuất; quên mật khẩu → mở email đúng origin → đổi mật khẩu → đăng nhập lại; kiểm tra thật với tài khoản giảng viên/Admin do quản trị viên cấp. Không tự tắt confirmation, tạo email thật ngẫu nhiên hoặc tự cấp quyền để vượt bước này. Dừng ở Phase 03, chưa chuyển sang nghiệp vụ tiếp theo.
