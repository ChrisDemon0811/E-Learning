# Course Curriculum Management — Phase 06

Cập nhật 14/12/2026, Asia/Saigon. Chỉ quản lý chương, chủ đề, quan hệ tiên quyết và bài học của khóa học giảng viên. Dùng 5 bảng hiện hữu: khoa_hoc, chuong, chu_de, bai_hoc, chu_de_tien_quyet. Không thêm bảng/cột/bucket, không triển khai đăng ký học, upload PDF, bài kiểm tra hoặc AI.

## Giao diện và cách dùng

Đăng nhập GIANG_VIEN → Khóa học của tôi → Chi tiết → **Biên tập nội dung**. Route `/giang-day/khoa-hoc/:courseId/noi-dung` có cây khóa học → chương → chủ đề và bài học. Mở/thu gọn từng chương hoặc toàn bộ; thêm/sửa bằng dialog, xóa có xác nhận. Nút lên/xuống lưu toàn bộ thứ tự ngay, không cần kéo thả hoặc thư viện mới. Danh mục, chương, chủ đề, bài học và các thống kê đều từ database thật; fixture chỉ nằm trong tests/.

Bài học chỉ chọn chủ đề trong cùng chương; có thể chưa gắn chủ đề rồi bổ sung sau nếu chưa phát sinh lịch sử. Quan hệ “A cần học B trước” được lưu `(chu_de_id=A, chu_de_tien_quyet_id=B)`. Có thể chọn chủ đề ở chương khác trong cùng khóa học; không cho tự phụ thuộc, chu trình hoặc quan hệ sang khóa khác. Chủ đề không có cột thứ tự; hiển thị theo ID ổn định, không tự thêm cột hoặc giả lập thứ tự chủ đề.

Thời lượng là **phút**, theo chú thích `bai_hoc.thoi_luong` trong SQL gốc; API đặt tên `duration_minutes`. Để trống hoặc số nguyên 1–1440. Thứ tự chương/bài học là số nguyên dương, tạo mới ở cuối danh sách hiện có, reorder chuẩn hóa lại 1..N. Tên/tiêu đề tối đa 200 ký tự, mô tả chủ đề tối đa 10.000, nội dung văn bản tối đa 100.000.

VAN_BAN lưu văn bản thuần vào noi_dung, không URL; React hiển thị an toàn và giữ xuống dòng, không render HTML/Markdown do người dùng gửi. VIDEO/TAI_LIEU lưu duong_dan, không noi_dung. Video xem trước bằng player HTML5, không autoplay, preload=none; cần URL trực tiếp có định dạng trình duyệt hỗ trợ, chẳng hạn MP4/WebM. Tài liệu mở tại nguồn trong tab mới với noopener/noreferrer; không hứa nhúng mọi nhà cung cấp. Link HTTPS công khai, không IP/localhost/TLD nội bộ, cổng, userinfo, query, fragment hoặc backslash; không dùng signed URL chứa token. Backend không tải URL nên không có proxy fetch/SSRF trong luồng này. Nguồn ngoài có thể từ chối tải; cần kiểm tra quyền chia sẻ, định dạng và độ sẵn sàng tại nguồn. Không dùng tai-lieu private để lưu ảnh/video hay tự công khai nguồn nội bộ.

Dialog cho phép xem trước bản đang nhập trước khi lưu. Lỗi từ server giữ dialog và nội dung form, toast chỉ báo thành công sau response hợp lệ. STALE_CURRICULUM cần đóng dialog và **Tải lại cấu trúc** trước khi sửa lại; thao tác tải lại bỏ nội dung chưa lưu. Không tự retry thao tác ghi khi mạng lỗi.

## API và luồng dữ liệu

Frontend → FastAPI xác minh JWT, Auth online, hồ sơ GIANG_VIEN hoạt động → RPC với JWT người gọi. Không dùng service_role hoặc owner_id từ body. Tái sử dụng Auth, lỗi tập trung, request log, client và RLS Phase 03–05. Curriculum được lazy load, không thêm dependency.

| Method | API dưới `/api/v1/instructor/courses/{course_id}` | Kết quả |
|---|---|---|
| GET | `/curriculum` | course_id, owner_id, title, revision, chapters[]; mỗi chương có topics[] và lessons[] |
| POST | `/curriculum/commands` | Body `{revision, command}`; trả toàn bộ curriculum mới sau một transaction |

Hai route đều chỉ GIANG_VIEN hoạt động. Admin/học viên bị từ chối, kể cả có UUID khóa học; khóa của người khác trả 404 kể cả public. Backend kiểm tra lại owner_id/course_id và quan hệ của DTO nhận từ upstream, không chỉ dựa trên giao diện hoặc bộ lọc client. API/DTO không đọc hay ghi tham số BKT, embedding, tài liệu nguồn sinh đề hoặc dữ liệu học viên.

`command` là discriminated union theo `op`; Pydantic extra=forbid, OpenAPI mô tả cụ thể từng biến thể. SQL cũng whitelist trường và kiểm tra lại phạm vi/ID/dữ liệu.

| op | Trường ngoài op | Ý nghĩa |
|---|---|---|
| chapter_save | id nullable, title | Tạo cuối danh sách hoặc đổi tiêu đề |
| chapter_delete | id | Xóa chương không có tham chiếu |
| chapter_order | ordered_ids[] | Phải chứa đủ mỗi chương của khóa đúng một lần |
| topic_save | id nullable, chapter_id, name, description nullable | Tạo/sửa tên, mô tả; không chuyển chương hoặc đổi BKT |
| topic_delete | id | Xóa chủ đề không có tham chiếu; không tự xóa cạnh/lesson/question/history |
| prerequisites | id, prerequisite_ids[] | Thay toàn bộ tập tiên quyết của một chủ đề nguyên tử |
| lesson_save | id nullable, chapter_id, topic_id nullable, title, kind, content nullable, url nullable, duration_minutes nullable | Tạo/sửa bài học; chương cố định |
| lesson_delete | id | Xóa bài học không có tham chiếu và không vi phạm quy tắc xuất bản |
| lesson_order | chapter_id, ordered_ids[] | Phải chứa đủ mỗi bài của chương đúng một lần |

Danh sách ID tối đa 5000, không trùng hoặc ID không dương. Payload khác loại nội dung, URL không an toàn hoặc thêm owner/BKT từ client bị từ chối 422. SQLSTATE được whitelist thành thông báo tiếng Việt; không trả lỗi SQL/PII/stack trace thô. Thiếu RPC trả CURRICULUM_MIGRATION_REQUIRED 503.

## Transaction, lịch sử và migration

File review CLI `20261214144102_quan_ly_noi_dung_khoa_hoc.sql` đã được người dùng cho phép áp dụng. MCP ghi version remote **20261214150115**; local rename thành `supabase/migrations/20261214150115_quan_ly_noi_dung_khoa_hoc.sql` khớp history, nội dung không đổi. Đã xác minh RPC/ACL/trigger/31 RLS và test hosted rollback PASS trên đúng project. Không áp dụng hai lần hoặc chạy schema khởi tạo lên database hiện hữu. Môi trường mới áp dụng tất cả migration theo thứ tự.

Thêm 2 public RPC SECURITY INVOKER, search_path rỗng, chỉ authenticated có EXECUTE (ngoài owner):

- `noi_dung_khoa_hoc_giang_vien(bigint)` đọc một snapshot JSON có thứ tự ổn định, chỉ khóa thuộc auth.uid() với vai trò hoạt động. Không helper definer đọc curriculum để bypass RLS.
- `sua_noi_dung_khoa_hoc(bigint,text,jsonb)` lấy advisory transaction lock baseline `(73521,1)`, yêu cầu READ COMMITTED, đọc lại quyền/ownership và MD5 revision dưới lock rồi ghi một command. Revision dựa trên nội dung cây, không phải token phân quyền. Response bị mất sau ghi thì tải lại; gửi lại revision cũ không nhân đôi bản ghi đã tạo.

UNIQUE `(khoa_hoc_id,thu_tu)` và `(chuong_id,thu_tu)` đã DEFERRABLE INITIALLY DEFERRED từ baseline; giữ nguyên. Reorder dùng UPDATE một lần cùng ordinality, không vòng HTTP cập nhật từng dòng, không số thứ tự tạm âm và không bỏ UNIQUE. Danh sách thiếu/thừa/sai scope rollback toàn bộ. Thay tiên quyết DELETE cạnh không còn + INSERT cạnh mới trong cùng transaction; kiểm tra chu trình trước return, baseline deferred validator vẫn là lớp bảo vệ trực tiếp ở DB. Không nhân đôi bộ tính BKT.

Thay riêng trigger bao_toan của bai_hoc bằng private guard có search_path rỗng, không cấp EXECUTE cho client. Giữ ID/chuong_id bất biến; chu_de_id đổi được khi thuộc đúng chương và chưa có bằng chứng học. Nếu có bất kỳ tien_do_bai_hoc hoặc buoc_lo_trinh tham chiếu, chỉ cho thay thu_tu; nội dung, tiêu đề, loại, URL, chủ đề và thời lượng bất biến. Xóa được bảo vệ bởi toàn bộ FK RESTRICT hiện hữu; không cascade nội dung con hoặc dữ liệu lịch sử để ép xóa. Chương/chủ đề giữ guard parent bất biến cũ. Các trigger xuất bản Phase 05 tiếp tục ngăn xóa bài học cuối của khóa đang xuất bản; phải ẩn khóa trước nếu cần biên tập bỏ nội dung và vẫn tuân thủ FK.

Không thay GRANT bảng, RLS, điểm/BKT, schema nguồn, Storage hoặc Auth settings. Khóa có bài học hợp lệ có thể xuất bản qua luồng Phase 05; Phase 06 chỉ bổ sung nội dung để điều kiện đó có thể đạt.

## Kiểm thử và giới hạn

Kết quả/lệnh thực tế ở [IMPLEMENTATION_STATUS.md mục 15](IMPLEMENTATION_STATUS.md#15-phase-06--course-curriculum-management). `tests/curriculum.test.mjs` chạy đủ migration trong PGlite và kiểm tra 44 case RLS/transaction/history, đồng thời chạy script hosted rollback trên emulator. Backend dùng JWT ký EC thật với Auth/PostgREST mock; browser fixture dùng giao diện thật, không seed Supabase. `supabase/tests-curriculum-hosted.sql` đã PASS authenticated/anon trên Supabase sau migration; toàn bộ row fixture rollback, giữ 1 khóa học/2 Auth user thật và không gửi email hoặc tạo phiên JWT thật. Readiness kết nối hosted cũng PASS riêng.

JWT giảng viên HTTP thật đã xác minh GET curriculum 200 và nhiều POST command 200. SELECT lúc 22:05:40 ngày 14/12/2026 (Asia/Saigon) có 2 chương, 1 chủ đề, 1 bài học do người dùng nhập và 0 trùng thứ tự chương/bài học. Người dùng xác nhận **“Đã thử lưu và sắp xếp thành công”**. Không coi từng POST là một loại op cụ thể nếu chưa có bằng chứng, không cần mật khẩu/token người dùng. Các luồng sai quyền/DAG/lịch sử/reorder được kiểm tra riêng bằng SQL hosted rollback và browser fixtures. Ảnh test có nhãn fixture; đã xem mobile tree/editor và desktop. Accessibility/overflow test tại 390/768/1440px là phạm vi test, không phải chứng nhận đầy đủ. Đã sửa nhãn select, độ tương phản và cách chia hàng tiêu đề/nút ở mobile. Giữ dữ liệu nghiệm thu, hoàn thành Phase 06 và dừng tại đây.

Giới hạn còn lại: tree đọc toàn bộ bài học/văn bản, chưa lazy fetch từng lesson hoặc benchmark khóa rất lớn; global write lock/validator baseline giới hạn throughput, chưa test race đa session. Revision không chống ABA (nội dung đổi rồi quay lại y hệt), không phải audit log/version tăng đơn điệu. URL bên ngoài không được hệ thống chứng nhận nội dung hoặc quyền truy cập. Các cảnh báo chunk lớn, Auth/503 mạng và ba security advisor warning có trước tiếp tục được ghi riêng; không nới RLS hoặc bỏ Auth để xử lý mạng. Không thay chấm điểm/BKT hoặc xây chức năng phase sau.
