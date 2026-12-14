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

Migration khởi tạo đã áp dụng, không chạy lại trên database hiện tại. Lần thay đổi tiếp theo phải kiểm kê và tạo migration nâng cấp mới. Không DROP/reset hoặc sửa migration đã áp dụng. CLI vẫn có thể dùng credential khác MCP; ưu tiên kết nối MCP OAuth đã xác minh đúng project.

## Tái tạo và tài liệu nguồn

```powershell
npm.cmd ci
npm.cmd run build:db
npm.cmd run test:db
npm.cmd run docs:db
```

File `supabase/sql/*.sql` và builder là nguồn soạn schema; builder giữ các thực thể/cột gốc từ archive và bổ sung v2. Schema đầy đủ và migration khởi tạo được đồng bộ tự động. Test không cần Docker, không dùng kết nối hosted, không chứa key. Catalog và báo cáo được sinh lại từ PostgreSQL local. Archive v1 là bằng chứng thiết kế cũ, không phải migration để chạy lại.

`supabase/config.jsonc` do CLI v3 khởi tạo cho local, chỉ expose public/graphql_public, tắt tự cấp quyền bảng mới và tắt seed. `db.major_version=17` là mặc định cấu hình local, đã đối chiếu major version 17 với Supabase đích (17.12). Test PGlite hiện chạy PostgreSQL 19; đã kiểm tra luồng SQL chính trên hosted PostgreSQL 17.12/vector 0.8.2. Không coi kết quả local là chứng nhận tương thích runtime hoàn toàn với remote.

Nguồn tham khảo đã kiểm tra khi thiết kế: [Supabase changelog](https://supabase.com/changelog), [pgvector](https://supabase.com/docs/guides/database/extensions/pgvector), [RLS và quyền](https://supabase.com/docs/guides/database/postgres/row-level-security), [Storage access](https://supabase.com/docs/guides/storage/security/access-control), [model card](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2). CLI v3 mặc định local; tất cả lệnh đọc remote phải chỉ đích tường minh, không dùng cờ CLI v2 theo trí nhớ.
