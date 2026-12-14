# Quản trị người dùng và danh mục — Phase 04

Ngày triển khai: 13/12/2026. Chỉ quản lý người dùng, lĩnh vực và thẻ; không phát triển nội dung khóa học hoặc AI. Tái sử dụng FastAPI/React/layout/Auth từ Phase 00–03, không thêm dependency ứng dụng mới.

## Giao diện và cách chạy

Giữ cấu hình và lệnh Windows tại [backend README](../backend/README.md), [frontend README](../frontend/README.md) và [AUTHENTICATION.md](AUTHENTICATION.md). Backend 127.0.0.1:8000, frontend 127.0.0.1:5173. Cần Supabase publishable key, không cần service_role. Frontend chỉ gọi FastAPI cho quản trị; không seed hoặc thay database bằng dữ liệu hardcode.

| Route | Chức năng |
|---|---|
| `/quan-tri` | Tổng người dùng, số hoạt động/bị khóa, số theo ba vai trò và lối vào các module |
| `/quan-tri/nguoi-dung` | Tìm theo họ tên/email, lọc vai trò/trạng thái, phân trang, mở hồ sơ |
| `/quan-tri/nguoi-dung/:userId` | Hồ sơ chi tiết, chọn vai trò/trạng thái, xem lại và xác nhận thay đổi |
| `/quan-tri/linh-vuc` | Danh sách/tìm kiếm/thêm/sửa tên và mô tả/xóa lĩnh vực chưa được tham chiếu |
| `/quan-tri/the` | Danh sách/tìm kiếm/thêm/sửa tên/xóa thẻ chưa được tham chiếu |

Sidebar chỉ hiện các module Admin cho ADMIN. Có loading, lỗi và nút thử lại, trạng thái rỗng, toast khi lưu/xóa thành công, modal xác nhận quyền/xóa và focus trap/Escape. Responsive desktop/tablet/mobile. Các số thống kê luôn từ API, không hiển thị 0 thay cho lỗi hoặc chưa tải được. Form chặn tự đổi quyền/khóa tài khoản đang dùng; backend/database vẫn kiểm tra độc lập.

## API

Tất cả endpoint dưới `/api/v1/admin` yêu cầu Bearer JWT hợp lệ, tài khoản HOAT_DONG và vai trò ADMIN lấy mới từ database. Học viên/giảng viên bị 403, thiếu JWT bị 401. Danh mục thẻ vẫn giữ quyền trực tiếp hiện có của GIANG_VIEN trong RLS; Phase 04 chỉ cung cấp API/UI quản trị cho Admin.

| Method | Đường dẫn | Request / kết quả |
|---|---|---|
| GET | `/users` | search, role, status, page, page_size → items/total/page/page_size |
| GET | `/users/statistics` | total/active/locked/by_role |
| GET | `/roles` | Ba mã/tên vai trò từ bảng vai_tro |
| GET | `/users/{user_id}` | Hồ sơ chi tiết và created_at |
| PATCH | `/users/{user_id}` | expected_role, expected_status và ít nhất một trong role/account_status |
| GET | `/fields` | search, page, page_size → danh sách lĩnh vực |
| POST | `/fields` | name, description nullable → 201 |
| PATCH | `/fields/{category_id}` | name, description nullable → bản ghi đã lưu |
| DELETE | `/fields/{category_id}` | deleted: true; bị từ chối nếu đang tham chiếu |
| GET | `/tags` | search, page, page_size → danh sách thẻ |
| POST | `/tags` | name → 201 |
| PATCH | `/tags/{category_id}` | name → bản ghi đã lưu |
| DELETE | `/tags/{category_id}` | deleted: true; bị từ chối nếu đang tham chiếu |

13 thao tác mới trên 8 đường dẫn OpenAPI. Page 1–1.000.000, page_size 1–100 (UI 10/20/50), search tối đa 200 ký tự. Tên danh mục trim, 1–120 ký tự; mô tả tối đa 2.000. DTO extra=forbid, email/password/user_id/field quyền không thuộc request không được ghi tùy ý. UUID đích được validate. Không có API xóa user, tạo user Admin, sửa email hoặc sửa bảng vai_tro.

Ví dụ thay quyền (JWT phải lấy từ Supabase Auth; không lưu token trong ví dụ/tài liệu):

```json
{
  "expected_role": "HOC_VIEN",
  "expected_status": "HOAT_DONG",
  "role": "GIANG_VIEN"
}
```

expected_role/status phải là giá trị vừa đọc trong hồ sơ. Nếu Admin khác đã thay đổi thì trả 409 STALE_USER; tải lại hồ sơ để xem và xác nhận lại. Thống kê không áp dụng bộ lọc danh sách: đó là tổng hệ thống, tránh hiểu nhầm tổng số của trang đang tìm.

## Database và bảo mật

Migration `20261213150144_quan_tri_nguoi_dung.sql` đã áp dụng lên E-Learning / derkuplzvtyulpobwyew sau khi người dùng cho phép. CLI tạo bản review `20261213145759_quan_tri_nguoi_dung.sql`, MCP ghi version 20261213150144; file local đổi tên khớp history remote, nội dung không đổi.

Bổ sung bốn public RPC SECURITY INVOKER, mỗi RPC gọi hàm private SECURITY DEFINER cùng tên với `search_path=''` và kiểm tra `private.la_admin()`:

- `quan_tri_danh_sach_nguoi_dung`: danh sách tối thiểu, lọc/tìm/phân trang ổn định theo ngay_tao + id. Tìm người dùng literal không phân biệt hoa thường, không nội suy SQL.
- `quan_tri_chi_tiet_nguoi_dung`: hồ sơ có email/vai trò/trạng thái chỉ cho Admin.
- `quan_tri_thong_ke_nguoi_dung`: tổng và số lượng theo vai trò/trạng thái.
- `quan_tri_cap_nhat_nguoi_dung`: thay role/status với điều kiện phiên bản cũ; khóa ghi trước khi kiểm tra lại quyền người gọi và khóa hàng đích.

Quyền đọc nhạy cảm/ghi role chỉ qua RPC, vì GRANT cấp cột và RLS hiện hữu không cho phép Admin update role/status hoặc SELECT email cả bảng. Không mở SELECT/UPDATE toàn bảng để xử lý. Chỉ authenticated có EXECUTE; hàm private tự kiểm tra quyền nên không dựa vào việc private schema có được expose hay không. Anon/PUBLIC/service_role không được cấp EXECUTE các RPC mới. Backend tiếp tục dùng JWT người gọi qua HTTPX; không dùng service key để bỏ qua quyền.

Trigger `private.bao_ve_admin_cuoi()` AFTER UPDATE/DELETE trên nguoi_dung ngăn mất Admin **HOAT_DONG** cuối cùng, gồm cập nhật nhiều hàng và cập nhật trực tiếp qua kết nối đặc quyền. Tận dụng transaction advisory lock `(73521,1)`/READ COMMITTED đã có trước mỗi thao tác ghi public; không tạo bảng khóa hoặc nới RLS. RPC lấy cùng lock trước cả kiểm tra Admin và đọc đích, tránh đọc quyền cũ khi đang chờ thao tác khác. Không thay isolation hoặc tắt trigger. Chưa benchmark/test stress nhiều kết nối độc lập, không tuyên bố đã đo concurrency hosted.

Không cho Admin tự đổi role/khóa chính mình qua RPC ngay cả khi còn Admin khác. Đây là bảo vệ thao tác; Admin khác có thể quản lý theo quyền. Vẫn cho phép thiết lập Admin đầu tiên qua thao tác vận hành có review trên đúng hồ sơ đã xác nhận, không có public bootstrap RPC.

Các constraint trigger baseline vẫn yêu cầu chủ khóa là GIANG_VIEN, quan hệ học tập là HOC_VIEN và kiểm tra tác giả/duyệt/tài liệu. Đổi vai trò có thể bị từ chối nếu làm sai lịch sử/ownership; trả 409 ROLE_IN_USE. Không tự chuyển/xóa dữ liệu để ép đổi role, không thay mô hình thành nhiều vai trò trong Phase 04.

Danh mục dùng PostgREST CRUD bằng JWT + RLS hiện hữu. DELETE được FK bảo vệ, không xóa cascade để dọn tham chiếu. Lĩnh vực còn được hoc_vien_quan_tam tham chiếu cũng không xóa được. Giữ UNIQUE(ten) hiện tại (phân biệt hoa thường), không thêm index unique lower(ten) hoặc sửa tên dữ liệu cũ. Phân trang dùng count=exact và order ổn định; PostgREST 416/PGRST103 vượt dữ liệu được ánh xạ thành trang rỗng với total đã xác nhận.

| Mã lỗi | HTTP / ý nghĩa |
|---|---|
| UNAUTHENTICATED | 401, JWT thiếu/sai/hết hạn |
| FORBIDDEN / ACCOUNT_LOCKED | 403, sai quyền hoặc tài khoản bị khóa |
| USER_NOT_FOUND / CATEGORY_NOT_FOUND | 404 |
| STALE_USER | 409, cần tải lại quyền hiện tại |
| SELF_ACCESS_CHANGE / LAST_ACTIVE_ADMIN | 409, bảo vệ truy cập quản trị |
| ROLE_IN_USE | 409, vai trò còn ràng buộc dữ liệu nghiệp vụ |
| DUPLICATE_CATEGORY / CATEGORY_IN_USE | 409, tên trùng hoặc có tham chiếu |
| INVALID_OPERATION / VALIDATION_ERROR | 422 |
| MIGRATION_REQUIRED | 503, thiếu RPC nâng cấp |

Lỗi được ánh xạ từ SQLSTATE cho phép, không phản chiếu message/detail SQL hoặc dữ liệu PII. CORS thêm POST/DELETE theo allowlist origin, không cookie credentials. Backend log route template/request ID, không search query/body/JWT/email. Phiên đã cấp vẫn theo giới hạn logout/JWT của Phase 03; khóa tài khoản được kiểm tra lại mỗi API và RLS.

## Kiểm thử và nghiệm thu

Lệnh từ root: `node tests/admin-management.test.mjs` (PGlite áp dụng toàn bộ migration). `supabase/tests-admin-hosted.sql` chạy trên project đã kiểm tra, dùng role authenticated/anon và fixture trong subtransaction rollback, không seed tài khoản thật. Kiểm tra cả quyền cấp cột, chặn RPC cho học viên/giảng viên/locked/anon, CRUD danh mục, FK/UNIQUE, role phù hợp lịch sử, self/stale và Admin cuối cùng. Không gọi test này là Auth HTTP hoặc concurrency đa kết nối.

Backend pytest dùng JWT ES256 có chữ ký kiểm tra thật và HTTPX mock Auth/Data API. Playwright Auth/admin fixtures có nhãn và chỉ nằm trong tests/, kiểm tra UI sử dụng API response. Test health/CORS riêng vẫn dùng backend/Supabase thật; test axe dùng health fixture để không phụ thuộc độ trễ upstream. Không dùng tài khoản thật hoặc quyền service_role để test phá hủy.

Đã nghiệm thu đọc Admin bằng Auth thật: người dùng đăng ký/xác nhận tài khoản, DB trigger tạo hồ sơ HOC_VIEN, backend nhận /me 200. Sau khi người dùng xác nhận đúng UUID và cho phép, đã chạy `supabase/operations/bootstrap_first_admin.sql` và đọc lại ADMIN/HOAT_DONG/email_confirmed=true. Script là cập nhật dữ liệu một lần, không DDL hoặc migration schema mới: kiểm tra email xác nhận, profile hoạt động, chưa có Admin khác, dùng khóa transaction và chỉ cập nhật UUID đã duyệt. Không có mật khẩu mặc định/public bootstrap RPC; không lấy mật khẩu/token của người dùng. `node tests/bootstrap-admin.test.mjs` PASS các guard và idempotency.

Từ phiên thật người dùng, backend đã ghi nhận GET /me, /admin/users/statistics, /admin/users, /admin/fields, /admin/tags đều 200. Người dùng đã xác nhận thêm/sửa/xóa thành công cả lĩnh vực và thẻ; log hai module đều POST 201, PATCH 200, DELETE 200. SELECT Supabase sau đó: 0 lĩnh vực/thẻ thử, 1 Admin hoạt động, 31 bảng/RLS. Đây là xác minh HTTP hosted có JWT thật, tách khỏi Playwright fixture. Test lỗi/nghiệp vụ có dữ liệu liên quan dùng fixture rollback, không khóa/hạ quyền Admin thật để thử lỗi. Chưa có user JWT hosted riêng cho đủ ba vai trò.

Kết quả hiện tại và giới hạn tại [IMPLEMENTATION_STATUS.md mục 13](IMPLEMENTATION_STATUS.md#13-phase-04--admin-user-and-category-management). Bảng vẫn 31, không thay chấm điểm/BKT, Storage, pgvector hoặc luồng AI. Không có nhật ký thay quyền bền vững riêng trong phase này; request logs không thay thế audit trail đầy đủ. Cảnh báo managed rls_auto_enable và giới hạn throughput lock baseline còn nguyên.
