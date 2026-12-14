# Quản lý khóa học giảng viên — Phase 05

Cập nhật 14/12/2026, Asia/Saigon. Phạm vi chỉ quản lý thông tin/trạng thái khóa học, lĩnh vực và liên kết thẻ. Không thêm bảng, không xây quản lý chương/chủ đề/bài học, upload PDF hoặc AI. Không thêm dependency ứng dụng.

## Luồng ứng dụng

Giảng viên đăng nhập Supabase Auth → frontend gửi Bearer JWT tới FastAPI → backend xác minh JWT, hồ sơ hoạt động và vai trò GIANG_VIEN → repository dùng đúng JWT tới PostgREST/RPC. Chủ sở hữu lấy từ subject đã xác minh; không nhận giang_vien_id/owner_id từ client để tạo hoặc chuyển quyền khóa học. Admin/HOC_VIEN không dùng API giảng viên; Admin giữ quyền database hiện hữu qua các công cụ quản trị riêng.

| Trang | Nội dung |
|---|---|
| `/giang-day`, `/giang-day/khoa-hoc` | Khóa học của tôi, tìm tiêu đề, lọc trạng thái/cấp độ/lĩnh vực, phân trang |
| `/giang-day/khoa-hoc/tao-moi` | Tạo nháp, chọn lĩnh vực/cấp độ, nhập mô tả, URL ảnh, nhiều thẻ |
| `/giang-day/khoa-hoc/:courseId` | Chi tiết, ảnh/thẻ, số chương/bài học thật, điều kiện xuất bản/xóa và hộp thoại xác nhận |
| `/giang-day/khoa-hoc/:courseId/chinh-sua` | Chỉnh sửa thông tin và gỡ/gắn thẻ, có kiểm tra phiên bản trước khi lưu |

Sidebar/layout/design system dùng lại các phase trước, giao diện tiếng Việt. Có loading, empty/error/retry, toast, xác nhận thao tác và responsive. Số chương/bài học đọc từ DB, không có màn hình chỉnh sửa nội dung trong phase này. Không hiển thị khóa học/giảng viên/thống kê giả.

## API

8 thao tác trên 5 đường dẫn mới dưới `/api/v1/instructor`:

| Method | Route | Nội dung |
|---|---|---|
| GET | `/courses` | search, status, level, field_id, page, page_size; chỉ khóa học của caller |
| POST | `/courses` | Tạo NHAP, thông tin và danh sách tag_ids trong một transaction |
| GET | `/courses/{course_id}` | Chi tiết thuộc sở hữu; khóa của người khác trả 404 kể cả đang public |
| PATCH | `/courses/{course_id}` | Cập nhật thông tin/thẻ, bắt buộc revision |
| PATCH | `/courses/{course_id}/status` | status + revision, kiểm tra điều kiện xuất bản và chuyển trạng thái |
| DELETE | `/courses/{course_id}` | JSON body chứa revision; chỉ nháp chưa có dữ liệu phụ thuộc |
| GET | `/fields` | Tra cứu danh mục lĩnh vực thật, search/page/page_size |
| GET | `/tags` | Tra cứu danh mục thẻ thật, search/page/page_size |

Body tạo: title (1–200 ký tự), description nullable (tối đa 10.000), field_id, level CO_BAN/TRUNG_CAP/NANG_CAO, cover_url nullable và tag_ids tối đa 50 ID dương không trùng. Update thêm revision. Extra fields bị từ chối 422, gồm owner_id/giang_vien_id/status/embedding. Trạng thái tạo luôn NHAP, không cho client xuất bản ngay trong POST tạo.

Page 1–1.000.000, page_size 1–100; UI 10/20/50. Tìm kiếm tiêu đề/danh mục literal không phân biệt hoa thường qua imatch với regex được escape, không nội suy SQL. Thứ tự khóa học ngay_tao DESC, id DESC; count=exact. PostgREST 416/PGRST103 được ánh xạ thành trang rỗng với total đúng. Dropdown danh mục tìm qua API, hiển thị tối đa 100 kết quả và báo rõ khi cần thu hẹp từ khóa; thẻ đã chọn không mất khi đổi kết quả tìm kiếm.

Response Course: id, owner_id, field_id, title, description, level, cover_url, status, created_at, field và tags. Chi tiết thêm revision, chapter_count, lesson_count, can_publish, can_delete; không trả embedding hoặc dữ liệu học viên. Backend kiểm tra lại owner của DTO nhận từ upstream, fail closed nếu sai, ngoài bộ lọc ownership và RLS.

Tái xác minh cùng JWT khi quay lại cửa sổ chạy nền để không unmount và xóa form đang nhập. Token khác vẫn phải tải/xác minh mới; response khóa tài khoản hoặc lỗi vẫn đóng protected routes. Backend tiếp tục kiểm tra role/status trên mọi request, không coi profile đang hiển thị là quyền ghi. Đã bổ sung regression test nhập tiêu đề → focus lại → xác minh /me → dữ liệu form còn nguyên.

Mạng local có ConnectTimeout với timeout Supabase 3 giây. Chỉ cấu hình backend/.env local lên 5 giây (default code vẫn 3); request frontend có token được tối đa 20 giây cho chuỗi xác thực/profile/RPC, public probes giữ 8 giây. Vẫn có ReadTimeout/503 Auth/profile trong phiên thật sau điều chỉnh; các request sau và tạo khóa học thành công. Không tự retry thao tác ghi; nếu mất phản hồi sau gửi tạo khóa, kiểm tra lại danh sách trước khi gửi lại. Thêm log loại exception/nhóm Auth an toàn để chẩn đoán, không log token/key/URL có query hoặc response body. Đây không phải cam kết SLA hay đảm bảo mạng luôn hoạt động.

## Transaction, RLS và migration

Migration được người dùng duyệt: file review CLI `20261214135036_quan_ly_khoa_hoc_giang_vien.sql`; remote áp dụng với version **20261214135414**, local rename thành `supabase/migrations/20261214135414_quan_ly_khoa_hoc_giang_vien.sql` để khớp lịch sử. Không chạy hai lần. Preflight xác nhận chưa có khóa học, file cũng kiểm tra published rows trước khi commit. Không rewrite dữ liệu đang có, không thay bảng/cột, không tạo bucket, không mở rộng table grants hoặc RLS.

Các RPC public đều SECURITY INVOKER, search_path rỗng, EXECUTE chỉ authenticated (ngoài owner), service_role/anon/PUBLIC không được cấp. Hàm private chi tiết SECURITY DEFINER chỉ đọc đúng khóa của GIANG_VIEN hoạt động theo auth.uid(), không cho đọc chéo hoặc truyền chủ sở hữu tùy ý. Hàm trigger private không được grant EXECUTE cho client.

- `chi_tiet_khoa_hoc_giang_vien(bigint)`: đọc metadata, lĩnh vực/thẻ, số chương/bài học và điều kiện thao tác. Hàm private definer giúp tính điều kiện xóa từ đủ tham chiếu mà không lộ hồ sơ/lịch sử học viên.
- `luu_khoa_hoc_giang_vien(...)`: tạo/sửa metadata cùng liên kết khoa_hoc_the nguyên tử; sai một thẻ/FK/revision thì cả transaction rollback. Kiểm tra ID thẻ tồn tại/không trùng, không xóa thẻ toàn cục.
- `doi_trang_thai_khoa_hoc(id,status,revision)`: đổi trạng thái đúng owner và điều kiện nghiệp vụ.
- `xoa_khoa_hoc_nhap(id,revision)`: chỉ xóa nháp chưa có dữ liệu học tập phụ thuộc; xóa liên kết thẻ metadata trước trong cùng transaction. Không xóa cascade chương/tài liệu/lịch sử để ép xóa khóa.

Các RPC ghi lấy cùng advisory transaction lock `(73521,1)` như baseline và yêu cầu READ COMMITTED. Kiểm tra lại role/owner/revision sau khi lấy lock, không tin kết quả đọc trước đó ở Python. Revision là MD5 metadata + liên kết/thông tin danh mục, không phải token phân quyền, không lưu thêm cột. Revision sai → 409 STALE_COURSE, cần tải lại rồi xác nhận. Cơ chế so sánh phiên bản hỗ trợ chống ghi đè thông thường; không tuyên bố đã benchmark stress đa session hoặc cung cấp số phiên bản tăng đơn điệu.

Chỉ thay trigger bao_toan của khoa_hoc bằng guard chuyên biệt: ID/chủ sở hữu bất biến, cho phép đổi linh_vuc_id như thuộc tính phân loại. Các guard khác của baseline không đổi. FK/RESTRICT tiếp tục bảo toàn mọi tham chiếu.

## Trạng thái và bảo toàn lịch sử

Khảo sát thấy baseline chỉ kiểm tra xuất bản bài kiểm tra, chưa có minimum-content rule cho khóa học. Phase 05 bổ sung điều kiện tối thiểu đã nêu khi review: mô tả không trống và ít nhất một bài học trong một chương của khóa học. Nội dung bài học vẫn phải qua constraint hiện hữu. Không yêu cầu thêm bài kiểm tra/chứng chỉ hoặc cơ chế duyệt ngoài đề tài.

Constraint trigger DEFERRABLE trên khoa_hoc, chuong, bai_hoc kiểm tra trạng thái cuối transaction. Sửa/xóa bài học hoặc chương về sau cũng không được để khóa học đang xuất bản trở thành rỗng. Backend và DB cùng chặn, không chỉ disable nút trên UI.

Tạo luôn NHAP. Có thể xuất bản khi đủ điều kiện, ẩn để ngừng công khai và xuất bản lại khi hợp lệ. Một khi đã xuất bản hoặc chuyển AN, không cho trở lại NHAP; UI nói rõ quy tắc này. AN không được xóa bằng chức năng xóa nháp, kể cả chưa có nội dung. Đây là chính sách bảo toàn đã nằm trong migration được duyệt. Nếu chỉ muốn xóa khóa mới thử nghiệm, giữ NHAP và xóa trước khi chọn ẩn.

Nháp có chương, tài liệu, đề kiểm tra, đăng ký, lộ trình, lượt xem hoặc gợi ý tham chiếu không được xóa; dùng ẩn. Liên kết thẻ chỉ là metadata N:N, được dọn trong transaction xóa nháp; không xóa bản ghi the. Giảng viên khác có thể đọc khóa public theo chính sách catalog sẵn có, nhưng không được dùng API chi tiết quản lý hoặc mutation cho khóa đó.

Vì phase này chưa có trình biên tập nội dung, khóa học mới tạo từ UI chưa có bài học nên nút xuất bản bị chặn đúng quy tắc. Luồng xuất bản đủ nội dung được test bằng fixture PostgreSQL/hosted rollback, không seed bài học thật hoặc xây chức năng Phase 06 để vượt giới hạn này.

## Ảnh bìa

Storage hiện chỉ có private bucket tai-lieu, MIME PDF, không phù hợp ảnh bìa. Dùng URL theo lựa chọn được user cho phép, **không tạo bucket hoặc sửa Storage policies**. Có xem trước, gỡ ảnh và placeholder khi thiếu/tải lỗi. Không tải/chuyển tiếp ảnh qua backend, không lưu bytes ảnh vào PostgreSQL.

Chính sách URL đồng bộ ở Pydantic/frontend và guard DB: HTTPS, hostname dạng DNS công khai; từ chối HTTP, IP literal/localhost, TLD nội bộ, thông tin đăng nhập, cổng tường minh, query/fragment/backslash/khoảng trắng. URL không chứa khóa truy cập/signed token. Ảnh render lazy, referrerPolicy=no-referrer, không dùng HTML do URL cung cấp. Đây là validation cú pháp/origin, không chứng nhận bản quyền/nội dung hoặc DNS của nhà cung cấp; không có SSRF do server không fetch URL. DNS domain có thể thay đổi hoặc ảnh có thể bị gỡ, UI xử lý fallback.

## Kiểm thử và giới hạn

`node tests/instructor-courses.test.mjs`: 41 kiểm tra local PostgreSQL/PGlite, áp dụng đủ migration. `supabase/tests-instructor-courses-hosted.sql`: dùng authenticated/anon trên Supabase thật, ba Auth/profile fixture rollback, hai giảng viên và một học viên; không gửi email hoặc tạo phiên JWT thật. Kiểm tra CRUD metadata/thẻ, ownership, stale/atomicity, safe URL, xuất bản rỗng/thành công, bảo vệ bài học cuối, ẩn giữ đăng ký và xóa nháp. Tài khoản Admin thật giữ nguyên.

Backend tests ký JWT EC và mock Auth/Data API, kiểm tra 8 endpoints cho sai role/locked/missing JWT, filter theo subject, lỗi an toàn và DTO chéo owner. Browser fixtures chỉ trong tests/, kiểm tra UI tạo/sửa nhiều thẻ/cover/status/delete/retry/guards và responsive/axe; health/CORS riêng vẫn gọi FastAPI/Supabase thật. Không gọi fixture là nghiệm thu Auth giảng viên hosted.

Kết quả tại [IMPLEMENTATION_STATUS.md mục 14](IMPLEMENTATION_STATUS.md#14-phase-05--instructor-course-management). Người dùng đã chuẩn bị tài khoản giảng viên/danh mục và xác nhận tạo/sửa/trạng thái/xóa nháp thành công. Đối chiếu độc lập: phiên JWT thật gọi GET hồ sơ/danh sách/danh mục/chi tiết 200, POST tạo khóa học 201; Supabase có 1 khóa học, 1 lĩnh vực, 1 thẻ và 1 liên kết thẻ lúc 21:36:14 ngày 14/12/2026 (Asia/Saigon). Không ghi nhận mọi thao tác sửa/trạng thái/xóa là đã quan sát độc lập nếu chỉ có xác nhận người dùng. Không xin mật khẩu/token, không đổi Admin duy nhất thành giảng viên hoặc seed khóa học giả. Giữ dữ liệu người dùng nhập; kết thúc Phase 05, chưa chuyển sang quản lý nội dung.

Không có pipeline AI hoặc tạo lại embedding trong Phase 05; hiện chưa có vector/course dataset thật. Giai đoạn AI cần xử lý freshness khi metadata/thẻ thay đổi và đánh giá trên dữ liệu thật. Global write lock/validator còn giới hạn throughput, chưa benchmark đa session. Build còn warning chunk lớn. Advisors trước/sau migration có các cảnh báo rls_auto_enable cho anon/authenticated và Auth leaked-password protection disabled; không có finding mới trên RPC Phase 05. Xem [anon lint](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [authenticated lint](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Không tự sửa Auth settings ngoài phạm vi.
