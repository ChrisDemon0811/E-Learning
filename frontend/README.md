# Frontend React — Phase 02–06

React + TypeScript + Vite + Tailwind CSS, giao diện tiếng Việt. **Luma là tên giao diện tạm**, tách khỏi thương hiệu LearningVN. Phase 03 thêm Supabase Auth, hồ sơ và bảo vệ dashboard theo ba vai trò. Hướng dẫn email, PKCE, API và giới hạn kiểm thử tại [AUTHENTICATION.md](../docs/AUTHENTICATION.md).

Phase 04 thêm module administration, sidebar và các trang `/quan-tri/*` quản lý người dùng/lĩnh vực/thẻ qua FastAPI, không hardcode dữ liệu trong ứng dụng. Chi tiết tại [ADMIN_MANAGEMENT.md](../docs/ADMIN_MANAGEMENT.md). Chỉ tài khoản ADMIN hoạt động vào được, backend/RPC kiểm tra lại quyền trên từng request.

Phase 05 thêm features/teaching: `/giang-day` và `/giang-day/khoa-hoc` là danh sách khóa học của giảng viên; `/tao-moi`, `/:courseId`, `/:courseId/chinh-sua` cho tạo/chi tiết/sửa. Có nhiều thẻ, cấp độ, lĩnh vực, ảnh URL HTTPS, trạng thái, xác nhận ẩn/xóa và kiểm tra bản sửa cũ. Danh mục/query/metadata lấy từ API thật. useApiData, Pagination/ResourceState được đưa sang shared để Admin và giảng viên dùng chung, giữ re-export tương thích. Hợp đồng/cách demo tại [INSTRUCTOR_COURSES.md](../docs/INSTRUCTOR_COURSES.md).

Phase 06 thêm Curriculum Editor lazy ở `/:courseId/noi-dung`, chương/chủ đề/bài học, thứ tự transaction, tiên quyết và preview; migration được phê duyệt đã áp dụng và test hosted rollback PASS. Dữ liệu thật qua FastAPI, không thêm dependency, bucket hoặc UI upload. Xem [COURSE_CURRICULUM.md](../docs/COURSE_CURRICULUM.md). Chưa phát triển đăng ký học, upload PDF, bài kiểm tra hoặc AI.

## Chạy trên Windows / PowerShell

Yêu cầu Node.js 24.x trở lên phù hợp engines của các dependency; đã kiểm tra Node 24.18.0/npm 11.16.0 trên Windows. Dùng npm và lockfile riêng của frontend; không ghi đè package root dành cho công cụ database.

Terminal thứ nhất, từ root project, chạy backend Phase 01 đã cấu hình:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Nếu chưa có virtualenv/config backend, làm theo [backend README](../backend/README.md). Frontend chỉ dùng publishable key, không dùng secret/service_role của server.

Terminal thứ hai, từ root project:

```powershell
Set-Location frontend
npm.cmd ci
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
npm.cmd run dev
```

Mở **http://127.0.0.1:5173**. Vite dùng strictPort để không âm thầm chuyển sang port chưa được CORS backend cho phép. Nếu port đang bận, không tự dừng tiến trình của người khác. Dừng từng server bằng Ctrl+C.

Frontend mặc định nối `http://127.0.0.1:8000/api/v1`. Nếu cần URL khác:

```powershell
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Điền `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` trong `.env`, khởi động lại Vite. `VITE_API_BASE_URL` có default local như trên. Biến VITE_* là public và được nhúng vào build; **không đặt secret/service_role/access token/AI key vào đây**. URL API cần HTTP(S), kết thúc `/api/v1`, không userinfo/query/fragment. Production deploy tương lai phải cấu hình API origin thực và CORS phù hợp, không giữ URL loopback. URL Supabase yêu cầu HTTPS host project, key hiện dùng dạng sb_publishable_.

## Trang và phạm vi hiện tại

| Route | Nội dung |
|---|---|
| `/` | Public landing: định hướng việc học, điều hướng và vùng nội dung đang chuẩn bị |
| `/khoa-hoc` | Danh mục khung, empty state; không gọi API khóa học chưa tồn tại |
| `/lo-trinh` | Giới thiệu hướng trải nghiệm, không có thuật toán/lộ trình cá nhân |
| `/ve-luma` | Giới thiệu giao diện tạm và phạm vi |
| `/trang-thai` | Kết nối health/readiness thật, loading/error/retry và toast |
| `/hoc-tap` | Dashboard preview, không giả người dùng, điểm, tiến độ hoặc khóa học |
| `/hoc-tap/khoa-hoc` | Trang khung khóa học cá nhân |
| `/hoc-tap/nang-luc` | Trang khung năng lực, không số liệu/biểu đồ giả |
| `/hoc-tap/lo-trinh` | Trang khung lộ trình cá nhân |
| `/hoc-tap/goi-y` | Trang khung gợi ý |
| `/giang-day`, `/giang-day/khoa-hoc` | Danh sách quản lý khóa học thật của giảng viên |
| `/quan-tri` | Tổng quan quản trị và thống kê người dùng thật |
| `/quan-tri/nguoi-dung`, `/quan-tri/nguoi-dung/:userId` | Danh sách/thống kê/chi tiết/quyền người dùng thật qua FastAPI |
| `/quan-tri/linh-vuc`, `/quan-tri/the` | Quản lý lĩnh vực và thẻ, xác nhận xóa, xử lý tham chiếu |
| `/dang-nhap`, `/dang-ky` | Đăng nhập và đăng ký học viên bằng Supabase Auth |
| `/quen-mat-khau`, `/dat-lai-mat-khau` | Yêu cầu email và đặt lại mật khẩu bằng PKCE |
| `/xac-thuc/callback` | Đổi code xác nhận email lấy session, xóa query khỏi URL |
| `/ho-so` | Hồ sơ bản thân từ FastAPI, cập nhật thuộc tính được phép |
| `/khong-gian` | Điều hướng theo role đã xác minh |
| `/khong-co-quyen`, `/tai-khoan-bi-khoa` | Trạng thái từ chối quyền / tài khoản bị khóa |
| Đường dẫn khác | Trang 404, có link về trang chủ |

Dashboard đã được bảo vệ: học viên vào /hoc-tap/*, giảng viên vào /giang-day, Admin vào /quan-tri, cả ba được xem /ho-so. Backend xác minh JWT và đọc role/status mới từ DB; guard giao diện không thay thế quyền backend/RLS. Không có tài khoản hardcode hoặc dữ liệu khóa học giả. SDK dùng localStorage lưu phiên thật, không tự lưu mật khẩu. Số 01–03 trên landing chỉ là thứ tự giới thiệu; minh họa là trang trí, không phải dữ liệu học tập.

BrowserRouter hỗ trợ deep link và dấu `/` cuối đường dẫn. Server triển khai SPA tương lai cần fallback đường dẫn UI về index.html; không fallback `/api` thành HTML. Chưa cấu hình deployment production.

## Thiết kế và component

- Màu chính xanh đậm `#164d3f`, nền kem `#fafaf7`, chữ `#202d29`, nền phụ sage/peach/lavender. Token màu/radius/ring/spacing ở `src/styles.css`, ánh xạ sang Tailwind qua `@theme inline`.
- Font **Be Vietnam Pro**, self-host trong bundle qua Fontsource, gồm subset Latin và tiếng Việt, weight 400/500/600/700. Không yêu cầu tải Google Fonts runtime.
- Spacing có thang 4/8/12/16/24/32/48/64 px; container tối đa 1200px, responsive. Breakpoint thu gọn header/sidebar và mở menu dialog thay vì ép bảng desktop lên mobile.
- Public header/nav/footer; dashboard sidebar/header/footer và breadcrumb, nhận biết active route, title theo trang, skip link/focus-visible/reduced-motion.
- Primitive local theo quy ước **shadcn/ui**: Button (CVA + Radix Slot), Badge, Card, Skeleton, Sheet (Radix Dialog); `components.json` và alias `@/` đã cấu hình. Component đã được điều chỉnh theo design system, không chạy CLI ghi đè theme. Radix xử lý focus trap/Escape/return focus, Sonner xử lý notification.
- EmptyState, ErrorState, LoadingState, FrameNotice và ErrorBoundary dùng chung. Không tạo gallery trạng thái giả trên giao diện sản phẩm; loading/error/retry thể hiện từ kết nối thật. Các phản hồi mô phỏng chỉ nằm trong test có nhãn.

Tham khảo [LearningVN](https://learningvn.com/) bằng trình duyệt ở phần điều hướng khám phá, cách nhóm nội dung và dẫn người học sang hành trình học. Không dùng logo, ảnh, CSS, văn bản khóa học, khóa học hay thống kê của LearningVN. Nội dung thương mại/đăng ký của trang tham khảo không được đưa vào foundation này.

## API client và trạng thái kết nối

`src/shared/api/client.ts` dùng fetch GET/POST/PATCH/DELETE, Bearer token chỉ khi được truyền rõ ràng, không cookie, timeout 8 giây cho public probe, 20 giây khi có Bearer token, AbortController và cleanup, cache no-store. URL được validate; response dùng type guard runtime, không chỉ ép kiểu TypeScript. Lỗi HTTP/network/timeout/invalid response có ApiError riêng; không phản chiếu raw upstream body/URL nội bộ ra UI. Response HTTP lỗi có thể giữ request ID trong object lỗi để phục vụ chẩn đoán, không hiển thị dữ liệu nhạy cảm.

`health.ts` ánh xạ đúng backend hiện có:

- `GET /api/v1/health`: status ok, service e-learning-backend, version.
- `GET /api/v1/health/ready`: status ready, checks.supabase ok.

Trang `/trang-thai` chỉ hiện thành công khi cả hai hợp đồng hợp lệ. Kiểm tra khi mở trang hoặc người dùng bấm thử lại, không polling liên tục. Cleanup hủy request khi rời trang/thử lại; không ghi đè UI bằng kết quả cũ. AuthProvider gọi /me bằng JWT, khôi phục/refresh session qua SDK; profile PATCH chỉ gửi bốn thuộc tính. Phase 05 thêm CRUD metadata khóa học qua API instructor, chưa có pipeline AI.

Backend cho phép `http://127.0.0.1:5173` và `http://localhost:5173`; Phase 03 thêm PATCH vào CORS. Preview dùng port 4173 nên muốn kiểm tra API ở preview phải chủ động cấu hình thêm origin phù hợp ở backend; không dùng proxy che lỗi CORS. Kiểm tra tích hợp được thực hiện trực tiếp giữa 5173 và 8000.

## Cấu trúc

```text
src/app/                    Router, layouts, navigation, ErrorBoundary
src/features/public/        Landing, catalog/path/about frames, 404
src/features/dashboard/     Dashboard và các trang khung
src/features/system/        Kết nối health/readiness thật
src/shared/api/             fetch client, health DTO/type guards, unit tests
src/shared/components/ui/   Primitives theo quy ước shadcn/ui
src/shared/components/      Brand, states dùng chung
src/shared/lib/             cn/clsx/tailwind-merge
src/styles.css              Design tokens + Tailwind + responsive style
tests/foundation.spec.ts    Browser/integration/accessibility checks
```

## Lệnh kiểm tra

Từ `frontend/`:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run format:check
npm.cmd test
npm.cmd run build
```

Vitest sử dụng mock fetch cho transport, không giả khóa học. Kiểm tra trình duyệt bằng Chromium:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

**Full E2E cần backend 8000 đang chạy và cấu hình Supabase hợp lệ trong backend/frontend .env.** Playwright tự khởi động/reuse Vite 5173. Auth/profile transport fixtures ở tests/fixtures/auth.ts chỉ phục vụ test, không tạo user hosted; test JWT chữ ký thật nằm ở backend. Test health/CORS thật không mock. Kiểm tra responsive 390/768/1440px, mobile menu/bàn phím, route/404/trailing slash, trạng thái lỗi/retry, Auth/session/profile/role/lock, PKCE và axe WCAG A/AA. Không coi fixture email là bằng chứng gửi thư thật hoặc chứng nhận accessibility đầy đủ.

Build ra `dist/` (ignore). Để xem build:

```powershell
npm.cmd run preview
```

Mở http://127.0.0.1:4173; lưu ý CORS ở trên. `node_modules`, `dist`, `test-results`, `playwright-report` và `.env` không đưa vào Git. Lockfile có version chính xác; TypeScript 6.0.3 được chọn theo peer range của typescript-eslint, không dùng --force/--legacy-peer-deps để bỏ qua xung đột.

Kết quả chạy và giới hạn hiện tại được ghi tại [IMPLEMENTATION_STATUS.md](../docs/IMPLEMENTATION_STATUS.md). Phase 06 thêm route lazy `/giang-day/khoa-hoc/:courseId/noi-dung`, mở từ Chi tiết → Biên tập nội dung; cây chương/chủ đề/bài học, sắp xếp, tiên quyết và xem trước bằng dữ liệu thật. Hợp đồng tại [COURSE_CURRICULUM.md](../docs/COURSE_CURRICULUM.md). Giữ tài khoản Admin và GIANG_VIEN riêng. Dừng sau Phase 06, chưa triển khai đăng ký học, upload PDF, bài kiểm tra hoặc AI. API client hỗ trợ GET/POST/PATCH/DELETE và query parameters được URL-encode; backend mở CORS cùng các method này theo origin allowlist.
