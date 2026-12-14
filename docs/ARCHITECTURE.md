# Kiến trúc hệ thống — Phase 00

**Bổ sung Phase 06:** Curriculum Editor lazy load → 2 FastAPI route `/api/v1/instructor/courses/{course_id}/curriculum` và `/curriculum/commands` → 2 RPC invoker với JWT giảng viên. Command Pydantic union, snapshot/revision cây, reorder/tiên quyết nguyên tử dưới lock baseline; guard DB bảo vệ lịch sử bài học. Dùng 5 bảng hiện hữu, thời lượng phút; không thêm bảng/bucket/AI hoặc module học viên. Chi tiết tại [COURSE_CURRICULUM.md](COURSE_CURRICULUM.md).

**Bổ sung Phase 05:** Instructor UI → `/api/v1/instructor` → PostgREST list/lookups hoặc RPC transaction với JWT giảng viên. Chủ sở hữu lấy từ subject, không từ body. Khóa học/thẻ lưu nguyên tử; revision metadata chống ghi đè; guard xuất bản theo trạng thái cuối transaction. Không tạo bảng/bucket hoặc quản lý nội dung trong phase này. Xem [INSTRUCTOR_COURSES.md](INSTRUCTOR_COURSES.md).

**Bổ sung Phase 04:** Admin UI → FastAPI `/api/v1/admin` → RPC quản trị người dùng hoặc PostgREST danh mục bằng JWT người gọi. Tái sử dụng Auth, không dùng service gateway cho quản trị này; không nới RLS. Trigger bảo vệ Admin hoạt động cuối cùng dùng khóa ghi transaction baseline. Hợp đồng và giới hạn tại [ADMIN_MANAGEMENT.md](ADMIN_MANAGEMENT.md).

**Bổ sung Phase 03:** phần khảo sát bên dưới giữ theo mốc Phase 00. Hiện đã có frontend/backend và Auth; `/me` dùng RPC hẹp `ho_so_cua_toi()` với JWT người gọi thay cho phương án service lookup dự kiến. Luồng, hợp đồng, quyền và giới hạn hiện tại tại [AUTHENTICATION.md](AUTHENTICATION.md), tiến độ tại [IMPLEMENTATION_STATUS.md mục 12](IMPLEMENTATION_STATUS.md#12-phase-03--authentication-and-authorization).

Ngày khảo sát: **13/12/2026, Asia/Saigon**. Trạng thái: **thiết kế kiến trúc, chưa triển khai frontend/backend**.

Tài liệu tuân theo [AGENTS.md](../AGENTS.md), [thiết kế database](DATABASE_DESIGN.md), [ERD](DATABASE_ERD.md), [vận hành database](DATABASE_OPERATIONS.md) và migration `20261213125412_khoi_tao_hoc_tap_an_toan`. Hiện trạng và giới hạn xác minh tại [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). Phase này chỉ tạo hai tài liệu; không tạo thư mục ứng dụng, cài dependency hoặc thay đổi Supabase.

## 1. Quyết định kiến trúc

Xây dựng **frontend React + TypeScript + Vite** và **backend FastAPI dạng một ứng dụng chia module**, sử dụng Supabase PostgreSQL/Auth/Storage/pgvector hiện hữu. Tailwind CSS và shadcn/ui là lựa chọn giao diện theo định hướng AGENTS.md, cần chốt và pin dependency khi thực hiện phase ứng dụng. Chưa có các công nghệ frontend này trong package.json hiện tại.

Không xây thêm hệ thống tài khoản, ngân hàng câu hỏi, bộ chấm điểm hay bộ cập nhật BKT thứ hai. Database là nguồn tính duy nhất cho điểm, lịch sử đánh giá và năng lực BKT. Python phụ trách điều phối, xác thực/phân quyền ở biên API, xử lý PDF, embedding, xếp hạng gợi ý, xây dựng lộ trình và tích hợp LLM.

Không bổ sung microservice, Redis/Celery, hệ thống thanh toán, chứng chỉ, chatbot hoặc tự luận trong thiết kế baseline. Khi công việc PDF/LLM cần chạy nền, tách worker trong cùng codebase backend; chỉ chọn queue bền vững sau khi có yêu cầu triển khai và thiết kế retry cụ thể. Không xem background task trong bộ nhớ là cơ chế đảm bảo phục hồi sau restart.

```mermaid
flowchart LR
  U[Admin / Giảng viên / Học viên] --> FE[React + TypeScript + Vite]
  FE -->|Đăng nhập, refresh session| AUTH[Supabase Auth]
  AUTH -->|Access token của người dùng| FE
  FE -->|HTTPS /api/v1 + Bearer JWT| API[FastAPI]
  FE -->|Upload/download theo quyền JWT| ST[Private Storage tai-lieu]
  API --> VERIFY[Xác minh JWT + hồ sơ DB + ownership]
  VERIFY --> SVC[Services nghiệp vụ]
  SVC --> USER[Supabase gateway với JWT người dùng]
  USER -->|PostgREST / public RPC, RLS| DB[(PostgreSQL + pgvector)]
  SVC --> PRIV[Gateway backend đặc quyền, scope đã kiểm tra]
  PRIV --> DB
  PRIV --> ST
  SVC --> AI[Embedding / PDF / Recommendation / Graph / LLM adapter]
  AI -->|Chỉ nội dung cần thiết| LLM[Gemini]
  AI --> PRIV
```

Sơ đồ là thiết kế đề xuất, không thể hiện các service đã chạy. Frontend giao tiếp nghiệp vụ qua FastAPI; chỉ Auth và chuyển file Storage dùng SDK trực tiếp. Nếu sau này cho frontend đọc catalog trực tiếp qua PostgREST, phải ghi rõ ngoại lệ và dùng DTO/cột được cấp quyền, tránh tạo hai đường ghi nghiệp vụ cạnh tranh.

## 2. Hiện trạng và cấu trúc đích

Đã tồn tại: `supabase/`, `docs/`, `scripts/`, `tests/`, package npm phục vụ database. Chưa tồn tại: `frontend/`, `backend/`, cấu hình build ứng dụng, router HTTP hay thư viện tích hợp ứng dụng.

Cấu trúc **đề xuất**, chưa tạo ở Phase 00:

```text
frontend/
  src/
    app/                 # router, providers, layout theo vai trò
    features/
      auth/              # session và hồ sơ ứng dụng
      catalog/           # tìm kiếm, chi tiết khóa học, gợi ý
      learning/          # đăng ký, bài học, tiến độ
      assessments/       # làm bài, nộp bài, kết quả được phép xem
      adaptive/          # năng lực, lộ trình và các bước ôn tập
      teaching/          # nội dung, PDF, ngân hàng câu hỏi, kiểm duyệt, đề
      administration/    # tài khoản, danh mục, quản trị
    shared/              # API client, kiểu DTO, UI dùng chung
  tests/
backend/
  app/
    main.py
    api/v1/routers/      # auth/me, courses, lessons, assessments, documents...
    core/                # cấu hình, JWT, lỗi, CORS, log an toàn
    schemas/             # Pydantic request/response; không trả raw DB row
    services/            # nghiệp vụ và điều phối
    repositories/        # ánh xạ tên DB, chọn cột và gọi public RPC
    integrations/        # Supabase user/admin gateway, Storage, LLM adapter
    ai/                  # embedding, recommendation, RAG, graph/path planning
    workers/             # entrypoint xử lý PDF/AI khi cần chạy nền
  tests/
supabase/                # giữ migration, SQL nguồn, cấu hình và SQL kiểm thử
tests/                   # giữ các kiểm thử database hiện tại
scripts/                 # giữ builder và generator tài liệu hiện tại
docs/
```

Giữ npm/lockfile hiện tại cho công cụ database; khi tạo frontend cần thống nhất cách quản lý package và lệnh ở root, không ghi đè bộ công cụ hiện có. Backend cần môi trường ảo, manifest và lockfile riêng; các package Python cài trên máy không phải dependency đã quản lý của project. Tên DB vẫn tiếng Việt không dấu; code/DTO dùng tên tiếng Anh nhất quán và ánh xạ tường minh. Không cài phiên bản thư viện theo phỏng đoán từ môi trường toàn cục.

## 3. Ranh giới trách nhiệm

| Thành phần | Chịu trách nhiệm | Tái sử dụng / giới hạn |
|---|---|---|
| Frontend | Hiển thị tiếng Việt, trạng thái loading/empty/error/success, nhập liệu, điều hướng theo vai trò, đếm giờ tham khảo | Không gửi điểm/xác suất/% tiến độ; quyền trên UI không thay phân quyền server |
| Supabase Auth | Danh tính, đăng nhập, refresh session, token | Không tạo bảng mật khẩu hoặc login service thay thế |
| FastAPI | Xác minh token, role/trạng thái/ownership, validation, DTO, điều phối và xử lý tác vụ AI | Không chấm lại bài hoặc cộng BKT sau `nop_bai` |
| PostgreSQL | Ràng buộc, RLS/ACL, hạn nộp, transaction, chấm điểm, BKT, tiến độ, kiểm chứng hoàn thành | Public RPC là hợp đồng nghiệp vụ hiện có; không gọi private từ client |
| Storage | Lưu bytes PDF, kiểm soát truy cập theo metadata/RLS | Bucket private; không lưu PDF nhị phân trong bảng |
| Embedding/RAG/Graph | Biến đổi dữ liệu nguồn và đề xuất dựa trên quyền truy cập | Không thay thế đáp án chuẩn hay xác suất BKT đã tính trong DB |
| LLM adapter | Sinh câu hỏi nháp, diễn giải nhận xét/lộ trình | JSON phải validate; không tự duyệt/xuất bản, không quyết định đúng/sai |

## 4. Xác thực và hai loại gateway

1. Frontend đăng nhập Supabase Auth bằng publishable/anon key; nhận session và gửi access token trong `Authorization: Bearer ...` tới FastAPI. Không gửi password qua API nghiệp vụ riêng.
2. FastAPI kiểm tra token bằng cấu hình Auth thực tế: chữ ký, issuer, audience, expiry và thuật toán được phép. Nếu dự án dùng signing key bất đối xứng, dùng JWKS với cache/rotation phù hợp; không giả định loại key hiện tại đã được xác minh ở Phase 00. Với cấu hình khác, dùng cơ chế xác minh server được Supabase hỗ trợ, không chỉ decode JWT.
3. Vai trò/trạng thái lấy từ hồ sơ DB hiện hành; không tin `raw_user_meta_data`, role/user_id trong request hoặc quyền lưu cũ trên trình duyệt. Tài khoản BI_KHOA phải bị từ chối ở API và DB.
4. **User gateway** sử dụng JWT của người gọi để đọc/gọi RPC; RLS, `auth.uid()` và GRANT vẫn áp dụng. Tách client theo request, không dùng client có Authorization thay đổi chung giữa người dùng.
5. **Privileged gateway** chỉ có ở backend/worker, phục vụ ghi embedding, trích xuất, nháp AI, lộ trình và RPC `xac_nhan_bai_hoc`. Trước mọi thao tác phải kiểm tra chủ thể, vai trò, khóa học và ID liên quan. Không chuyển toàn bộ CRUD sang service_role vì tiện.

**Khoảng trống cần xử lý ở phase ứng dụng:** authenticated hiện không có SELECT `nguoi_dung.vai_tro_id`, `trang_thai`, `email`. Chưa có RPC `me`. Đề xuất `/api/v1/me` dùng lookup backend hẹp theo `sub` đã xác minh, trả DTO tối thiểu gồm ID, tên, mã vai trò và trạng thái; chỉ trả email bản thân nếu thật sự cần. Có thể dùng service gateway cho lookup đúng một hồ sơ và danh mục vai trò, không xuất toàn bảng. Đây là thiết kế endpoint tương lai, chưa tồn tại. Không mở rộng GRANT trong Phase 00.

`private` phải ngoài exposed schemas. Cấu hình local chỉ expose `public`, `graphql_public`; catalog session remote trả `pgrst.db_schemas = null`, nên chưa khẳng định cấu hình PostgREST hosted từ giá trị đó. Cần đối chiếu API settings ở phase tích hợp.

## 5. Hợp đồng RPC đã có

Tất cả 12 RPC ứng dụng public dưới đây là SECURITY INVOKER, search_path rỗng; phần đặc quyền nằm ở private. Quyền lấy từ `has_function_privilege` thực tế, không suy ra từ tên vai trò ứng dụng. Các kiểu `vector` trong bảng là `extensions.vector`.

| RPC và tham số thực tế | Quyền EXECUTE | Kết quả / vai trò nghiệp vụ |
|---|---|---|
| `dang_ky_khoa_hoc(p_khoa_hoc_id bigint)` | authenticated | bigint đăng ký; helper yêu cầu HOC_VIEN hoạt động |
| `huy_dang_ky(p_dang_ky_id bigint)` | authenticated | void; chỉ đăng ký của học viên gọi |
| `bat_dau_bai(p_bai_kiem_tra_id bigint)` | authenticated | bigint lượt; kiểm tra đăng ký/xuất bản/phạm vi cá nhân |
| `gui_tra_loi(p_luot_id bigint,p_cau_hoi_id bigint,p_lua_chon_id bigint)` | authenticated | void; NULL lựa chọn là bỏ trống; kiểm tra đề/lựa chọn/owner/deadline |
| `nop_bai(p_luot_id bigint)` | authenticated | JSON gồm id, trang_thai, tong_diem, ty_le_dung; chấm và cập nhật BKT một lần |
| `xem_loi_giai(p_luot_id bigint)` | authenticated | Danh sách câu/đáp án/lời giải; chỉ bài luyện đã nộp, đến mốc được công bố |
| `hoan_thanh_buoc(p_buoc_id bigint,p_luot_id bigint DEFAULT NULL)` | authenticated | void; kiểm chứng bài học/lượt đạt qua deferred trigger |
| `danh_sach_hoc_vien(p_khoa_hoc_id bigint)` | authenticated | ID, tên, trạng thái đăng ký, %; helper kiểm tra chủ khóa/Admin |
| `phan_hoi_goi_y(p_goi_y_id bigint,p_phan_hoi text)` | authenticated | void; chỉ chủ gợi ý, không sửa điểm phù hợp |
| `xac_nhan_bai_hoc(p_hoc_vien_id uuid,p_bai_hoc_id bigint)` | **service_role** | void; backend phải xác nhận bằng chứng học hợp lệ |
| `tim_khoa_hoc(p_embedding vector,p_gioi_han integer DEFAULT 10)` | anon, authenticated, service_role | ID, tiêu đề, cosine similarity; chỉ DA_XUAT_BAN |
| `tim_doan_tai_lieu(p_khoa_hoc_id bigint,p_embedding vector,p_gioi_han integer DEFAULT 5)` | authenticated, service_role | Đoạn, tài liệu, similarity; RLS giảng viên/Admin hoặc backend đã kiểm tra scope |

Không dùng service_role để gọi các RPC chỉ được grant authenticated. Được grant authenticated không có nghĩa Admin/GIANG_VIEN được gọi các RPC chỉ dành học viên: helper tiếp tục kiểm tra vai trò/ownership.

## 6. API và module dự kiến

Toàn bộ đường dẫn sau là **đề xuất**, chưa có router hoặc server HTTP trong repository.

| Module | Ví dụ API `/api/v1` | Cách thực hiện dự kiến |
|---|---|---|
| Session/profile | `GET /me` | JWT đã xác minh + lookup hẹp như mục 4 |
| Catalog | `GET /courses`, `GET /courses/{id}` | Chọn cột công khai, pagination, JWT/anon phù hợp |
| Enrollment | `POST /courses/{id}/enroll`, `POST /enrollments/{id}/cancel` | Gọi RPC đăng ký/hủy với JWT người dùng |
| Assessment | `POST /quizzes/{id}/attempts`, `PUT /attempts/{id}/answers/{question_id}`, `POST /attempts/{id}/submit` | Ánh xạ sang 3 RPC làm bài; không nhận score/correctness từ body |
| Results/mastery | `GET /attempts/{id}`, `GET /mastery`, `GET /attempts/{id}/explanations` | RLS + DTO theo cột được grant; lời giải qua RPC riêng |
| Lesson progress | `POST /lessons/{id}/completion` | User JWT tại API; backend xác minh đăng ký/bằng chứng, rồi gọi RPC service_role |
| Teaching | CRUD nội dung, duyệt câu, xuất bản đề, roster | User gateway và RLS; dùng `danh_sach_hoc_vien`; bất biến khi đã có lượt |
| Documents/RAG | Đặt metadata, finalize upload, yêu cầu xử lý/sinh nháp | Kiểm tra scope và backend pipeline; không xem nhiều REST call là một transaction |
| Recommendation | `GET /recommendations`, phản hồi | Service xếp hạng còn thiếu + vector RPC + `phan_hoi_goi_y` |
| Adaptive | Đọc/yêu cầu cập nhật lộ trình, hoàn thành bước | Dùng năng lực đã có, graph và nội dung hợp lệ; `hoan_thanh_buoc` cho việc hoàn thành |
| Administration | Hồ sơ, vai trò, khóa tài khoản, danh mục | API Admin hẹp, kiểm tra quyền trước privileged gateway |

API dùng JSON/Pydantic, DTO phân biệt học viên/giảng viên, validation và lỗi nhất quán. Ví dụ error envelope đề xuất: `code`, `message`, `details` đã lọc, `request_id`. Phân biệt 401, 403, 404, 409, 422, 429; không ánh xạ mọi lỗi SQL P0001 thành 500 hoặc lộ nguyên nội dung SQL. CORS theo allowlist từng môi trường; timeout và retry có giới hạn, không retry mutation tùy tiện. Thời gian DB dạng timestamptz/ISO 8601, hiển thị Asia/Saigon ở UI.

## 7. Các luồng chính

### 7.1 Làm bài → chấm điểm → BKT

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API as FastAPI
  participant DB as Public RPC / PostgreSQL
  FE->>API: POST bắt đầu bài + JWT
  API->>DB: bat_dau_bai (JWT người dùng)
  DB-->>API: ID lượt + đọc metadata được phép
  API-->>FE: Lượt, hạn nộp, câu hỏi/lựa chọn an toàn
  FE->>API: Câu hỏi + lựa chọn, không có điểm
  API->>DB: gui_tra_loi
  DB-->>API: Kiểm tra owner, đề, lựa chọn và deadline
  FE->>API: POST nộp bài
  API->>DB: nop_bai
  Note over DB: Một transaction: khóa lượt, chấm đáp án DB, đánh giá, BKT, kết thúc lượt
  DB-->>API: Kết quả đã lưu; retry không cộng lần nữa
  API-->>FE: DTO kết quả
  API->>DB: Đọc năng lực/lịch sử/lộ trình theo quyền
```

DB bổ sung câu bỏ trống, chấm `tra_loi.dung` dựa trên `dap_an`, cộng trọng số điểm, tính tỷ lệ đúng; với từng chủ đề cập nhật xác suất theo thứ tự câu trong đề, lưu cả tham số và xác suất trước/sau. Python không gọi LLM để xác định đáp án, không chạy lại BKT và không ghi lại `danh_gia_nang_luc`/`nang_luc_hoc_vien`.

DB đang dùng P(L0)=0.2, P(T)=0.1, P(G)=0.2, P(S)=0.1 mặc định trên chủ đề. Đúng/sai cập nhật posterior Bayes, sau đó learning transition; tỷ lệ đúng không phải xác suất thành thạo. Câu bỏ trống được tính sai. Lượt đã kết thúc trả kết quả cũ. Thứ tự sự kiện năng lực là thứ tự transaction nộp được chấp nhận. Backend chỉ dùng kết quả này để giải thích hoặc lên lộ trình.

Countdown chỉ phục vụ UI; DB quyết định deadline. `bat_dau_bai` trả lại lượt DANG_LAM hiện có kể cả đã hết giờ; ứng dụng phải nộp/kết thúc lượt đó trước khi bắt đầu lại. Đề DANH_GIA không trả lời giải qua RPC học viên; câu luyện và câu đánh giá không dùng chung.

### 7.2 Upload PDF → RAG → kiểm duyệt

Giảng viên gọi API đặt metadata trong khóa sở hữu, key an toàn `<khoa_hoc_id>/<uuid>.pdf`. Frontend upload với JWT tới bucket `tai-lieu`. Backend finalize kiểm tra object tồn tại, MIME thực, giới hạn 20 MiB, kích thước/checksum và scope; sau đó PyMuPDF trích xuất, chia đoạn theo giới hạn tokenizer, tạo embedding, ghi đoạn/trạng thái bằng privileged gateway.

Sinh câu hỏi dùng `tim_doan_tai_lieu`, lọc thêm chương/chủ đề khi cần vì RPC hiện chỉ nhận khóa học. Đọc PDF như dữ liệu không tin cậy, validate JSON của Gemini và nguồn/trang, lưu câu vào `cau_hoi` với `nguon_tao='AI'`, trạng thái CHO_DUYET, lưu lựa chọn/đáp án/cạnh nguồn. Giảng viên duyệt trước xuất bản. Không ghi đè file hoặc sửa câu đã dùng; tạo bản mới.

**Chưa có transaction RPC chuyên biệt cho bộ nháp nhiều bảng**, và không có transaction phân tán giữa Storage với metadata. Phase triển khai phải thiết kế bước finalize/compensation, trạng thái lỗi/retry và phương án ghi nháp nguyên tử (RPC hẹp được review hoặc transaction server có quyền tối thiểu). Không tự thêm RPC/migration trong Phase 00. `storage-audit.sql` là công cụ đối soát hiện có, không phải job tự chạy.

### 7.3 Recommendation

Embedding hiện bị ràng buộc `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, 384 chiều, cosine; tái sử dụng cùng model cho khóa/đoạn và query vector. Không chọn model khác mà giữ schema cũ. Backend tạo/cập nhật embedding khi nội dung thay đổi, gọi vector RPC và kết hợp lĩnh vực quan tâm, mục tiêu/trình độ, hành vi, đăng ký, năng lực theo cấu hình có phiên bản. Chỉ gợi ý khóa được phép hiển thị; xử lý cold-start khi chưa có hành vi/vector. Cosine có thể âm; điểm lưu 0–1 phải được chuẩn hóa có chủ đích, không gọi là xác suất.

DB mới có nơi lưu và tìm kiếm vector, lịch sử/feedback; chưa có Sentence Transformers runtime, pipeline embedding, ranking hay đánh giá Precision@K/Recall@K/NDCG@K. Chưa có dữ liệu để tuyên bố hiệu quả thuật toán.

### 7.4 Adaptive learning

Service đọc BKT đã lưu, đồ thị `chu_de_tien_quyet` trong cùng khóa, topological order và bài/câu phù hợp quyền. NetworkX hỗ trợ kế hoạch; DB vẫn chặn chu trình. Lộ trình gồm xem bài, đề luyện cá nhân LUYEN_TAP, kiểm tra lại; mọi câu luyện dùng đề/lượt/trả lời chung và tiếp tục cập nhật BKT qua `nop_bai`.

LLM chỉ diễn giải lý do, có fallback không LLM; validate tất cả ID và xử lý thiếu bài/câu. Luồng tạo lộ trình không phải là phần đã tự động chạy sau `nop_bai`.

**Chưa có idempotency bảo đảm ở DB cho tạo lộ trình theo cùng lượt nguồn**, cũng chưa có RPC điều phối tạo đề luyện và các bước nguyên tử. Không dùng GET-rồi-INSERT như bảo đảm chống race. Phase sau cần chốt khóa nghiệp vụ và cơ chế transaction/idempotency trước khi cho retry tự động; nếu cần thay DB phải có migration riêng được review/cho phép. Không tạo thêm bộ bảng bài kiểm tra AI.

## 8. Bảo mật và vận hành

- Chọn cột theo GRANT, đặc biệt `nguoi_dung`, `cau_hoi`, `tra_loi`; không dùng SELECT * rồi lọc sau ở frontend. Không gửi `dung`, đáp án hoặc nguồn PDF nội bộ cho học viên.
- Storage mặc định NOI_BO; chỉ HOC_VIEN + đăng ký hợp lệ mới được đọc tài liệu chia sẻ. Hai policy hiện tại chỉ SELECT/INSERT; backend xử lý cleanup/version bằng Storage API có kiểm tra. Signed URL thời hạn ngắn, không coi khóa tài khoản là thu hồi ngay URL đã phát.
- Secrets chỉ ở môi trường backend; frontend chỉ URL/publishable key. `.env.example` tương lai chỉ placeholder. Log không chứa JWT, key, prompt có PII; `nhat_ky_ai` là log kỹ thuật có redaction/retention.
- DB dùng một advisory lock ghi toàn cục `(73521,1)`, READ COMMITTED và validator deferred. Giữ cơ chế này khi tích hợp; đây là giới hạn throughput cần benchmark/concurrency test, không bỏ lock để tăng tốc.
- Có hai cảnh báo Advisors trên hàm hệ thống có sẵn `public.rls_auto_enable()`; chỉ ghi nhận, không đổi ACL hệ thống trong Phase 00. RLS/ACL được khảo sát bằng catalog không thay thế test HTTP/JWT thực.
- Không chạy lại SQL khởi tạo trên database đã có bảng. Migration tiếp theo là thay đổi nâng cấp riêng, không sửa lịch sử đã áp dụng. Không tự commit/push/deploy ứng dụng ở phase khảo sát.

## 9. Thứ tự tích hợp được đề xuất cho nhiệm vụ sau

Chỉ là bàn giao kỹ thuật, **chưa bắt đầu phase kế tiếp**: quản lý Git và môi trường tái lập → scaffold frontend/backend → Auth và `/me` → catalog/nội dung/đăng ký → luồng bài làm qua RPC → tài liệu/Storage → PDF/RAG và kiểm duyệt → recommendation → adaptive planning. Bắt đầu bằng hợp đồng API và test tích hợp, giữ điểm/BKT ở database.

Kiểm thử về sau cần giữ các test DB hiện tại, bổ sung API DTO/JWT/ownership, HTTP Auth/Storage, UI theo vai trò, concurrency đa kết nối và đo chất lượng AI trên tập dữ liệu có nhãn. Không coi DB đã có schema là sản phẩm E-Learning đã hoàn thành.
