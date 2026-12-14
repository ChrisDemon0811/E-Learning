# Thiết kế cơ sở dữ liệu học tập thông minh

Ngày: 13/12/2026 (Asia/Saigon). Phiên bản đề xuất v2. **Đã triển khai remote: 31 bảng, migration 20261213125412**. Catalog dưới đây được lấy từ schema chạy thật trên PostgreSQL/PGlite cục bộ, dictionary local; số lượng và ràng buộc đã đối chiếu hosted tại evidence/remote-deployment.json.

## Mô hình thực thể

27 bảng gốc được giữ lại; bổ sung 4 bảng, tổng 31 (30 nghiệp vụ và 1 kỹ thuật). Không gộp hoặc bỏ bảng. Nhãn/lĩnh vực/vai trò là danh mục nghiệp vụ. Không tạo bảng theo chức năng AI, không thêm thanh toán/chứng chỉ. Các cột đếm, tổng tiến độ và trạng thái BKT là dữ liệu tổng hợp có nhu cầu truy xuất; chúng do luồng backend/RPC kiểm soát.

| Bảng | Ý nghĩa |
|---|---|
| bai_hoc | Bài học video/văn bản/tài liệu thuộc chương và chủ đề tùy chọn. |
| bai_kiem_tra | Đề cấp chương/khóa, đánh giá/luyện tập, dùng chung/cá nhân. |
| bai_kiem_tra_cau_hoi | Quan hệ đề–câu hỏi, thứ tự và trọng số điểm. |
| buoc_lo_trinh | Bước ôn bài/luyện tập/kiểm tra; việc hoàn thành phải có bằng chứng phù hợp. |
| cau_hoi | Ngân hàng câu hỏi một lựa chọn đúng; dùng chung cho AI và giảng viên. |
| cau_hoi_doan_tai_lieu | Bằng chứng N:N giữa câu hỏi và các đoạn tài liệu nguồn. |
| chu_de | Đơn vị kiến thức thuộc chương; mang bộ tham số BKT và phiên bản cấu hình. |
| chu_de_tien_quyet | Cạnh kiến thức tiên quyết trong cùng khóa học, đồ thị có hướng không chu trình. |
| chuong | Chương thuộc duy nhất một khóa học. |
| dang_ky_khoa_hoc | Quan hệ học viên–khóa học; trạng thái và tổng tiến độ được dẫn xuất. |
| danh_gia_nang_luc | Lịch sử đánh giá một chủ đề trong một lượt; lưu xác suất trước/sau và tham số BKT. |
| dap_an | Đáp án đúng và lời giải tách khỏi nội dung học viên được đọc. |
| doan_tai_lieu | Đoạn văn bản có tọa độ trang, thứ tự và embedding hiện hành cho RAG. |
| goi_y_khoa_hoc | Lịch sử gợi ý, phiên bản thuật toán, điểm phù hợp và phản hồi của học viên. |
| hoc_vien_quan_tam | Quan hệ N:N học viên–lĩnh vực quan tâm. |
| khoa_hoc | Khóa học do giảng viên sở hữu; thông tin xuất bản và embedding hiện hành. |
| khoa_hoc_the | Quan hệ N:N giữa khóa học và thẻ. |
| lich_su_tim_kiem | Sự kiện tìm kiếm của người dùng. |
| linh_vuc | Danh mục lĩnh vực học tập. |
| lo_trinh_hoc_tap | Lộ trình của một học viên trong một khóa, có lượt đánh giá nguồn tùy chọn. |
| lua_chon | Phương án trả lời theo thứ tự, thuộc một câu hỏi. |
| luot_lam_bai | Sự kiện làm bài, hạn nộp, tổng câu/điểm tối đa cố định và kết quả bất biến sau nộp. |
| luot_xem_khoa_hoc | Sự kiện xem khóa học. |
| nang_luc_hoc_vien | Trạng thái năng lực tích lũy hiện tại cho cặp học viên–chủ đề. |
| nguoi_dung | Hồ sơ 1:1 với auth.users; vai trò, trạng thái khóa và thuộc tính cá nhân. |
| nhat_ky_ai | BẢNG KỸ THUẬT: metadata lần gọi AI; chỉ admin/backend đọc, không ghi bí mật/PII vào payload. |
| tai_lieu | Metadata PDF, phạm vi truy cập, đường dẫn Storage và trạng thái trích xuất. |
| the | Nhãn phân loại nội dung. |
| tien_do_bai_hoc | Trạng thái học một bài trong một đăng ký; backend xác nhận hoàn thành. |
| tra_loi | Câu trả lời theo lượt; lựa chọn nullable biểu diễn bỏ trống; dung chỉ cho backend. |
| vai_tro | Danh mục ba vai trò cố định; không lấy quyền từ metadata do người dùng cung cấp. |

## Quan hệ và chuẩn hóa

- `auth.users` → `nguoi_dung`: 1:0..1; cùng UUID, hồ sơ tự tạo/backfill. Email đồng bộ một chiều từ Auth, không cho client cập nhật bản sao.
- `vai_tro`/`linh_vuc`/`nguoi_dung` → khóa học và hồ sơ: 1:N theo FK. Giảng viên sở hữu khóa phải mang vai trò GIANG_VIEN; Admin quản trị nhưng không đóng vai chủ khóa.
- `khoa_hoc` → `chuong` → `chu_de` và `bai_hoc`: 1:N. Bài có chủ đề thì cùng chương. Phân cấp không được đổi trực tiếp sau tạo, dùng phiên bản/nội dung mới.
- Khóa–thẻ và học viên–lĩnh vực: N:N qua `khoa_hoc_the`/`hoc_vien_quan_tam`.
- `tai_lieu` → `doan_tai_lieu`: 1:N; câu hỏi–đoạn: N:N qua `cau_hoi_doan_tai_lieu`. `cau_hoi.tai_lieu_id` giữ để tương thích nguồn tài liệu chính tùy chọn; các nguồn khác dùng bảng nối, không lưu mảng ID.
- Câu hỏi → lựa chọn: 1:N; câu hỏi → đáp án: 1:0..1, duyệt thì bắt buộc có. Composite FK `(lua_chon_id,cau_hoi_id)` xác nhận lựa chọn đúng thuộc câu.
- Đề–câu hỏi: N:N qua `bai_kiem_tra_cau_hoi`. Học viên–khóa: N:N qua đăng ký; đăng ký → tiến độ: 1:N.
- Đề → lượt làm → trả lời/đánh giá: 1:N. Đánh giá lịch sử theo lượt–chủ đề; trạng thái BKT hiện tại theo học viên–chủ đề là quan hệ N:N có thuộc tính.
- `chu_de_tien_quyet`: quan hệ N:N tự tham chiếu có hướng, cùng khóa, không chu trình.
- Học viên → lộ trình → bước: 1:N. Bước luyện tập tham chiếu đề luyện cá nhân thật, do đó có lịch sử trả lời/BKT cùng hệ thống đề chung.

Các bảng lõi theo 3NF ở mức thực dụng. Email, tổng điểm/đếm, tiến độ tổng và xác suất hiện tại là dữ liệu sao chép/tổng hợp có chủ đích để truy vấn, không coi là dữ liệu tính toán trung gian tùy tiện. Chúng chỉ được cập nhật từ Auth hoặc backend/RPC; lịch sử tham số BKT được snapshot để giải thích lại kết quả.

## Ba nhóm AI

### AI 1: Course Recommendation

Chọn mặc định đề xuất `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, đầu ra **384 chiều**, đa ngôn ngữ dùng cho câu/đoạn ngắn, phù hợp làm baseline cho dữ liệu tiếng Việt. Kích thước được xác nhận từ [model card chính thức](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2). Đây là đề xuất vì project chưa chọn model; cần đánh giá recall/quality trên khóa học tiếng Việt trước production. Mô hình có giới hạn token, backend phải chia đoạn theo tokenizer, không nhét nguyên PDF vào embedding.

Mỗi khóa giữ một embedding hiện hành trong `khoa_hoc.embedding vector(384)`, kèm model và thời điểm. CHECK buộc bộ ba cùng có/cùng null, model đúng tên và vector khác zero. HNSW cosine trên khóa và đoạn. Khi đổi model/dimension cần migration có chủ đích và re-embed; không ghi các model khác vào cùng không gian vector. Nên pin revision model ở cấu hình backend khi triển khai. Không lưu bảng embedding riêng cho khóa học.

`tim_khoa_hoc(vector,integer)` dùng SECURITY INVOKER, RLS và bộ lọc DA_XUAT_BAN; giới hạn 1–50 kết quả. Giá trị similarity là `1 - cosine distance`, có thể từ -1 đến 1. `goi_y_khoa_hoc.diem_phu_hop` là điểm thuật toán đã chuẩn hóa 0–1, không sao chép cosine âm trực tiếp. Vector sai chiều/zero trả rỗng khi truy vấn, sai chiều lưu trữ bị PostgreSQL từ chối.

Backend đọc mục tiêu/trình độ trong `nguoi_dung`, lĩnh vực quan tâm, nội dung/mức độ/thẻ khóa học, tìm kiếm, lượt xem, đăng ký và năng lực tích lũy. Luôn lọc quyền xuất bản trước khi xếp hạng/ghi lịch sử. `goi_y_khoa_hoc` giữ lịch sử, phiên bản thuật toán, điểm, phản hồi; học viên chỉ phản hồi qua `phan_hoi_goi_y`, không sửa điểm/lý do. `da_dang_ky` là phản hồi/snapshot do backend ghi, không phải nguồn chân lý của đăng ký.

### AI 2: Quiz Generation / RAG

`tai_lieu` giữ PDF metadata, văn bản trích xuất, số trang, SHA-256 tùy chọn, trạng thái CHUA_XU_LY/DANG_XU_LY/HOAN_TAT/LOI, lỗi và thời gian xử lý. Khi HOAN_TAT phải có văn bản, số trang và thời điểm xử lý. `doan_tai_lieu` giữ trang bắt đầu/kết thúc/thứ tự/nội dung/vector/model. UNIQUE tài liệu–thứ tự, CHECK trang hợp lệ và trigger chặn vượt số trang thực.

Luồng dự kiến: giảng viên đặt metadata → tải PDF qua Storage API → backend đối chiếu MIME/kích thước/checksum → PyMuPDF trích xuất → chia đoạn/embedding → lưu đoạn và trạng thái → RAG tìm nguồn → LLM sinh bản nháp câu hỏi → lưu `cau_hoi` với `nguon_tao='AI'` và các cạnh nguồn → giảng viên duyệt. Không lưu câu hỏi AI vào bảng riêng. Đáp án trắc nghiệm lưu trước khi duyệt; chấm điểm không gọi LLM.

`tim_doan_tai_lieu(khoa,vector,integer)` SECURITY INVOKER, giới hạn 1–20 kết quả, chỉ tìm tài liệu HOAN_TAT trong khóa được phép. Đoạn và nguồn câu hỏi chỉ giảng viên chủ khóa/admin/backend được đọc. Học viên không truy cập ngân hàng câu hỏi tùy ý; chỉ xem câu trong đề của lượt mình được phép xem. Truy vấn câu hỏi/đáp án phải liệt kê cột được cấp quyền; không dùng SELECT * trên `cau_hoi`, `tra_loi`, `nguoi_dung` từ client.

### AI 3: BKT / Knowledge Graph / Adaptive Learning

Mỗi `chu_de` giữ P(L0)=0.2, P(T)=0.1, P(G)=0.2, P(S)=0.1 mặc định và `bkt_phien_ban='bkt-v1'`. Đây là prior khởi đầu cần hiệu chỉnh từ dữ liệu, không phải kết quả huấn luyện. P(L0),P(T) trong [0,1]; P(G),P(S) trong (0,1), tổng <1 để mô hình phân biệt và mẫu số không zero.

Khi nộp, với từng câu theo thứ tự trong đề:

```text
Nếu đúng: posterior = L*(1-S) / [L*(1-S) + (1-L)*G]
Nếu sai:  posterior = L*S / [L*S + (1-L)*(1-G)]
L_mới = posterior + (1-posterior)*T
```

Câu bỏ trống tính sai khi nộp, kể cả hết giờ; đây là giả định đánh giá được công bố, backend có thể thay chính sách qua migration sau. Đếm câu đúng và tỷ lệ đúng vẫn được lưu riêng. `nang_luc_hoc_vien` giữ L hiện tại và các tổng đếm; `danh_gia_nang_luc` giữ mỗi lượt–chủ đề với L trước/sau, phiên bản và snapshot cả bốn tham số. Đổi cấu hình áp dụng cho lượt nộp tiếp theo; không hồi tố lịch sử. Nếu cần chạy song song nhiều model, phải version hóa khóa trạng thái hoặc tái dựng từ sự kiện; chưa mở rộng ngoài yêu cầu.

Lịch sử cập nhật theo thứ tự transaction nộp bài được chấp nhận. Đây là quy tắc xử lý lượt làm đồng thời, không sắp ngược lại theo giờ bắt đầu. Điểm tỷ lệ không được dùng làm L. BKT được cập nhật ngay trong transaction nộp, không có job AI client có thể gửi lại gây đếm trùng.

Đồ thị truy xuất tiên quyết:

```sql
with recursive can_hoc_truoc(id) as (
  select chu_de_tien_quyet_id from public.chu_de_tien_quyet where chu_de_id = :chu_de_id
  union
  select x.chu_de_tien_quyet_id from public.chu_de_tien_quyet x
  join can_hoc_truoc p on p.id=x.chu_de_id
) select * from can_hoc_truoc;
```

NetworkX đọc cạnh này từ backend; không cần bảng theo tên thuật toán. Lộ trình do backend tạo từ năng lực thấp/tiên quyết, dùng bước xem bài, đề luyện cá nhân hoặc đề kiểm tra lại. Ràng buộc xác nhận bài/chủ đề/đề cùng khóa và đúng học viên, nguồn lượt đã nộp. Bước luyện phải có đúng số câu, đều thuộc chủ đề của bước và đề cá nhân LUYEN_TAP. Bước kiểm tra hoàn thành cần lượt thực tế đạt ngưỡng điểm; bước xem bài cần tiến độ backend xác nhận.

## Hợp đồng API và phân quyền

| Thao tác | Quyền và lối đi |
|---|---|
| Tạo tài khoản | Supabase Auth; trigger private, vai trò 3 cố định; backfill tài khoản tồn tại |
| Đổi vai trò/khóa tài khoản | Backend quản trị kiểm tra Admin hoặc SQL do quản trị viên thực hiện; client không có quyền cột |
| Đọc hồ sơ/email | Client chỉ các cột hồ sơ được cấp, RLS bản thân/admin; email không có SELECT client. Backend dùng quyền phù hợp |
| Xem danh sách học viên của giảng viên | RPC `danh_sach_hoc_vien(khoa)` kiểm tra chủ khóa/admin, chỉ ID/tên/trạng thái/tiến độ, không email |
| Soạn nội dung | authenticated + chủ khóa/admin; GRANT cột, RLS và trigger kiểm tra vai trò/tham chiếu |
| Ghi trích xuất/vector/kết quả AI/lộ trình | Backend tin cậy, service_role; không phân phối key cho client |
| Đăng ký/hủy | RPC `dang_ky_khoa_hoc(khoa)`, `huy_dang_ky(dang_ky)` kiểm tra học viên hoạt động |
| Bắt đầu bài | RPC `bat_dau_bai(de)`: kiểm tra đăng ký, xuất bản, người được dùng; trả ID lượt hiện có hoặc tạo lượt mới |
| Trả lời | `gui_tra_loi(luot,cau,lua_chon)`; NULL lựa chọn là bỏ trống; không có DML trực tiếp từ client |
| Nộp | `nop_bai(luot)` khóa lượt, chấm đáp án DB, ghi điểm/đánh giá/BKT cùng transaction; gọi lại trả cùng kết quả |
| Xem lời giải | `xem_loi_giai(luot)` chỉ lượt LUYEN_TAP đã nộp, qua mốc công bố nếu cấu hình; đề DANH_GIA không công bố qua RPC này |
| Tiến độ bài học | `xac_nhan_bai_hoc(hoc_vien,bai)` chỉ service_role sau khi backend xác minh việc học; trigger tính tổng % |
| Hoàn thành bước | `hoan_thanh_buoc(buoc,luot)` học viên sở hữu, đang được học; deferred trigger kiểm chứng kết quả |
| Phản hồi gợi ý | `phan_hoi_goi_y(goi_y,phan_hoi)` chỉ chủ gợi ý; giá trị HUU_ICH/KHONG_PHU_HOP hoặc NULL |
| Tìm kiếm vector | Public invoker RPC, quyền đọc/RLS vẫn áp dụng |

Để chặn rò rỉ giữa đề cũ và đề đang diễn ra, câu luyện và câu đánh giá **không được dùng chung trong bất kỳ đề nào**. Dùng bản sao câu hỏi mới nếu cần tách hai tập. Đề đánh giá không trả đáp án chi tiết dù có mốc `cong_bo_dap_an_luc`; chỉ trả tổng điểm. Mốc này áp dụng việc trì hoãn lời giải của đề luyện. Đây là chính sách bảo mật có chủ đích, chưa cung cấp chức năng công bố chi tiết bài đánh giá.

Một lượt DANG_LAM tồn tại duy nhất cho cặp học viên–đề. RPC bắt đầu trả cùng ID kể cả đã hết giờ; phải gọi nop_bai để kết thúc HET_GIO rồi mới bắt đầu lần mới. Không nhận câu trả lời tại/sau `han_nop`, nhưng nộp muộn vẫn chấm các câu hợp lệ đã lưu. Giờ dùng clock_timestamp của database, không tin timestamp client.

`private` phải **không nằm trong exposed schemas của PostgREST**. Schema này có USAGE/EXECUTE cho các helper cần thiết, nhưng hàm trigger và backend-only không cấp client. Không tạo SECURITY DEFINER public. Hệ thống dùng database profile để kiểm tra trạng thái khóa mỗi request, không tin quyền trong user_metadata hoặc JWT cũ. Service_role có BYPASSRLS là thành phần tin cậy; FastAPI phải kiểm tra người gọi và phạm vi trước khi dùng nó, ưu tiên gọi RPC với JWT người dùng cho thao tác học viên.

Không dùng broad GRANT mặc định. Thu hồi cả PUBLIC, ACL bảng/cột/sequence/hàm rồi cấp lại rõ ràng. Admin có quyền đọc và quản lý nội dung qua RLS; thao tác thay quyền và ghi kết quả đi backend, không mở client sửa điểm dưới danh nghĩa Admin.

## Lịch sử, transaction và giới hạn thiết kế

- Dùng RESTRICT/NO ACTION thay xóa dây chuyền; Auth user/profile đã có hồ sơ học không bị xóa dây chuyền. Khóa tài khoản và ẩn khóa/đề thay vì hard delete. Vai trò đang được tham chiếu phải còn đúng loại; không chuyển học viên có lịch sử thành giảng viên trong cùng mô hình một vai trò. Khi cần nhiều vai trò cần migration mô hình riêng.
- Đề đã có lượt không đổi cấu trúc, trọng số hoặc nội dung; cho phép đổi trạng thái ẩn/xuất bản để quản trị. Câu, lựa chọn, đáp án và cạnh nguồn đã dùng không sửa/xóa. Phiên bản mới là bản ghi với ID mới; chưa thêm bảng version vì ID bản ghi hiện có đã đủ phân biệt lịch sử.
- FK luôn kiểm tra quan hệ tồn tại. Quan hệ phân cấp bị khóa không đổi ID/FK; trigger deferred kiểm tra thêm điều kiện trên bảng cha/con khi thay đổi trạng thái/nội dung. Không có CHECK chứa truy vấn sang bảng khác.
- Lượt hoàn tất và lịch sử đánh giá bất biến; xóa khóa/đề/câu không làm mất học sử. Nộp gọi lại không chấm/cộng BKT lần nữa. Cập nhật đoạn nguồn đã dùng chỉ được thay embedding/model, không thay nội dung/trang.
- Tổng tiến độ là số bài hoàn thành / số bài của khóa *100 (khóa chưa có bài =0). Thêm/xóa/sửa bài hoặc ghi tiến độ kích hoạt tính lại. Hủy đăng ký giữ lịch sử và %, nhưng chặn ghi học mới qua RPC. Service_role là trusted writer, không dùng DML tùy tiện thay cho RPC nghiệp vụ.
- Để chặn race condition giữa xuất bản, sửa cấu trúc, graph và nộp, MVP dùng **một transaction advisory lock (73521,1) cho toàn bộ ghi public**, lấy trước thao tác; chỉ chấp nhận READ COMMITTED. Trigger deferred kiểm tra trạng thái cuối transaction. Đây là lựa chọn đơn giản bảo toàn toàn vẹn cho đề tài, **giới hạn thông lượng ghi** và validator còn quét toàn tập nhiều lần. Chưa tối ưu cho nhiều người nộp đồng thời. Khi tăng quy mô phải thay bằng composite FK/row guard và lock theo khóa/chủ đề với test concurrency đa kết nối; không bỏ lock đơn thuần.
- Không chứng minh concurrency bằng PGlite một kết nối. Cần test hai transaction đồng thời trên PostgreSQL/Supabase test trước production. Frontend tự timeout không thay deadline DB.

## Storage và dữ liệu nhạy cảm

Bucket `tai-lieu` private; PDF tối đa **20 MiB**, MIME `application/pdf`. Đường dẫn `<khoa_hoc_id>/<file_id_an_toan>.pdf`, chỉ chữ/số/_/- cho tên. Không cast phần đường dẫn không tin cậy sang bigint; policy so khớp metadata chính xác. `pham_vi` mặc định NOI_BO nên tài liệu sinh đề không tự công khai cho học viên. Học viên chỉ đọc HOC_VIEN khi đăng ký đang hiệu lực và khóa xuất bản.

Giảng viên/admin đặt metadata trong bảng trước, upload qua Storage API vào đúng key; các key khác không được phép dù biết mã khóa. Client không overwrite/delete file để bảo toàn PDF bằng chứng. Backend quản trị xử lý thay phiên bản/xóa đối tượng chưa tham chiếu bằng Storage API; không DELETE trực tiếp storage.objects. Nên dùng file key UUID mới mỗi lần tải.

Signed URL chỉ tạo cho tài liệu đã kiểm tra quyền, TTL ngắn (ví dụ 60 giây); URL còn hiệu lực đến hết TTL dù tài khoản vừa khóa. Không gửi signed URL tài liệu nội bộ cho học viên. Bucket config không thay MIME sniffing/kiểm tra virus ở backend. Trong local chỉ có contract metadata; chưa chứng minh upload HTTP hoặc signed URL thật.

Do upload và metadata không nằm trong một transaction phân tán, có thể có metadata đang đợi file hoặc orphan do gián đoạn. Chạy `supabase/storage-audit.sql` bằng quyền backend/admin để đối soát missing object/metadata/size/MIME; xử lý thủ công hoặc job backend có kiểm soát. Chưa áp đặt FK/trigger trên bảng Storage do Supabase quản lý. SHA-256 phải tính từ bytes thực, không tin client. Không lưu PDF/video nhị phân vào PostgreSQL.

Không đặt service_role key, password, access token hoặc AI key vào frontend/Git/log/tài liệu. `.env*` và thư mục tạm được ignore. Không ghi prompt chứa bí mật/PII vào `nhat_ky_ai`; backend cần rút gọn/redact và có chính sách retention. Bảng log là kỹ thuật, không phải thực thể AI nghiệp vụ.

## Triển khai và trạng thái quyền

**Đã triển khai và xác minh trên Supabase** project E-Learning (derkuplzvtyulpobwyew), PostgreSQL 17.12. Migration 20261213125412_khoi_tao_hoc_tap_an_toan. Trước triển khai: 0 bảng public, 0 tài khoản Auth, 0 migration, bucket/policy trống; chỉ có hàm hệ thống rls_auto_enable. Sau triển khai: **31 bảng bật RLS, 219 cột, 31 PK, 61 FK, 70 CHECK, 16 UNIQUE, 93 index, 81 policy public, 101 trigger public, pgvector 0.8.2, 2 HNSW**. Bucket tai-lieu private, PDF tối đa 20 MiB. Hàm RLS hệ thống và ACL được giữ nguyên.

**Kiểm thử hosted: 19 nhóm PASS** bằng SET ROLE anon/authenticated/service_role với Admin, 2 giảng viên và 2 học viên. Dữ liệu test nằm trong subtransaction rollback; xác minh sau test 0 tài khoản Auth, 0 khóa học, 0 lượt làm bài. Script: supabase/tests-hosted.sql. Chưa kiểm thử HTTP Auth/Storage, signed URL, concurrency đa kết nối và đề luyện cá nhân trên hosted (local đã kiểm tra).

Security Advisors có 2 WARN trên hàm hệ thống có sẵn public.rls_auto_enable() do quyền EXECUTE cho anon/authenticated; không có cảnh báo hàm ứng dụng. Chưa thay quyền hàm hệ thống. Bằng chứng: docs/evidence/remote-deployment.json. Lỗi CLI 403 trước đó vẫn được giữ như lịch sử tại remote-preflight.json; MCP OAuth hiện đã hoạt động.

## Tái tạo và tài liệu nguồn

```powershell
npm.cmd ci
npm.cmd run build:db
npm.cmd run test:db
npm.cmd run docs:db
```

File `supabase/sql/*.sql` và builder là nguồn soạn schema; builder giữ các thực thể/cột gốc từ archive và bổ sung v2. Schema đầy đủ và migration khởi tạo được đồng bộ tự động. Test không cần Docker, không dùng kết nối hosted, không chứa key. Catalog và báo cáo được sinh lại từ PostgreSQL local. Archive v1 là bằng chứng thiết kế cũ, không phải migration để chạy lại.

`supabase/config.jsonc` do CLI v3 khởi tạo cho local, chỉ expose public/graphql_public, tắt tự cấp quyền bảng mới và tắt seed. `db.major_version=17` là mặc định cấu hình local, **chưa đối chiếu với phiên bản Supabase đích**. Test PGlite hiện chạy PostgreSQL 19; cần kiểm thử lại đúng major version/extension version của hosted project sau khi có quyền. Không coi kết quả local là chứng nhận tương thích runtime hoàn toàn với remote.

Nguồn tham khảo đã kiểm tra khi thiết kế: [Supabase changelog](https://supabase.com/changelog), [pgvector](https://supabase.com/docs/guides/database/extensions/pgvector), [RLS và quyền](https://supabase.com/docs/guides/database/postgres/row-level-security), [Storage access](https://supabase.com/docs/guides/storage/security/access-control), [model card](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2). CLI v3 mặc định local; tất cả lệnh đọc remote phải chỉ đích tường minh, không dùng cờ CLI v2 theo trí nhớ.


## Từ điển dữ liệu đầy đủ

### bai_hoc

Bài học video/văn bản/tài liệu thuộc chương và chủ đề tùy chọn.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| chuong_id | bigint | NO | — |
| chu_de_id | bigint | YES | — |
| tieu_de | text | NO | — |
| loai_noi_dung | text | NO | — |
| duong_dan | text | YES | — |
| noi_dung | text | YES | — |
| thoi_luong | integer | YES | — |
| thu_tu | integer | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
bai_hoc_check: CHECK (((thu_tu > 0) AND ((thoi_luong IS NULL) OR (thoi_luong > 0))))
bai_hoc_chu_de_id_fkey: FOREIGN KEY (chu_de_id) REFERENCES chu_de(id) ON DELETE RESTRICT
bai_hoc_chuong_id_fkey: FOREIGN KEY (chuong_id) REFERENCES chuong(id) ON DELETE RESTRICT
bai_hoc_chuong_id_not_null: NOT NULL chuong_id
bai_hoc_chuong_id_thu_tu_key: UNIQUE (chuong_id, thu_tu) DEFERRABLE INITIALLY DEFERRED
bai_hoc_id_not_null: NOT NULL id
bai_hoc_loai_noi_dung_check: CHECK ((loai_noi_dung = ANY (ARRAY['VIDEO'::text, 'VAN_BAN'::text, 'TAI_LIEU'::text])))
bai_hoc_loai_noi_dung_not_null: NOT NULL loai_noi_dung
bai_hoc_pkey: PRIMARY KEY (id)
bai_hoc_thu_tu_not_null: NOT NULL thu_tu
bai_hoc_tieu_de_not_null: NOT NULL tieu_de
ck_noi_dung_bai: CHECK ((((loai_noi_dung = 'VAN_BAN'::text) AND (noi_dung IS NOT NULL) AND (length(btrim(noi_dung)) > 0) AND (duong_dan IS NULL)) OR ((loai_noi_dung = ANY (ARRAY['VIDEO'::text, 'TAI_LIEU'::text])) AND (duong_dan IS NOT NULL) AND (length(btrim(duong_dan)) > 0) AND (noi_dung IS NULL))))
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### bai_kiem_tra

Đề cấp chương/khóa, đánh giá/luyện tập, dùng chung/cá nhân.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| khoa_hoc_id | bigint | NO | — |
| chuong_id | bigint | YES | — |
| tieu_de | text | NO | — |
| loai | text | NO | — |
| thoi_gian_phut | integer | NO | 30 |
| diem_dat | numeric(5,2) | NO | 50 |
| trang_thai | text | NO | 'NHAP'::text |
| nguoi_tao_id | uuid | NO | — |
| ngay_tao | timestamp with time zone | NO | now() |
| muc_dich | text | NO | 'DANH_GIA'::text |
| pham_vi | text | NO | 'KHOA_HOC'::text |
| hoc_vien_id | uuid | YES | — |
| cong_bo_dap_an_luc | timestamp with time zone | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
bai_kiem_tra_check: CHECK ((((loai = 'CHUONG'::text) AND (chuong_id IS NOT NULL)) OR ((loai = 'KHOA_HOC'::text) AND (chuong_id IS NULL))))
bai_kiem_tra_chuong_id_fkey: FOREIGN KEY (chuong_id) REFERENCES chuong(id) ON DELETE RESTRICT
bai_kiem_tra_diem_dat_not_null: NOT NULL diem_dat
bai_kiem_tra_hoc_vien_id_fkey: FOREIGN KEY (hoc_vien_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
bai_kiem_tra_id_not_null: NOT NULL id
bai_kiem_tra_khoa_hoc_id_fkey: FOREIGN KEY (khoa_hoc_id) REFERENCES khoa_hoc(id) ON DELETE RESTRICT
bai_kiem_tra_khoa_hoc_id_not_null: NOT NULL khoa_hoc_id
bai_kiem_tra_loai_check: CHECK ((loai = ANY (ARRAY['CHUONG'::text, 'KHOA_HOC'::text])))
bai_kiem_tra_loai_not_null: NOT NULL loai
bai_kiem_tra_muc_dich_check: CHECK ((muc_dich = ANY (ARRAY['DANH_GIA'::text, 'LUYEN_TAP'::text])))
bai_kiem_tra_muc_dich_not_null: NOT NULL muc_dich
bai_kiem_tra_ngay_tao_not_null: NOT NULL ngay_tao
bai_kiem_tra_nguoi_tao_id_fkey: FOREIGN KEY (nguoi_tao_id) REFERENCES nguoi_dung(id)
bai_kiem_tra_nguoi_tao_id_not_null: NOT NULL nguoi_tao_id
bai_kiem_tra_pham_vi_check: CHECK ((pham_vi = ANY (ARRAY['KHOA_HOC'::text, 'CA_NHAN'::text])))
bai_kiem_tra_pham_vi_not_null: NOT NULL pham_vi
bai_kiem_tra_pkey: PRIMARY KEY (id)
bai_kiem_tra_thoi_gian_phut_not_null: NOT NULL thoi_gian_phut
bai_kiem_tra_tieu_de_not_null: NOT NULL tieu_de
bai_kiem_tra_trang_thai_check: CHECK ((trang_thai = ANY (ARRAY['NHAP'::text, 'DA_XUAT_BAN'::text, 'AN'::text])))
bai_kiem_tra_trang_thai_not_null: NOT NULL trang_thai
ck_de_ca_nhan: CHECK (((pham_vi = 'CA_NHAN'::text) = (hoc_vien_id IS NOT NULL)))
ck_diem_dat: CHECK (((diem_dat >= (0)::numeric) AND (diem_dat <= (100)::numeric)))
ck_thoi_gian_de: CHECK (((thoi_gian_phut >= 1) AND (thoi_gian_phut <= 1440)))
tach_cau: TRIGGER DEFERRABLE INITIALLY DEFERRED
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### bai_kiem_tra_cau_hoi

Quan hệ đề–câu hỏi, thứ tự và trọng số điểm.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| bai_kiem_tra_id | bigint | NO | — |
| cau_hoi_id | bigint | NO | — |
| thu_tu | integer | NO | — |
| diem | numeric(5,2) | NO | 1 |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
bai_kiem_tra_cau_hoi_bai_kiem_tra_id_fkey: FOREIGN KEY (bai_kiem_tra_id) REFERENCES bai_kiem_tra(id) ON DELETE RESTRICT
bai_kiem_tra_cau_hoi_bai_kiem_tra_id_not_null: NOT NULL bai_kiem_tra_id
bai_kiem_tra_cau_hoi_bai_kiem_tra_id_thu_tu_key: UNIQUE (bai_kiem_tra_id, thu_tu) DEFERRABLE INITIALLY DEFERRED
bai_kiem_tra_cau_hoi_cau_hoi_id_fkey: FOREIGN KEY (cau_hoi_id) REFERENCES cau_hoi(id)
bai_kiem_tra_cau_hoi_cau_hoi_id_not_null: NOT NULL cau_hoi_id
bai_kiem_tra_cau_hoi_check: CHECK (((thu_tu > 0) AND (diem > (0)::numeric)))
bai_kiem_tra_cau_hoi_diem_not_null: NOT NULL diem
bai_kiem_tra_cau_hoi_pkey: PRIMARY KEY (bai_kiem_tra_id, cau_hoi_id)
bai_kiem_tra_cau_hoi_thu_tu_not_null: NOT NULL thu_tu
tach_cau: TRIGGER DEFERRABLE INITIALLY DEFERRED
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### buoc_lo_trinh

Bước ôn bài/luyện tập/kiểm tra; việc hoàn thành phải có bằng chứng phù hợp.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| lo_trinh_id | bigint | NO | — |
| thu_tu | integer | NO | — |
| loai_buoc | text | NO | — |
| chu_de_id | bigint | YES | — |
| bai_hoc_id | bigint | YES | — |
| bai_kiem_tra_id | bigint | YES | — |
| so_cau_luyen_tap | integer | YES | — |
| ly_do | text | YES | — |
| trang_thai | text | NO | 'CHUA_LAM'::text |
| luot_hoan_thanh_id | bigint | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
buoc_lo_trinh_bai_hoc_id_fkey: FOREIGN KEY (bai_hoc_id) REFERENCES bai_hoc(id) ON DELETE RESTRICT
buoc_lo_trinh_bai_kiem_tra_id_fkey: FOREIGN KEY (bai_kiem_tra_id) REFERENCES bai_kiem_tra(id) ON DELETE RESTRICT
buoc_lo_trinh_check: CHECK ((((loai_buoc = 'XEM_BAI_HOC'::text) AND (bai_hoc_id IS NOT NULL)) OR ((loai_buoc = 'LAM_BAI_KIEM_TRA'::text) AND (bai_kiem_tra_id IS NOT NULL)) OR ((loai_buoc = 'LAM_CAU_HOI_LUYEN_TAP'::text) AND (chu_de_id IS NOT NULL) AND (so_cau_luyen_tap IS NOT NULL) AND (bai_kiem_tra_id IS NOT NULL))))
buoc_lo_trinh_chu_de_id_fkey: FOREIGN KEY (chu_de_id) REFERENCES chu_de(id) ON DELETE RESTRICT
buoc_lo_trinh_id_not_null: NOT NULL id
buoc_lo_trinh_lo_trinh_id_fkey: FOREIGN KEY (lo_trinh_id) REFERENCES lo_trinh_hoc_tap(id) ON DELETE RESTRICT
buoc_lo_trinh_lo_trinh_id_not_null: NOT NULL lo_trinh_id
buoc_lo_trinh_lo_trinh_id_thu_tu_key: UNIQUE (lo_trinh_id, thu_tu)
buoc_lo_trinh_loai_buoc_check: CHECK ((loai_buoc = ANY (ARRAY['XEM_BAI_HOC'::text, 'LAM_CAU_HOI_LUYEN_TAP'::text, 'LAM_BAI_KIEM_TRA'::text])))
buoc_lo_trinh_loai_buoc_not_null: NOT NULL loai_buoc
buoc_lo_trinh_luot_hoan_thanh_id_fkey: FOREIGN KEY (luot_hoan_thanh_id) REFERENCES luot_lam_bai(id) ON DELETE RESTRICT
buoc_lo_trinh_pkey: PRIMARY KEY (id)
buoc_lo_trinh_thu_tu_check: CHECK ((thu_tu > 0))
buoc_lo_trinh_thu_tu_not_null: NOT NULL thu_tu
buoc_lo_trinh_trang_thai_check: CHECK ((trang_thai = ANY (ARRAY['CHUA_LAM'::text, 'HOAN_THANH'::text])))
buoc_lo_trinh_trang_thai_not_null: NOT NULL trang_thai
ck_buoc_loai: CHECK ((((loai_buoc = 'XEM_BAI_HOC'::text) AND (bai_hoc_id IS NOT NULL) AND (bai_kiem_tra_id IS NULL) AND (so_cau_luyen_tap IS NULL) AND (luot_hoan_thanh_id IS NULL)) OR ((loai_buoc = 'LAM_CAU_HOI_LUYEN_TAP'::text) AND (bai_hoc_id IS NULL) AND (bai_kiem_tra_id IS NOT NULL) AND (chu_de_id IS NOT NULL) AND (so_cau_luyen_tap > 0)) OR ((loai_buoc = 'LAM_BAI_KIEM_TRA'::text) AND (bai_hoc_id IS NULL) AND (bai_kiem_tra_id IS NOT NULL) AND (so_cau_luyen_tap IS NULL))))
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### cau_hoi

Ngân hàng câu hỏi một lựa chọn đúng; dùng chung cho AI và giảng viên.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| chu_de_id | bigint | NO | — |
| tai_lieu_id | bigint | YES | — |
| nguoi_tao_id | uuid | NO | — |
| noi_dung | text | NO | — |
| do_kho | text | NO | 'TRUNG_BINH'::text |
| nguon_tao | text | NO | 'THU_CONG'::text |
| trang_thai_duyet | text | NO | 'CHO_DUYET'::text |
| nguoi_duyet_id | uuid | YES | — |
| ngay_tao | timestamp with time zone | NO | now() |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
cau_hoi_chu_de_id_fkey: FOREIGN KEY (chu_de_id) REFERENCES chu_de(id)
cau_hoi_chu_de_id_not_null: NOT NULL chu_de_id
cau_hoi_do_kho_check: CHECK ((do_kho = ANY (ARRAY['DE'::text, 'TRUNG_BINH'::text, 'KHO'::text])))
cau_hoi_do_kho_not_null: NOT NULL do_kho
cau_hoi_id_not_null: NOT NULL id
cau_hoi_ngay_tao_not_null: NOT NULL ngay_tao
cau_hoi_nguoi_duyet_id_fkey: FOREIGN KEY (nguoi_duyet_id) REFERENCES nguoi_dung(id)
cau_hoi_nguoi_tao_id_fkey: FOREIGN KEY (nguoi_tao_id) REFERENCES nguoi_dung(id)
cau_hoi_nguoi_tao_id_not_null: NOT NULL nguoi_tao_id
cau_hoi_nguon_tao_check: CHECK ((nguon_tao = ANY (ARRAY['THU_CONG'::text, 'AI'::text])))
cau_hoi_nguon_tao_not_null: NOT NULL nguon_tao
cau_hoi_noi_dung_check: CHECK ((length(btrim(noi_dung)) > 0))
cau_hoi_noi_dung_not_null: NOT NULL noi_dung
cau_hoi_pkey: PRIMARY KEY (id)
cau_hoi_tai_lieu_id_fkey: FOREIGN KEY (tai_lieu_id) REFERENCES tai_lieu(id) ON DELETE RESTRICT
cau_hoi_trang_thai_duyet_check: CHECK ((trang_thai_duyet = ANY (ARRAY['CHO_DUYET'::text, 'DA_DUYET'::text, 'TU_CHOI'::text])))
cau_hoi_trang_thai_duyet_not_null: NOT NULL trang_thai_duyet
ck_nguoi_duyet: CHECK (((trang_thai_duyet <> 'DA_DUYET'::text) OR (nguoi_duyet_id IS NOT NULL)))
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### cau_hoi_doan_tai_lieu

Bằng chứng N:N giữa câu hỏi và các đoạn tài liệu nguồn.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| cau_hoi_id | bigint | NO | — |
| doan_tai_lieu_id | bigint | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
cau_hoi_doan_tai_lieu_cau_hoi_id_fkey: FOREIGN KEY (cau_hoi_id) REFERENCES cau_hoi(id) ON DELETE RESTRICT
cau_hoi_doan_tai_lieu_cau_hoi_id_not_null: NOT NULL cau_hoi_id
cau_hoi_doan_tai_lieu_doan_tai_lieu_id_fkey: FOREIGN KEY (doan_tai_lieu_id) REFERENCES doan_tai_lieu(id) ON DELETE RESTRICT
cau_hoi_doan_tai_lieu_doan_tai_lieu_id_not_null: NOT NULL doan_tai_lieu_id
cau_hoi_doan_tai_lieu_pkey: PRIMARY KEY (cau_hoi_id, doan_tai_lieu_id)
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### chu_de

Đơn vị kiến thức thuộc chương; mang bộ tham số BKT và phiên bản cấu hình.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| chuong_id | bigint | NO | — |
| ten | text | NO | — |
| mo_ta | text | YES | — |
| bkt_p_l0 | double precision | NO | 0.2 |
| bkt_p_t | double precision | NO | 0.1 |
| bkt_p_g | double precision | NO | 0.2 |
| bkt_p_s | double precision | NO | 0.1 |
| bkt_phien_ban | text | NO | 'bkt-v1'::text |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
chu_de_bkt_p_g_check: CHECK (((bkt_p_g > (0)::double precision) AND (bkt_p_g < (1)::double precision)))
chu_de_bkt_p_g_not_null: NOT NULL bkt_p_g
chu_de_bkt_p_l0_check: CHECK (((bkt_p_l0 >= (0)::double precision) AND (bkt_p_l0 <= (1)::double precision)))
chu_de_bkt_p_l0_not_null: NOT NULL bkt_p_l0
chu_de_bkt_p_s_check: CHECK (((bkt_p_s > (0)::double precision) AND (bkt_p_s < (1)::double precision)))
chu_de_bkt_p_s_not_null: NOT NULL bkt_p_s
chu_de_bkt_p_t_check: CHECK (((bkt_p_t >= (0)::double precision) AND (bkt_p_t <= (1)::double precision)))
chu_de_bkt_p_t_not_null: NOT NULL bkt_p_t
chu_de_bkt_phien_ban_not_null: NOT NULL bkt_phien_ban
chu_de_chuong_id_fkey: FOREIGN KEY (chuong_id) REFERENCES chuong(id) ON DELETE RESTRICT
chu_de_chuong_id_not_null: NOT NULL chuong_id
chu_de_chuong_id_ten_key: UNIQUE (chuong_id, ten)
chu_de_id_not_null: NOT NULL id
chu_de_pkey: PRIMARY KEY (id)
chu_de_ten_not_null: NOT NULL ten
ck_bkt_phan_biet: CHECK (((bkt_p_g + bkt_p_s) < (1)::double precision))
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### chu_de_tien_quyet

Cạnh kiến thức tiên quyết trong cùng khóa học, đồ thị có hướng không chu trình.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| chu_de_id | bigint | NO | — |
| chu_de_tien_quyet_id | bigint | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
chu_de_tien_quyet_check: CHECK ((chu_de_id <> chu_de_tien_quyet_id))
chu_de_tien_quyet_chu_de_id_fkey: FOREIGN KEY (chu_de_id) REFERENCES chu_de(id) ON DELETE RESTRICT
chu_de_tien_quyet_chu_de_id_not_null: NOT NULL chu_de_id
chu_de_tien_quyet_chu_de_tien_quyet_id_fkey: FOREIGN KEY (chu_de_tien_quyet_id) REFERENCES chu_de(id) ON DELETE RESTRICT
chu_de_tien_quyet_chu_de_tien_quyet_id_not_null: NOT NULL chu_de_tien_quyet_id
chu_de_tien_quyet_pkey: PRIMARY KEY (chu_de_id, chu_de_tien_quyet_id)
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### chuong

Chương thuộc duy nhất một khóa học.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| khoa_hoc_id | bigint | NO | — |
| tieu_de | text | NO | — |
| thu_tu | integer | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
chuong_id_not_null: NOT NULL id
chuong_khoa_hoc_id_fkey: FOREIGN KEY (khoa_hoc_id) REFERENCES khoa_hoc(id) ON DELETE RESTRICT
chuong_khoa_hoc_id_not_null: NOT NULL khoa_hoc_id
chuong_khoa_hoc_id_thu_tu_key: UNIQUE (khoa_hoc_id, thu_tu) DEFERRABLE INITIALLY DEFERRED
chuong_pkey: PRIMARY KEY (id)
chuong_thu_tu_check: CHECK ((thu_tu > 0))
chuong_thu_tu_not_null: NOT NULL thu_tu
chuong_tieu_de_not_null: NOT NULL tieu_de
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### dang_ky_khoa_hoc

Quan hệ học viên–khóa học; trạng thái và tổng tiến độ được dẫn xuất.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| hoc_vien_id | uuid | NO | — |
| khoa_hoc_id | bigint | NO | — |
| ngay_dang_ky | timestamp with time zone | NO | now() |
| trang_thai | text | NO | 'DANG_HOC'::text |
| tien_do_phan_tram | numeric(5,2) | NO | 0 |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
dang_ky_khoa_hoc_hoc_vien_id_fkey: FOREIGN KEY (hoc_vien_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
dang_ky_khoa_hoc_hoc_vien_id_khoa_hoc_id_key: UNIQUE (hoc_vien_id, khoa_hoc_id)
dang_ky_khoa_hoc_hoc_vien_id_not_null: NOT NULL hoc_vien_id
dang_ky_khoa_hoc_id_not_null: NOT NULL id
dang_ky_khoa_hoc_khoa_hoc_id_fkey: FOREIGN KEY (khoa_hoc_id) REFERENCES khoa_hoc(id) ON DELETE RESTRICT
dang_ky_khoa_hoc_khoa_hoc_id_not_null: NOT NULL khoa_hoc_id
dang_ky_khoa_hoc_ngay_dang_ky_not_null: NOT NULL ngay_dang_ky
dang_ky_khoa_hoc_pkey: PRIMARY KEY (id)
dang_ky_khoa_hoc_tien_do_phan_tram_check: CHECK (((tien_do_phan_tram >= (0)::numeric) AND (tien_do_phan_tram <= (100)::numeric)))
dang_ky_khoa_hoc_tien_do_phan_tram_not_null: NOT NULL tien_do_phan_tram
dang_ky_khoa_hoc_trang_thai_check: CHECK ((trang_thai = ANY (ARRAY['DANG_HOC'::text, 'HOAN_THANH'::text, 'HUY'::text])))
dang_ky_khoa_hoc_trang_thai_not_null: NOT NULL trang_thai
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### danh_gia_nang_luc

Lịch sử đánh giá một chủ đề trong một lượt; lưu xác suất trước/sau và tham số BKT.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| luot_lam_bai_id | bigint | NO | — |
| hoc_vien_id | uuid | NO | — |
| chu_de_id | bigint | NO | — |
| so_cau | integer | NO | — |
| so_cau_dung | integer | NO | — |
| ty_le_dung | numeric(5,2) | NO | — |
| muc_do | text | NO | — |
| nhan_xet | text | YES | — |
| ngay_tao | timestamp with time zone | NO | now() |
| bkt_phien_ban | text | NO | 'bkt-v1'::text |
| bkt_tham_so | jsonb | NO | '{}'::jsonb |
| xac_suat_truoc | double precision | YES | — |
| xac_suat_sau | double precision | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
ck_danh_gia: CHECK (((so_cau > 0) AND ((so_cau_dung >= 0) AND (so_cau_dung <= so_cau)) AND ((ty_le_dung >= (0)::numeric) AND (ty_le_dung <= (100)::numeric))))
danh_gia_nang_luc_bkt_phien_ban_not_null: NOT NULL bkt_phien_ban
danh_gia_nang_luc_bkt_tham_so_not_null: NOT NULL bkt_tham_so
danh_gia_nang_luc_chu_de_id_fkey: FOREIGN KEY (chu_de_id) REFERENCES chu_de(id)
danh_gia_nang_luc_chu_de_id_not_null: NOT NULL chu_de_id
danh_gia_nang_luc_hoc_vien_id_fkey: FOREIGN KEY (hoc_vien_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
danh_gia_nang_luc_hoc_vien_id_not_null: NOT NULL hoc_vien_id
danh_gia_nang_luc_id_not_null: NOT NULL id
danh_gia_nang_luc_luot_lam_bai_id_chu_de_id_key: UNIQUE (luot_lam_bai_id, chu_de_id)
danh_gia_nang_luc_luot_lam_bai_id_fkey: FOREIGN KEY (luot_lam_bai_id) REFERENCES luot_lam_bai(id) ON DELETE RESTRICT
danh_gia_nang_luc_luot_lam_bai_id_not_null: NOT NULL luot_lam_bai_id
danh_gia_nang_luc_muc_do_check: CHECK ((muc_do = ANY (ARRAY['YEU'::text, 'TRUNG_BINH'::text, 'KHA'::text, 'GIOI'::text])))
danh_gia_nang_luc_muc_do_not_null: NOT NULL muc_do
danh_gia_nang_luc_ngay_tao_not_null: NOT NULL ngay_tao
danh_gia_nang_luc_pkey: PRIMARY KEY (id)
danh_gia_nang_luc_so_cau_dung_not_null: NOT NULL so_cau_dung
danh_gia_nang_luc_so_cau_not_null: NOT NULL so_cau
danh_gia_nang_luc_ty_le_dung_not_null: NOT NULL ty_le_dung
danh_gia_nang_luc_xac_suat_sau_check: CHECK (((xac_suat_sau >= (0)::double precision) AND (xac_suat_sau <= (1)::double precision)))
danh_gia_nang_luc_xac_suat_truoc_check: CHECK (((xac_suat_truoc >= (0)::double precision) AND (xac_suat_truoc <= (1)::double precision)))
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### dap_an

Đáp án đúng và lời giải tách khỏi nội dung học viên được đọc.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| cau_hoi_id | bigint | NO | — |
| lua_chon_id | bigint | NO | — |
| giai_thich | text | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
dap_an_cau_hoi_id_fkey: FOREIGN KEY (cau_hoi_id) REFERENCES cau_hoi(id) ON DELETE RESTRICT
dap_an_cau_hoi_id_not_null: NOT NULL cau_hoi_id
dap_an_lua_chon_id_cau_hoi_id_fkey: FOREIGN KEY (lua_chon_id, cau_hoi_id) REFERENCES lua_chon(id, cau_hoi_id)
dap_an_lua_chon_id_not_null: NOT NULL lua_chon_id
dap_an_pkey: PRIMARY KEY (cau_hoi_id)
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### doan_tai_lieu

Đoạn văn bản có tọa độ trang, thứ tự và embedding hiện hành cho RAG.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| tai_lieu_id | bigint | NO | — |
| noi_dung | text | NO | — |
| trang_bat_dau | integer | NO | — |
| trang_ket_thuc | integer | NO | — |
| thu_tu | integer | NO | — |
| embedding | extensions.vector(384) | YES | — |
| embedding_model | text | YES | — |
| ngay_tao | timestamp with time zone | NO | now() |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
doan_tai_lieu_check: CHECK ((trang_ket_thuc >= trang_bat_dau))
doan_tai_lieu_check1: CHECK ((((embedding IS NULL) AND (embedding_model IS NULL)) OR ((embedding IS NOT NULL) AND (embedding_model IS NOT NULL) AND (embedding_model = 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'::text) AND (extensions.vector_norm(embedding) > (0)::double precision))))
doan_tai_lieu_id_not_null: NOT NULL id
doan_tai_lieu_ngay_tao_not_null: NOT NULL ngay_tao
doan_tai_lieu_noi_dung_check: CHECK ((length(btrim(noi_dung)) > 0))
doan_tai_lieu_noi_dung_not_null: NOT NULL noi_dung
doan_tai_lieu_pkey: PRIMARY KEY (id)
doan_tai_lieu_tai_lieu_id_fkey: FOREIGN KEY (tai_lieu_id) REFERENCES tai_lieu(id) ON DELETE RESTRICT
doan_tai_lieu_tai_lieu_id_not_null: NOT NULL tai_lieu_id
doan_tai_lieu_tai_lieu_id_thu_tu_key: UNIQUE (tai_lieu_id, thu_tu)
doan_tai_lieu_thu_tu_check: CHECK ((thu_tu > 0))
doan_tai_lieu_thu_tu_not_null: NOT NULL thu_tu
doan_tai_lieu_trang_bat_dau_check: CHECK ((trang_bat_dau > 0))
doan_tai_lieu_trang_bat_dau_not_null: NOT NULL trang_bat_dau
doan_tai_lieu_trang_ket_thuc_not_null: NOT NULL trang_ket_thuc
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### goi_y_khoa_hoc

Lịch sử gợi ý, phiên bản thuật toán, điểm phù hợp và phản hồi của học viên.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| hoc_vien_id | uuid | NO | — |
| khoa_hoc_id | bigint | NO | — |
| diem_phu_hop | numeric(5,4) | NO | — |
| ly_do | text | YES | — |
| da_xem | boolean | NO | false |
| da_dang_ky | boolean | NO | false |
| ngay_tao | timestamp with time zone | NO | now() |
| phien_ban_thuat_toan | text | NO | 'content-v1'::text |
| phan_hoi | text | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
goi_y_khoa_hoc_da_dang_ky_not_null: NOT NULL da_dang_ky
goi_y_khoa_hoc_da_xem_not_null: NOT NULL da_xem
goi_y_khoa_hoc_diem_phu_hop_check: CHECK (((diem_phu_hop >= (0)::numeric) AND (diem_phu_hop <= (1)::numeric)))
goi_y_khoa_hoc_diem_phu_hop_not_null: NOT NULL diem_phu_hop
goi_y_khoa_hoc_hoc_vien_id_fkey: FOREIGN KEY (hoc_vien_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
goi_y_khoa_hoc_hoc_vien_id_not_null: NOT NULL hoc_vien_id
goi_y_khoa_hoc_id_not_null: NOT NULL id
goi_y_khoa_hoc_khoa_hoc_id_fkey: FOREIGN KEY (khoa_hoc_id) REFERENCES khoa_hoc(id) ON DELETE RESTRICT
goi_y_khoa_hoc_khoa_hoc_id_not_null: NOT NULL khoa_hoc_id
goi_y_khoa_hoc_ngay_tao_not_null: NOT NULL ngay_tao
goi_y_khoa_hoc_phan_hoi_check: CHECK ((phan_hoi = ANY (ARRAY['HUU_ICH'::text, 'KHONG_PHU_HOP'::text])))
goi_y_khoa_hoc_phien_ban_thuat_toan_not_null: NOT NULL phien_ban_thuat_toan
goi_y_khoa_hoc_pkey: PRIMARY KEY (id)
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### hoc_vien_quan_tam

Quan hệ N:N học viên–lĩnh vực quan tâm.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| hoc_vien_id | uuid | NO | — |
| linh_vuc_id | bigint | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
hoc_vien_quan_tam_hoc_vien_id_fkey: FOREIGN KEY (hoc_vien_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
hoc_vien_quan_tam_hoc_vien_id_not_null: NOT NULL hoc_vien_id
hoc_vien_quan_tam_linh_vuc_id_fkey: FOREIGN KEY (linh_vuc_id) REFERENCES linh_vuc(id) ON DELETE RESTRICT
hoc_vien_quan_tam_linh_vuc_id_not_null: NOT NULL linh_vuc_id
hoc_vien_quan_tam_pkey: PRIMARY KEY (hoc_vien_id, linh_vuc_id)
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### khoa_hoc

Khóa học do giảng viên sở hữu; thông tin xuất bản và embedding hiện hành.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| giang_vien_id | uuid | NO | — |
| linh_vuc_id | bigint | NO | — |
| tieu_de | text | NO | — |
| mo_ta | text | YES | — |
| cap_do | text | NO | 'CO_BAN'::text |
| anh_bia | text | YES | — |
| trang_thai | text | NO | 'NHAP'::text |
| ngay_tao | timestamp with time zone | NO | now() |
| embedding | extensions.vector(384) | YES | — |
| embedding_model | text | YES | — |
| embedding_updated_at | timestamp with time zone | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
ck_khoa_embedding: CHECK ((((embedding IS NULL) AND (embedding_model IS NULL) AND (embedding_updated_at IS NULL)) OR ((embedding IS NOT NULL) AND (embedding_model = 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'::text) AND (embedding_model IS NOT NULL) AND (embedding_updated_at IS NOT NULL) AND (extensions.vector_norm(embedding) > (0)::double precision))))
khoa_hoc_cap_do_check: CHECK ((cap_do = ANY (ARRAY['CO_BAN'::text, 'TRUNG_CAP'::text, 'NANG_CAO'::text])))
khoa_hoc_cap_do_not_null: NOT NULL cap_do
khoa_hoc_giang_vien_id_fkey: FOREIGN KEY (giang_vien_id) REFERENCES nguoi_dung(id)
khoa_hoc_giang_vien_id_not_null: NOT NULL giang_vien_id
khoa_hoc_id_not_null: NOT NULL id
khoa_hoc_linh_vuc_id_fkey: FOREIGN KEY (linh_vuc_id) REFERENCES linh_vuc(id)
khoa_hoc_linh_vuc_id_not_null: NOT NULL linh_vuc_id
khoa_hoc_ngay_tao_not_null: NOT NULL ngay_tao
khoa_hoc_pkey: PRIMARY KEY (id)
khoa_hoc_tieu_de_not_null: NOT NULL tieu_de
khoa_hoc_trang_thai_check: CHECK ((trang_thai = ANY (ARRAY['NHAP'::text, 'DA_XUAT_BAN'::text, 'AN'::text])))
khoa_hoc_trang_thai_not_null: NOT NULL trang_thai
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### khoa_hoc_the

Quan hệ N:N giữa khóa học và thẻ.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| khoa_hoc_id | bigint | NO | — |
| the_id | bigint | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
khoa_hoc_the_khoa_hoc_id_fkey: FOREIGN KEY (khoa_hoc_id) REFERENCES khoa_hoc(id) ON DELETE RESTRICT
khoa_hoc_the_khoa_hoc_id_not_null: NOT NULL khoa_hoc_id
khoa_hoc_the_pkey: PRIMARY KEY (khoa_hoc_id, the_id)
khoa_hoc_the_the_id_fkey: FOREIGN KEY (the_id) REFERENCES the(id) ON DELETE RESTRICT
khoa_hoc_the_the_id_not_null: NOT NULL the_id
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### lich_su_tim_kiem

Sự kiện tìm kiếm của người dùng.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| nguoi_dung_id | uuid | NO | — |
| tu_khoa | text | NO | — |
| thoi_gian | timestamp with time zone | NO | now() |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
lich_su_tim_kiem_id_not_null: NOT NULL id
lich_su_tim_kiem_nguoi_dung_id_fkey: FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
lich_su_tim_kiem_nguoi_dung_id_not_null: NOT NULL nguoi_dung_id
lich_su_tim_kiem_pkey: PRIMARY KEY (id)
lich_su_tim_kiem_thoi_gian_not_null: NOT NULL thoi_gian
lich_su_tim_kiem_tu_khoa_not_null: NOT NULL tu_khoa
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### linh_vuc

Danh mục lĩnh vực học tập.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| ten | text | NO | — |
| mo_ta | text | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
linh_vuc_id_not_null: NOT NULL id
linh_vuc_pkey: PRIMARY KEY (id)
linh_vuc_ten_key: UNIQUE (ten)
linh_vuc_ten_not_null: NOT NULL ten
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### lo_trinh_hoc_tap

Lộ trình của một học viên trong một khóa, có lượt đánh giá nguồn tùy chọn.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| hoc_vien_id | uuid | NO | — |
| khoa_hoc_id | bigint | NO | — |
| luot_lam_bai_id | bigint | YES | — |
| loai | text | NO | 'CHINH'::text |
| tieu_de | text | NO | — |
| tom_tat | text | YES | — |
| trang_thai | text | NO | 'DANG_THUC_HIEN'::text |
| ngay_tao | timestamp with time zone | NO | now() |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
lo_trinh_hoc_tap_hoc_vien_id_fkey: FOREIGN KEY (hoc_vien_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
lo_trinh_hoc_tap_hoc_vien_id_not_null: NOT NULL hoc_vien_id
lo_trinh_hoc_tap_id_not_null: NOT NULL id
lo_trinh_hoc_tap_khoa_hoc_id_fkey: FOREIGN KEY (khoa_hoc_id) REFERENCES khoa_hoc(id) ON DELETE RESTRICT
lo_trinh_hoc_tap_khoa_hoc_id_not_null: NOT NULL khoa_hoc_id
lo_trinh_hoc_tap_loai_check: CHECK ((loai = ANY (ARRAY['CHINH'::text, 'ON_TAP'::text])))
lo_trinh_hoc_tap_loai_not_null: NOT NULL loai
lo_trinh_hoc_tap_luot_lam_bai_id_fkey: FOREIGN KEY (luot_lam_bai_id) REFERENCES luot_lam_bai(id) ON DELETE RESTRICT
lo_trinh_hoc_tap_ngay_tao_not_null: NOT NULL ngay_tao
lo_trinh_hoc_tap_pkey: PRIMARY KEY (id)
lo_trinh_hoc_tap_tieu_de_not_null: NOT NULL tieu_de
lo_trinh_hoc_tap_trang_thai_check: CHECK ((trang_thai = ANY (ARRAY['DANG_THUC_HIEN'::text, 'HOAN_THANH'::text, 'BO_QUA'::text])))
lo_trinh_hoc_tap_trang_thai_not_null: NOT NULL trang_thai
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### lua_chon

Phương án trả lời theo thứ tự, thuộc một câu hỏi.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| cau_hoi_id | bigint | NO | — |
| noi_dung | text | NO | — |
| thu_tu | integer | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
lua_chon_cau_hoi_id_fkey: FOREIGN KEY (cau_hoi_id) REFERENCES cau_hoi(id) ON DELETE RESTRICT
lua_chon_cau_hoi_id_not_null: NOT NULL cau_hoi_id
lua_chon_cau_hoi_id_thu_tu_key: UNIQUE (cau_hoi_id, thu_tu)
lua_chon_check: CHECK (((thu_tu > 0) AND (length(btrim(noi_dung)) > 0)))
lua_chon_id_cau_hoi_id_key: UNIQUE (id, cau_hoi_id)
lua_chon_id_not_null: NOT NULL id
lua_chon_noi_dung_not_null: NOT NULL noi_dung
lua_chon_pkey: PRIMARY KEY (id)
lua_chon_thu_tu_not_null: NOT NULL thu_tu
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### luot_lam_bai

Sự kiện làm bài, hạn nộp, tổng câu/điểm tối đa cố định và kết quả bất biến sau nộp.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| hoc_vien_id | uuid | NO | — |
| bai_kiem_tra_id | bigint | NO | — |
| thoi_gian_bat_dau | timestamp with time zone | NO | now() |
| thoi_gian_nop | timestamp with time zone | YES | — |
| so_cau_dung | integer | NO | 0 |
| tong_diem | numeric(10,2) | NO | 0 |
| ty_le_dung | numeric(5,2) | NO | 0 |
| trang_thai | text | NO | 'DANG_LAM'::text |
| tong_so_cau | integer | NO | 0 |
| diem_toi_da | numeric(10,2) | NO | 0 |
| han_nop | timestamp with time zone | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
ck_ket_qua_luot: CHECK (((so_cau_dung >= 0) AND (so_cau_dung <= tong_so_cau) AND ((tong_diem >= (0)::numeric) AND (tong_diem <= diem_toi_da)) AND ((ty_le_dung >= (0)::numeric) AND (ty_le_dung <= (100)::numeric)) AND (han_nop > thoi_gian_bat_dau) AND ((thoi_gian_nop IS NULL) OR (thoi_gian_nop >= thoi_gian_bat_dau)) AND ((trang_thai = 'DANG_LAM'::text) = (thoi_gian_nop IS NULL))))
luot_lam_bai_bai_kiem_tra_id_fkey: FOREIGN KEY (bai_kiem_tra_id) REFERENCES bai_kiem_tra(id)
luot_lam_bai_bai_kiem_tra_id_not_null: NOT NULL bai_kiem_tra_id
luot_lam_bai_diem_toi_da_check: CHECK ((diem_toi_da >= (0)::numeric))
luot_lam_bai_diem_toi_da_not_null: NOT NULL diem_toi_da
luot_lam_bai_han_nop_not_null: NOT NULL han_nop
luot_lam_bai_hoc_vien_id_fkey: FOREIGN KEY (hoc_vien_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
luot_lam_bai_hoc_vien_id_not_null: NOT NULL hoc_vien_id
luot_lam_bai_id_not_null: NOT NULL id
luot_lam_bai_pkey: PRIMARY KEY (id)
luot_lam_bai_so_cau_dung_not_null: NOT NULL so_cau_dung
luot_lam_bai_thoi_gian_bat_dau_not_null: NOT NULL thoi_gian_bat_dau
luot_lam_bai_tong_diem_not_null: NOT NULL tong_diem
luot_lam_bai_tong_so_cau_check: CHECK ((tong_so_cau >= 0))
luot_lam_bai_tong_so_cau_not_null: NOT NULL tong_so_cau
luot_lam_bai_trang_thai_check: CHECK ((trang_thai = ANY (ARRAY['DANG_LAM'::text, 'DA_NOP'::text, 'HET_GIO'::text])))
luot_lam_bai_trang_thai_not_null: NOT NULL trang_thai
luot_lam_bai_ty_le_dung_not_null: NOT NULL ty_le_dung
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### luot_xem_khoa_hoc

Sự kiện xem khóa học.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| nguoi_dung_id | uuid | NO | — |
| khoa_hoc_id | bigint | NO | — |
| thoi_gian | timestamp with time zone | NO | now() |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
luot_xem_khoa_hoc_id_not_null: NOT NULL id
luot_xem_khoa_hoc_khoa_hoc_id_fkey: FOREIGN KEY (khoa_hoc_id) REFERENCES khoa_hoc(id) ON DELETE RESTRICT
luot_xem_khoa_hoc_khoa_hoc_id_not_null: NOT NULL khoa_hoc_id
luot_xem_khoa_hoc_nguoi_dung_id_fkey: FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
luot_xem_khoa_hoc_nguoi_dung_id_not_null: NOT NULL nguoi_dung_id
luot_xem_khoa_hoc_pkey: PRIMARY KEY (id)
luot_xem_khoa_hoc_thoi_gian_not_null: NOT NULL thoi_gian
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### nang_luc_hoc_vien

Trạng thái năng lực tích lũy hiện tại cho cặp học viên–chủ đề.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| hoc_vien_id | uuid | NO | — |
| chu_de_id | bigint | NO | — |
| xac_suat_thanh_thao | double precision | NO | — |
| tong_so_cau_da_lam | integer | NO | 0 |
| tong_so_cau_dung | integer | NO | 0 |
| lan_cap_nhat_cuoi | timestamp with time zone | NO | now() |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
nang_luc_hoc_vien_check: CHECK (((tong_so_cau_dung >= 0) AND (tong_so_cau_dung <= tong_so_cau_da_lam)))
nang_luc_hoc_vien_chu_de_id_fkey: FOREIGN KEY (chu_de_id) REFERENCES chu_de(id) ON DELETE RESTRICT
nang_luc_hoc_vien_chu_de_id_not_null: NOT NULL chu_de_id
nang_luc_hoc_vien_hoc_vien_id_fkey: FOREIGN KEY (hoc_vien_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
nang_luc_hoc_vien_hoc_vien_id_not_null: NOT NULL hoc_vien_id
nang_luc_hoc_vien_lan_cap_nhat_cuoi_not_null: NOT NULL lan_cap_nhat_cuoi
nang_luc_hoc_vien_pkey: PRIMARY KEY (hoc_vien_id, chu_de_id)
nang_luc_hoc_vien_tong_so_cau_da_lam_check: CHECK ((tong_so_cau_da_lam >= 0))
nang_luc_hoc_vien_tong_so_cau_da_lam_not_null: NOT NULL tong_so_cau_da_lam
nang_luc_hoc_vien_tong_so_cau_dung_not_null: NOT NULL tong_so_cau_dung
nang_luc_hoc_vien_xac_suat_thanh_thao_check: CHECK (((xac_suat_thanh_thao >= (0)::double precision) AND (xac_suat_thanh_thao <= (1)::double precision)))
nang_luc_hoc_vien_xac_suat_thanh_thao_not_null: NOT NULL xac_suat_thanh_thao
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### nguoi_dung

Hồ sơ 1:1 với auth.users; vai trò, trạng thái khóa và thuộc tính cá nhân.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | uuid | NO | — |
| vai_tro_id | smallint | NO | — |
| email | text | NO | — |
| ho_ten | text | NO | — |
| anh_dai_dien | text | YES | — |
| trang_thai | text | NO | 'HOAT_DONG'::text |
| ngay_tao | timestamp with time zone | NO | now() |
| hoc_vi | text | YES | — |
| chuyen_mon | text | YES | — |
| gioi_thieu | text | YES | — |
| trinh_do | text | YES | — |
| muc_tieu_hoc_tap | text | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
nguoi_dung_email_not_null: NOT NULL email
nguoi_dung_ho_ten_not_null: NOT NULL ho_ten
nguoi_dung_id_fkey: FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE RESTRICT
nguoi_dung_id_not_null: NOT NULL id
nguoi_dung_ngay_tao_not_null: NOT NULL ngay_tao
nguoi_dung_pkey: PRIMARY KEY (id)
nguoi_dung_trang_thai_check: CHECK ((trang_thai = ANY (ARRAY['HOAT_DONG'::text, 'BI_KHOA'::text])))
nguoi_dung_trang_thai_not_null: NOT NULL trang_thai
nguoi_dung_trinh_do_check: CHECK ((trinh_do = ANY (ARRAY['CO_BAN'::text, 'TRUNG_CAP'::text, 'NANG_CAO'::text])))
nguoi_dung_vai_tro_id_fkey: FOREIGN KEY (vai_tro_id) REFERENCES vai_tro(id)
nguoi_dung_vai_tro_id_not_null: NOT NULL vai_tro_id
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### nhat_ky_ai

BẢNG KỸ THUẬT: metadata lần gọi AI; chỉ admin/backend đọc, không ghi bí mật/PII vào payload.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| nguoi_dung_id | uuid | YES | — |
| muc_dich | text | NO | — |
| mo_hinh | text | YES | — |
| dau_vao | text | YES | — |
| ket_qua | text | YES | — |
| so_token | integer | YES | — |
| thanh_cong | boolean | NO | true |
| thoi_gian | timestamp with time zone | NO | now() |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
nhat_ky_ai_id_not_null: NOT NULL id
nhat_ky_ai_muc_dich_check: CHECK ((muc_dich = ANY (ARRAY['SINH_CAU_HOI'::text, 'NHAN_XET_NANG_LUC'::text, 'LO_TRINH'::text, 'GOI_Y_KHOA_HOC'::text])))
nhat_ky_ai_muc_dich_not_null: NOT NULL muc_dich
nhat_ky_ai_nguoi_dung_id_fkey: FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id) ON DELETE RESTRICT
nhat_ky_ai_pkey: PRIMARY KEY (id)
nhat_ky_ai_so_token_check: CHECK (((so_token IS NULL) OR (so_token >= 0)))
nhat_ky_ai_thanh_cong_not_null: NOT NULL thanh_cong
nhat_ky_ai_thoi_gian_not_null: NOT NULL thoi_gian
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### tai_lieu

Metadata PDF, phạm vi truy cập, đường dẫn Storage và trạng thái trích xuất.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| khoa_hoc_id | bigint | NO | — |
| chuong_id | bigint | YES | — |
| nguoi_tai_len_id | uuid | NO | — |
| ten_file | text | NO | — |
| duong_dan | text | NO | — |
| loai_file | text | NO | 'PDF'::text |
| noi_dung_trich_xuat | text | YES | — |
| trang_thai_xu_ly | text | NO | 'CHUA_XU_LY'::text |
| ngay_tai_len | timestamp with time zone | NO | now() |
| pham_vi | text | NO | 'NOI_BO'::text |
| kich_thuoc_byte | bigint | YES | — |
| mime_type | text | NO | 'application/pdf'::text |
| so_trang | integer | YES | — |
| ma_bam_sha256 | text | YES | — |
| loi_xu_ly | text | YES | — |
| ngay_xu_ly | timestamp with time zone | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
ck_tai_lieu_pdf: CHECK (((loai_file = 'PDF'::text) AND (duong_dan ~ '^[1-9][0-9]*/[A-Za-z0-9_-]+[.]pdf$'::text) AND (split_part(duong_dan, '/'::text, 1) = (khoa_hoc_id)::text)))
ck_tai_lieu_xu_ly: CHECK (((trang_thai_xu_ly <> 'HOAN_TAT'::text) OR ((length(btrim(noi_dung_trich_xuat)) > 0) AND (noi_dung_trich_xuat IS NOT NULL) AND (so_trang IS NOT NULL) AND (ngay_xu_ly IS NOT NULL))))
tai_lieu_chuong_id_fkey: FOREIGN KEY (chuong_id) REFERENCES chuong(id) ON DELETE RESTRICT
tai_lieu_duong_dan_not_null: NOT NULL duong_dan
tai_lieu_id_not_null: NOT NULL id
tai_lieu_khoa_hoc_id_fkey: FOREIGN KEY (khoa_hoc_id) REFERENCES khoa_hoc(id) ON DELETE RESTRICT
tai_lieu_khoa_hoc_id_not_null: NOT NULL khoa_hoc_id
tai_lieu_kich_thuoc_byte_check: CHECK (((kich_thuoc_byte >= 1) AND (kich_thuoc_byte <= 20971520)))
tai_lieu_loai_file_not_null: NOT NULL loai_file
tai_lieu_ma_bam_sha256_check: CHECK ((ma_bam_sha256 ~ '^[a-f0-9]{64}$'::text))
tai_lieu_mime_type_check: CHECK ((mime_type = 'application/pdf'::text))
tai_lieu_mime_type_not_null: NOT NULL mime_type
tai_lieu_ngay_tai_len_not_null: NOT NULL ngay_tai_len
tai_lieu_nguoi_tai_len_id_fkey: FOREIGN KEY (nguoi_tai_len_id) REFERENCES nguoi_dung(id)
tai_lieu_nguoi_tai_len_id_not_null: NOT NULL nguoi_tai_len_id
tai_lieu_pham_vi_check: CHECK ((pham_vi = ANY (ARRAY['NOI_BO'::text, 'HOC_VIEN'::text])))
tai_lieu_pham_vi_not_null: NOT NULL pham_vi
tai_lieu_pkey: PRIMARY KEY (id)
tai_lieu_so_trang_check: CHECK ((so_trang > 0))
tai_lieu_ten_file_not_null: NOT NULL ten_file
tai_lieu_trang_thai_xu_ly_check: CHECK ((trang_thai_xu_ly = ANY (ARRAY['CHUA_XU_LY'::text, 'DANG_XU_LY'::text, 'HOAN_TAT'::text, 'LOI'::text])))
tai_lieu_trang_thai_xu_ly_not_null: NOT NULL trang_thai_xu_ly
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
uq_tai_lieu_duong_dan: UNIQUE (duong_dan)
```

### the

Nhãn phân loại nội dung.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| ten | text | NO | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
the_id_not_null: NOT NULL id
the_pkey: PRIMARY KEY (id)
the_ten_key: UNIQUE (ten)
the_ten_not_null: NOT NULL ten
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### tien_do_bai_hoc

Trạng thái học một bài trong một đăng ký; backend xác nhận hoàn thành.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| dang_ky_khoa_hoc_id | bigint | NO | — |
| bai_hoc_id | bigint | NO | — |
| trang_thai | text | NO | 'CHUA_HOC'::text |
| ngay_hoan_thanh | timestamp with time zone | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
tien_do_bai_hoc_bai_hoc_id_fkey: FOREIGN KEY (bai_hoc_id) REFERENCES bai_hoc(id) ON DELETE RESTRICT
tien_do_bai_hoc_bai_hoc_id_not_null: NOT NULL bai_hoc_id
tien_do_bai_hoc_check: CHECK (((trang_thai = 'HOAN_THANH'::text) = (ngay_hoan_thanh IS NOT NULL)))
tien_do_bai_hoc_dang_ky_khoa_hoc_id_bai_hoc_id_key: UNIQUE (dang_ky_khoa_hoc_id, bai_hoc_id)
tien_do_bai_hoc_dang_ky_khoa_hoc_id_fkey: FOREIGN KEY (dang_ky_khoa_hoc_id) REFERENCES dang_ky_khoa_hoc(id) ON DELETE RESTRICT
tien_do_bai_hoc_dang_ky_khoa_hoc_id_not_null: NOT NULL dang_ky_khoa_hoc_id
tien_do_bai_hoc_id_not_null: NOT NULL id
tien_do_bai_hoc_pkey: PRIMARY KEY (id)
tien_do_bai_hoc_trang_thai_check: CHECK ((trang_thai = ANY (ARRAY['CHUA_HOC'::text, 'DANG_HOC'::text, 'HOAN_THANH'::text])))
tien_do_bai_hoc_trang_thai_not_null: NOT NULL trang_thai
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
```

### tra_loi

Câu trả lời theo lượt; lựa chọn nullable biểu diễn bỏ trống; dung chỉ cho backend.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | bigint | NO | GENERATED ALWAYS AS IDENTITY |
| luot_lam_bai_id | bigint | NO | — |
| cau_hoi_id | bigint | NO | — |
| lua_chon_id | bigint | YES | — |
| dung | boolean | NO | false |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
tra_loi_cau_hoi_id_fkey: FOREIGN KEY (cau_hoi_id) REFERENCES cau_hoi(id)
tra_loi_cau_hoi_id_not_null: NOT NULL cau_hoi_id
tra_loi_dung_not_null: NOT NULL dung
tra_loi_id_not_null: NOT NULL id
tra_loi_lua_chon_id_cau_hoi_id_fkey: FOREIGN KEY (lua_chon_id, cau_hoi_id) REFERENCES lua_chon(id, cau_hoi_id)
tra_loi_luot_lam_bai_id_cau_hoi_id_key: UNIQUE (luot_lam_bai_id, cau_hoi_id)
tra_loi_luot_lam_bai_id_fkey: FOREIGN KEY (luot_lam_bai_id) REFERENCES luot_lam_bai(id) ON DELETE RESTRICT
tra_loi_luot_lam_bai_id_not_null: NOT NULL luot_lam_bai_id
tra_loi_pkey: PRIMARY KEY (id)
```

### vai_tro

Danh mục ba vai trò cố định; không lấy quyền từ metadata do người dùng cung cấp.

| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |
|---|---|---|---|
| id | smallint | NO | — |
| ma_vai_tro | text | NO | — |
| ten_vai_tro | text | NO | — |
| mo_ta | text | YES | — |

Khóa và ràng buộc (đọc trực tiếp từ PostgreSQL):

```sql
toan_ven: TRIGGER DEFERRABLE INITIALLY DEFERRED
vai_tro_check: CHECK ((((id = 1) AND (ma_vai_tro = 'ADMIN'::text)) OR ((id = 2) AND (ma_vai_tro = 'GIANG_VIEN'::text)) OR ((id = 3) AND (ma_vai_tro = 'HOC_VIEN'::text))))
vai_tro_id_not_null: NOT NULL id
vai_tro_ma_vai_tro_key: UNIQUE (ma_vai_tro)
vai_tro_ma_vai_tro_not_null: NOT NULL ma_vai_tro
vai_tro_pkey: PRIMARY KEY (id)
vai_tro_ten_vai_tro_not_null: NOT NULL ten_vai_tro
```

## Chính sách theo bảng

Tất cả bảng public có policy restrictive `tai_khoan_hoat_dong`; các policy permissive dưới đây chỉ có hiệu lực cùng kiểm tra tài khoản hoạt động. GRANT cấp cột có thể hẹp hơn SELECT policy; tham khảo `supabase/sql/30_access.sql`.

| Bảng | Policy | Vai trò | Lệnh | USING | WITH CHECK |
|---|---|---|---|---|---|
| bai_hoc | doc_noi_dung | authenticated | SELECT | private.duoc_hoc(private.khoa_chuong(chuong_id)) | — |
| bai_hoc | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(private.khoa_chuong(chuong_id)) | private.quan_ly_khoa_hoc(private.khoa_chuong(chuong_id)) |
| bai_hoc | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| bai_kiem_tra | doc_noi_dung | authenticated | SELECT | private.xem_de(id) | — |
| bai_kiem_tra | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(khoa_hoc_id) | private.quan_ly_khoa_hoc(khoa_hoc_id) |
| bai_kiem_tra | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| bai_kiem_tra_cau_hoi | doc_noi_dung | authenticated | SELECT | private.xem_de(bai_kiem_tra_id) | — |
| bai_kiem_tra_cau_hoi | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(private.khoa_de(bai_kiem_tra_id)) | private.quan_ly_khoa_hoc(private.khoa_de(bai_kiem_tra_id)) |
| bai_kiem_tra_cau_hoi | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| buoc_lo_trinh | doc_buoc | authenticated | SELECT | private.xem_lo_trinh(lo_trinh_id) | — |
| buoc_lo_trinh | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| cau_hoi | doc_noi_dung | authenticated | SELECT | private.xem_cau_hoi(id) | — |
| cau_hoi | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(private.khoa_chu_de(chu_de_id)) | private.quan_ly_khoa_hoc(private.khoa_chu_de(chu_de_id)) |
| cau_hoi | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| cau_hoi_doan_tai_lieu | doc_nguon | authenticated | SELECT | private.quan_ly_khoa_hoc(private.khoa_cau_hoi(cau_hoi_id)) | — |
| cau_hoi_doan_tai_lieu | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| chu_de | doc_noi_dung | authenticated | SELECT | private.duoc_hoc(private.khoa_chuong(chuong_id)) | — |
| chu_de | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(private.khoa_chuong(chuong_id)) | private.quan_ly_khoa_hoc(private.khoa_chuong(chuong_id)) |
| chu_de | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| chu_de_tien_quyet | doc_noi_dung | authenticated | SELECT | private.duoc_hoc(private.khoa_chu_de(chu_de_id)) | — |
| chu_de_tien_quyet | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(private.khoa_chu_de(chu_de_id)) | private.quan_ly_khoa_hoc(private.khoa_chu_de(chu_de_id)) |
| chu_de_tien_quyet | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| chuong | doc_noi_dung | authenticated | SELECT | private.duoc_hoc(khoa_hoc_id) | — |
| chuong | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(khoa_hoc_id) | private.quan_ly_khoa_hoc(khoa_hoc_id) |
| chuong | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| dang_ky_khoa_hoc | doc_dang_ky | authenticated | SELECT | private.xem_ca_nhan(hoc_vien_id, khoa_hoc_id) | — |
| dang_ky_khoa_hoc | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| danh_gia_nang_luc | doc_danh_gia | authenticated | SELECT | private.xem_ca_nhan(hoc_vien_id, private.khoa_chu_de(chu_de_id)) | — |
| danh_gia_nang_luc | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| dap_an | doc_noi_dung | authenticated | SELECT | false | — |
| dap_an | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(private.khoa_cau_hoi(cau_hoi_id)) | private.quan_ly_khoa_hoc(private.khoa_cau_hoi(cau_hoi_id)) |
| dap_an | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| doan_tai_lieu | doc_doan | authenticated | SELECT | private.quan_ly_khoa_hoc(private.khoa_tai_lieu(tai_lieu_id)) | — |
| doan_tai_lieu | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| goi_y_khoa_hoc | doc_goi_y | authenticated | SELECT | (private.la_admin() OR ((hoc_vien_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM khoa_hoc k   WHERE ((k.id = goi_y_khoa_hoc.khoa_hoc_id) AND (k.trang_thai = 'DA_XUAT_BAN'::text)))))) | — |
| goi_y_khoa_hoc | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| hoc_vien_quan_tam | doc_quan_tam | authenticated | SELECT | ((hoc_vien_id = ( SELECT auth.uid() AS uid)) OR private.la_admin()) | — |
| hoc_vien_quan_tam | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| khoa_hoc | chu_khoa_doc | authenticated | SELECT | ((giang_vien_id = ( SELECT auth.uid() AS uid)) OR private.la_admin()) | — |
| khoa_hoc | doc_khoa | anon,authenticated | SELECT | (trang_thai = 'DA_XUAT_BAN'::text) | — |
| khoa_hoc | sua_khoa | authenticated | UPDATE | private.quan_ly_khoa_hoc(id) | private.quan_ly_khoa_hoc(id) |
| khoa_hoc | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| khoa_hoc | tao_khoa | authenticated | INSERT | — | (private.la_admin() OR ((private.vai_tro_hien_tai() = 'GIANG_VIEN'::text) AND (giang_vien_id = ( SELECT auth.uid() AS uid)))) |
| khoa_hoc | xoa_khoa | authenticated | DELETE | private.quan_ly_khoa_hoc(id) | — |
| khoa_hoc_the | doc_noi_dung | authenticated | SELECT | false | — |
| khoa_hoc_the | doc_the_khoa | anon,authenticated | SELECT | (EXISTS ( SELECT 1    FROM khoa_hoc k   WHERE (k.id = khoa_hoc_the.khoa_hoc_id))) | — |
| khoa_hoc_the | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(khoa_hoc_id) | private.quan_ly_khoa_hoc(khoa_hoc_id) |
| khoa_hoc_the | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| lich_su_tim_kiem | doc_tim_kiem | authenticated | SELECT | ((nguoi_dung_id = ( SELECT auth.uid() AS uid)) OR private.la_admin()) | — |
| lich_su_tim_kiem | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| linh_vuc | doc_linh_vuc | anon,authenticated | SELECT | true | — |
| linh_vuc | sua_linh_vuc | authenticated | ALL | private.la_admin() | private.la_admin() |
| linh_vuc | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| lo_trinh_hoc_tap | doc_lo_trinh | authenticated | SELECT | private.xem_ca_nhan(hoc_vien_id, khoa_hoc_id) | — |
| lo_trinh_hoc_tap | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| lua_chon | doc_noi_dung | authenticated | SELECT | private.xem_cau_hoi(cau_hoi_id) | — |
| lua_chon | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(private.khoa_cau_hoi(cau_hoi_id)) | private.quan_ly_khoa_hoc(private.khoa_cau_hoi(cau_hoi_id)) |
| lua_chon | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| luot_lam_bai | doc_luot | authenticated | SELECT | private.xem_ca_nhan(hoc_vien_id, private.khoa_de(bai_kiem_tra_id)) | — |
| luot_lam_bai | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| luot_xem_khoa_hoc | doc_luot_xem | authenticated | SELECT | ((nguoi_dung_id = ( SELECT auth.uid() AS uid)) OR private.la_admin()) | — |
| luot_xem_khoa_hoc | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| nang_luc_hoc_vien | doc_nang_luc | authenticated | SELECT | private.xem_ca_nhan(hoc_vien_id, private.khoa_chu_de(chu_de_id)) | — |
| nang_luc_hoc_vien | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| nguoi_dung | doc_ho_so | authenticated | SELECT | ((id = ( SELECT auth.uid() AS uid)) OR private.la_admin()) | — |
| nguoi_dung | sua_ho_so | authenticated | UPDATE | (id = ( SELECT auth.uid() AS uid)) | (id = ( SELECT auth.uid() AS uid)) |
| nguoi_dung | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| nhat_ky_ai | doc_log | authenticated | SELECT | private.la_admin() | — |
| nhat_ky_ai | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| objects | tai_lieu_doc | authenticated | SELECT | ((bucket_id = 'tai-lieu'::text) AND private.xem_file(name)) | — |
| objects | tai_lieu_them | authenticated | INSERT | — | ((bucket_id = 'tai-lieu'::text) AND private.quan_ly_file(name)) |
| tai_lieu | doc_noi_dung | authenticated | SELECT | ((pham_vi = 'HOC_VIEN'::text) AND private.duoc_hoc(khoa_hoc_id)) | — |
| tai_lieu | quan_ly | authenticated | ALL | private.quan_ly_khoa_hoc(khoa_hoc_id) | private.quan_ly_khoa_hoc(khoa_hoc_id) |
| tai_lieu | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| the | doc_the | anon,authenticated | SELECT | true | — |
| the | sua_the | authenticated | ALL | (private.vai_tro_hien_tai() = ANY (ARRAY['ADMIN'::text, 'GIANG_VIEN'::text])) | (private.vai_tro_hien_tai() = ANY (ARRAY['ADMIN'::text, 'GIANG_VIEN'::text])) |
| the | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| tien_do_bai_hoc | doc_tien_do | authenticated | SELECT | private.xem_dang_ky(dang_ky_khoa_hoc_id) | — |
| tien_do_bai_hoc | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| tra_loi | doc_tra_loi | authenticated | SELECT | private.xem_luot(luot_lam_bai_id) | — |
| tra_loi | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |
| vai_tro | doc_vai_tro | anon,authenticated | SELECT | true | — |
| vai_tro | tai_khoan_hoat_dong | authenticated | ALL | private.hoat_dong() | private.hoat_dong() |

## Hàm và quyền thực thi

Public RPC là SECURITY INVOKER; phần cần quyền nâng cao nằm trong private. Mỗi hàm có search_path rỗng, EXECUTE được thu hồi và cấp lại theo danh sách cho phép. Hàm trigger không được gọi trực tiếp bởi client.

| Schema | Hàm | Tham số | SECURITY DEFINER | ACL |
|---|---|---|---|---|
| private | bao_toan_lich_su |  | true | {postgres=X/postgres} |
| private | bat_dau | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | dang_ky | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | danh_sach_hoc_vien | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | dong_bo_auth |  | true | {postgres=X/postgres} |
| private | duoc_hoc | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | hoan_thanh_buoc | p bigint, l bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | hoat_dong |  | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | huy_dang_ky | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | khoa_cau_hoi | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | khoa_chu_de | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | khoa_chuong | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | khoa_de | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | khoa_ghi |  | false | {postgres=X/postgres} |
| private | khoa_tai_lieu | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | kiem_tra_loai_cau |  | true | {postgres=X/postgres} |
| private | kiem_tra_toan_ven |  | true | {postgres=X/postgres} |
| private | la_admin |  | true | {postgres=X/postgres,authenticated=X/postgres,anon=X/postgres} |
| private | nop_bai | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | phan_hoi_goi_y | p bigint, phan_hoi_moi text | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | quan_ly_file | p text | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | quan_ly_khoa_hoc | p bigint | true | {postgres=X/postgres,authenticated=X/postgres,anon=X/postgres} |
| private | tinh_tien_do |  | true | {postgres=X/postgres} |
| private | tra_loi | p bigint, c bigint, lua_chon bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | vai_tro_hien_tai |  | true | {postgres=X/postgres,authenticated=X/postgres,anon=X/postgres} |
| private | xac_nhan_bai_hoc | h uuid, b bigint | true | {postgres=X/postgres,service_role=X/postgres} |
| private | xem_ca_nhan | h uuid, k bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | xem_cau_hoi | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | xem_dang_ky | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | xem_de | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | xem_file | p text | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | xem_lo_trinh | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | xem_loi_giai | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | xem_luot | p bigint | true | {postgres=X/postgres,authenticated=X/postgres} |
| private | yeu_cau_hoc_vien |  | true | {postgres=X/postgres} |
| public | bat_dau_bai | p_bai_kiem_tra_id bigint | false | {postgres=X/postgres,authenticated=X/postgres} |
| public | dang_ky_khoa_hoc | p_khoa_hoc_id bigint | false | {postgres=X/postgres,authenticated=X/postgres} |
| public | danh_sach_hoc_vien | p_khoa_hoc_id bigint | false | {postgres=X/postgres,authenticated=X/postgres} |
| public | gui_tra_loi | p_luot_id bigint, p_cau_hoi_id bigint, p_lua_chon_id bigint | false | {postgres=X/postgres,authenticated=X/postgres} |
| public | hoan_thanh_buoc | p_buoc_id bigint, p_luot_id bigint | false | {postgres=X/postgres,authenticated=X/postgres} |
| public | huy_dang_ky | p_dang_ky_id bigint | false | {postgres=X/postgres,authenticated=X/postgres} |
| public | nop_bai | p_luot_id bigint | false | {postgres=X/postgres,authenticated=X/postgres} |
| public | phan_hoi_goi_y | p_goi_y_id bigint, p_phan_hoi text | false | {postgres=X/postgres,authenticated=X/postgres} |
| public | tim_doan_tai_lieu | p_khoa_hoc_id bigint, p_embedding extensions.vector, p_gioi_han integer | false | {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres} |
| public | tim_khoa_hoc | p_embedding extensions.vector, p_gioi_han integer | false | {postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres} |
| public | xac_nhan_bai_hoc | p_hoc_vien_id uuid, p_bai_hoc_id bigint | false | {postgres=X/postgres,service_role=X/postgres} |
| public | xem_loi_giai | p_luot_id bigint | false | {postgres=X/postgres,authenticated=X/postgres} |
