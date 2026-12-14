import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
const schema=JSON.parse(readFileSync('docs/evidence/local-schema.json','utf8'));
const tests=JSON.parse(readFileSync('docs/evidence-local-tests.json','utf8'));
const old=readFileSync('docs/archive/supabase_hoc_tap_thong_minh.v1.sql','utf8');
const original=[...old.matchAll(/create table public\.(\w+)/gi)].map(m=>m[1]);
const names=[...new Set(schema.columns.map(c=>c.table_name))];
const purpose={
 vai_tro:'Danh mục ba vai trò cố định; không lấy quyền từ metadata do người dùng cung cấp.',
 nguoi_dung:'Hồ sơ 1:1 với auth.users; vai trò, trạng thái khóa và thuộc tính cá nhân.',
 linh_vuc:'Danh mục lĩnh vực học tập.',the:'Nhãn phân loại nội dung.',
 khoa_hoc:'Khóa học do giảng viên sở hữu; thông tin xuất bản và embedding hiện hành.',
 khoa_hoc_the:'Quan hệ N:N giữa khóa học và thẻ.',chuong:'Chương thuộc duy nhất một khóa học.',
 chu_de:'Đơn vị kiến thức thuộc chương; mang bộ tham số BKT và phiên bản cấu hình.',
 bai_hoc:'Bài học video/văn bản/tài liệu thuộc chương và chủ đề tùy chọn.',
 tai_lieu:'Metadata PDF, phạm vi truy cập, đường dẫn Storage và trạng thái trích xuất.',
 doan_tai_lieu:'Đoạn văn bản có tọa độ trang, thứ tự và embedding hiện hành cho RAG.',
 cau_hoi_doan_tai_lieu:'Bằng chứng N:N giữa câu hỏi và các đoạn tài liệu nguồn.',
 cau_hoi:'Ngân hàng câu hỏi một lựa chọn đúng; dùng chung cho AI và giảng viên.',
 lua_chon:'Phương án trả lời theo thứ tự, thuộc một câu hỏi.',dap_an:'Đáp án đúng và lời giải tách khỏi nội dung học viên được đọc.',
 bai_kiem_tra:'Đề cấp chương/khóa, đánh giá/luyện tập, dùng chung/cá nhân.',
 bai_kiem_tra_cau_hoi:'Quan hệ đề–câu hỏi, thứ tự và trọng số điểm.',
 dang_ky_khoa_hoc:'Quan hệ học viên–khóa học; trạng thái và tổng tiến độ được dẫn xuất.',
 tien_do_bai_hoc:'Trạng thái học một bài trong một đăng ký; backend xác nhận hoàn thành.',
 luot_lam_bai:'Sự kiện làm bài, hạn nộp, tổng câu/điểm tối đa cố định và kết quả bất biến sau nộp.',
 tra_loi:'Câu trả lời theo lượt; lựa chọn nullable biểu diễn bỏ trống; dung chỉ cho backend.',
 danh_gia_nang_luc:'Lịch sử đánh giá một chủ đề trong một lượt; lưu xác suất trước/sau và tham số BKT.',
 nang_luc_hoc_vien:'Trạng thái năng lực tích lũy hiện tại cho cặp học viên–chủ đề.',
 chu_de_tien_quyet:'Cạnh kiến thức tiên quyết trong cùng khóa học, đồ thị có hướng không chu trình.',
 lo_trinh_hoc_tap:'Lộ trình của một học viên trong một khóa, có lượt đánh giá nguồn tùy chọn.',
 buoc_lo_trinh:'Bước ôn bài/luyện tập/kiểm tra; việc hoàn thành phải có bằng chứng phù hợp.',
 hoc_vien_quan_tam:'Quan hệ N:N học viên–lĩnh vực quan tâm.',lich_su_tim_kiem:'Sự kiện tìm kiếm của người dùng.',
 luot_xem_khoa_hoc:'Sự kiện xem khóa học.',goi_y_khoa_hoc:'Lịch sử gợi ý, phiên bản thuật toán, điểm phù hợp và phản hồi của học viên.',
 nhat_ky_ai:'BẢNG KỸ THUẬT: metadata lần gọi AI; chỉ admin/backend đọc, không ghi bí mật/PII vào payload.'
};
const esc=s=>String(s??'—').replaceAll('|','\\|').replaceAll('\n',' ');
let design=`# Thiết kế cơ sở dữ liệu học tập thông minh\n\nNgày: 13/12/2026 (Asia/Saigon). Phiên bản đề xuất v2. **Chưa triển khai remote: HTTP 403**. Catalog dưới đây được lấy từ schema chạy thật trên PostgreSQL/PGlite cục bộ, không phải từ Supabase đích.\n\n## Mô hình thực thể\n\n27 bảng gốc được giữ lại; bổ sung 4 bảng, tổng 31 (30 nghiệp vụ và 1 kỹ thuật). Không gộp hoặc bỏ bảng. Nhãn/lĩnh vực/vai trò là danh mục nghiệp vụ. Không tạo bảng theo chức năng AI, không thêm thanh toán/chứng chỉ. Các cột đếm, tổng tiến độ và trạng thái BKT là dữ liệu tổng hợp có nhu cầu truy xuất; chúng do luồng backend/RPC kiểm soát.\n\n`;
design+='| Bảng | Ý nghĩa |\n|---|---|\n'+names.map(t=>`| ${t} | ${purpose[t]} |`).join('\n')+'\n\n';
design+=readFileSync('docs/DATABASE_OPERATIONS.md','utf8')+'\n\n## Từ điển dữ liệu đầy đủ\n\n';
for(const t of names){
 design+=`### ${t}\n\n${purpose[t]}\n\n| Thuộc tính | Kiểu PostgreSQL | NULL | Mặc định |\n|---|---|---|---|\n`;
 for(const c of schema.columns.filter(c=>c.table_name===t)) design+=`| ${c.column_name} | ${esc(c.formatted_type)} | ${c.is_nullable} | ${esc(c.is_identity==='YES'?'GENERATED ALWAYS AS IDENTITY':c.column_default)} |\n`;
 design+='\nKhóa và ràng buộc (đọc trực tiếp từ PostgreSQL):\n\n```sql\n'+schema.constraints.filter(c=>c.table_name.replace('public.','')===t).map(c=>`${c.conname}: ${c.definition}`).join('\n')+'\n```\n\n';
}
design+='## Chính sách theo bảng\n\nTất cả bảng public có policy restrictive `tai_khoan_hoat_dong`; các policy permissive dưới đây chỉ có hiệu lực cùng kiểm tra tài khoản hoạt động. GRANT cấp cột có thể hẹp hơn SELECT policy; tham khảo `supabase/sql/30_access.sql`.\n\n| Bảng | Policy | Vai trò | Lệnh | USING | WITH CHECK |\n|---|---|---|---|---|---|\n';
for(const p of schema.policies)design+=`| ${p.tablename} | ${p.policyname} | ${esc(p.roles)} | ${p.cmd} | ${esc(p.qual)} | ${esc(p.with_check)} |\n`;
design+='\n## Hàm và quyền thực thi\n\nPublic RPC là SECURITY INVOKER; phần cần quyền nâng cao nằm trong private. Mỗi hàm có search_path rỗng, EXECUTE được thu hồi và cấp lại theo danh sách cho phép. Hàm trigger không được gọi trực tiếp bởi client.\n\n| Schema | Hàm | Tham số | SECURITY DEFINER | ACL |\n|---|---|---|---|---|\n';
for(const f of schema.functions)design+=`| ${f.nspname} | ${f.proname} | ${esc(f.arguments)} | ${f.prosecdef} | ${esc(f.proacl)} |\n`;
writeFileSync('docs/DATABASE_DESIGN.md',design);

let erd='# Sơ đồ ERD\n\n31 bảng public; auth.users và storage.objects do Supabase quản lý, không tính vào 31. Nguồn liên kết là catalog FK đã được thực thi cục bộ. Mỗi quan hệ N:N được biểu diễn bằng bảng nối; quan hệ năng lực có khóa chính kết hợp. `dap_an` là 1:0..1 với `cau_hoi`; `nguoi_dung` là 1:0..1 với `auth.users`.\n\n```mermaid\nerDiagram\n';
for(const t of names){
 const pk=schema.constraints.find(c=>c.table_name.replace('public.','')===t&&c.contype==='p');
 const cols=pk?.definition.match(/\(([^)]+)\)/)?.[1].split(',').map(s=>s.trim())??[];
 erd+=`    ${t} {\n`;
 for(const col of cols){const c=schema.columns.find(c=>c.table_name===t&&c.column_name===col);erd+=`        ${c?.udt_name??'bigint'} ${col} PK\n`}
 erd+='    }\n';
}
erd+='    auth_users {\n        uuid id PK\n    }\n';
for(const c of schema.constraints.filter(c=>c.contype==='f')){
 const ref=c.definition.match(/REFERENCES ([\w.]+)\(/)?.[1];
 const from=c.table_name.replace('public.','');const target=ref?.replace('public.','').replace('auth.users','auth_users');
 const fk=c.definition.match(/FOREIGN KEY \(([^)]+)\)/)?.[1];
 const pk=schema.constraints.find(k=>k.table_name===c.table_name&&k.contype==='p');
 const isOne=pk?.definition===`PRIMARY KEY (${fk})`;
 erd+=`    ${target} ||--${isOne?'o|':'o{'} ${from} : "${fk}"\n`;
}
erd+='```\n\nStorage liên kết logic: `tai_lieu.duong_dan` khớp duy nhất `storage.objects.name` trong bucket `tai-lieu`. Không thêm FK vào schema Storage do Supabase quản lý; dùng bước đặt metadata → tải file → backend kiểm tra → xử lý và job đối soát.\n';
writeFileSync('docs/DATABASE_ERD.md',erd);

const added=names.filter(n=>!original.includes(n));
const oldcols={};for(const m of old.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g))oldcols[m[1]]=[...m[2].matchAll(/^  (\w+)\s+(?:uuid|bigint|smallint|integer|numeric|text|boolean|timestamptz)/gm)].map(x=>x[1]);
let changes=`# Changelog database\n\n13/12/2026 — v1 → v2.\n\n**Phạm vi:** file thiết kế gốc có ${original.length} bảng. Schema đề xuất có ${names.length} bảng. Số bảng thực tế trên remote chưa xác định do HTTP 403.\n\n## Giữ lại và chỉnh sửa\n\nGiữ tất cả 27 thực thể: ${original.map(n=>'`'+n+'`').join(', ')}. Không bảng nào bị gộp/bỏ. Không bảng nào giữ nguyên toàn bộ định nghĩa: tất cả được rà soát ACL/RLS, index FK, trigger khóa ghi, trigger kiểm tra toàn vẹn, và hạn chế xóa/đổi quan hệ. Nội dung cột được giữ nguyên ở các bảng không liệt kê bổ sung dưới đây.\n\n## Bảng mới\n\n${added.map(n=>`- **${n}**: ${purpose[n]}`).join('\n')}\n\nBảng nối nguồn là thực thể quan hệ N:N cần thiết, nên tổng hợp lý là 31 thay vì bắt buộc 30.\n\n## Thuộc tính mới trên bảng cũ\n\n`;
for(const t of original){const cols=schema.columns.filter(c=>c.table_name===t&&!oldcols[t]?.includes(c.column_name));if(cols.length)changes+=`- **${t}**: ${cols.map(c=>'`'+c.column_name+'` ('+c.formatted_type+')').join(', ')}.\n`;}
changes+=`\n## Toàn vẹn và lịch sử\n\n- FK xóa dây chuyền/SET NULL chuyển RESTRICT; FK không ghi ON DELETE giữ NO ACTION. Bước lộ trình không bị xóa tham chiếu gây xung đột CHECK. Không xóa dữ liệu hiện có.\n- Trigger deferred kiểm tra phạm vi cả phía cha và con; FK vẫn được PostgreSQL thực thi. Quan hệ phân cấp không được chuyển trực tiếp; tạo phiên bản mới.\n- Kiểm tra duyệt câu, >=2 phương án, một đáp án bằng PK và composite FK lựa chọn–câu hỏi; đề xuất bản không rỗng, đúng phạm vi, câu đã duyệt.\n- Kiểm tra điểm, xác suất, tỷ lệ, thời gian, thứ tự, nội dung bài học, dạng bước và minh chứng hoàn thành; UNIQUE thứ tự câu trong đề.\n- Khóa đồ thị theo transaction và CTE đệ quy chặn chu trình; mặc định chỉ trong cùng khóa học.\n- Đề/câu đã dùng bất biến; kết quả và lịch sử đánh giá không sửa/xóa. Đoạn nguồn đã dùng không sửa văn bản/trang, vẫn được cập nhật embedding.\n\n## Bảo mật\n\n- Học viên chỉ ghi các thao tác làm bài qua RPC; đóng lỗ hổng tra_loi chỉ kiểm tra chủ lượt. RPC kiểm tra cả câu thuộc đề, lựa chọn thuộc câu, chủ sở hữu, đăng ký và deadline.\n- Không cấp client quyền ghi điểm/đánh giá/BKT/embedding/trích xuất. Không cấp SELECT cột dung hoặc email. Roster giảng viên là RPC chỉ trả thuộc tính tối thiểu theo khóa.\n- Không SELECT đáp án cho học viên; lời giải chỉ qua RPC cho lượt luyện đã nộp, sau mốc công bố nếu có. Câu luyện và câu đánh giá không dùng chung.\n- Không cấp UPDATE phần trăm đăng ký hoặc trạng thái hoàn thành lộ trình cho học viên. Tiến độ dẫn xuất từ bài học được backend xác nhận.\n- Auth luôn khởi tạo vai trò HOC_VIEN, đồng bộ email và backfill tài khoản sẵn có. Khóa tài khoản có hiệu lực trên mọi policy và RPC bảo vệ.\n- Thu hồi quyền PUBLIC, quyền bảng/cột, sequence và EXECUTE; cấp lại tường minh. Không cấp TRUNCATE. Hàm đặc quyền nằm ở private, search_path rỗng.\n- Bucket PDF riêng tư, tối đa 20 MiB, metadata đặt trước tải lên; không ghi đè/xóa file từ client.\n\n## Migration\n\nTạo bằng Supabase CLI 3.6.0: ${readdirSync('supabase/migrations').join(', ')}. Đây là **migration khởi tạo có điều kiện**, không phải migration nâng cấp đã đối chiếu remote. Nội dung đồng bộ với file schema đầy đủ. Tự dừng khi public đã có bảng, Storage đã có policy, hoặc vector đã ở schema khác.\n\n**Đã áp dụng remote: 0.** Không thể lập migration nâng cấp trung thực khi chưa đọc được trạng thái thực. Bản gốc được lưu tại archive/supabase_hoc_tap_thong_minh.v1.sql.\n`;
writeFileSync('docs/DATABASE_CHANGELOG.md',changes);

const pass=tests.results.filter(t=>t.status==='PASS').length,fail=tests.results.filter(t=>t.status==='FAIL').length;
let report=`# Báo cáo kiểm thử database\n\nNgày 13/12/2026 (Asia/Saigon).\n\n## Trạng thái triển khai thực tế\n\n**BLOCKED — HTTP 403** khi thực hiện truy vấn read-only bằng CLI 3.6.0 tới project_ref lấy từ .vscode/mcp.json: derkuplzvtyulpobwyew. Phiên CLI có đăng nhập nhưng tài khoản/token không có quyền truy cập endpoint. Không thử vượt quyền, không chuyển project, không thực hiện ghi từ xa.\n\n- Chưa xác minh định danh remote, bảng/cột/ràng buộc/RLS/policy/hàm/trigger/index/extension/bucket, dữ liệu và lịch sử migration.\n- Không thể phân loại database mới hay đã tồn tại. Chưa có migration nâng cấp dựa trên diff thực.\n- Migration áp dụng remote: **0**. Tất cả 25 test nghiệp vụ yêu cầu trên Supabase: **CHƯA CHẠY**.\n- Bằng chứng truy vấn thất bại: evidence/remote-preflight.json.\n\n## Kiểm thử cục bộ\n\n**${pass} PASS, ${fail} FAIL**. Lệnh: npm ci → npm run build:db → npm run test:db.\n\n${JSON.parse(readFileSync('docs/evidence/local-catalog.json','utf8')).engine}\n\nSử dụng PGlite với extension pgvector thực, tạo 31 bảng và thực thi SQL, FK/CHECK/UNIQUE, trigger, GRANT, SET ROLE và RLS thực trong PostgreSQL. Fixture auth.users/auth.uid và storage.buckets/objects là hợp đồng giả lập tối thiểu. Không gọi dịch vụ Auth/Storage hosted; không tạo tài khoản thật. Engine Docker của máy không chạy.\n\nCác vai trò được SET ROLE riêng: anon, authenticated và service_role; auth.uid khác nhau cho Admin, hai giảng viên và hai học viên. Test RLS không chỉ dùng service_role. Test mong đợi từ chối chỉ chấp nhận mã lỗi quyền/ràng buộc nghiệp vụ; lỗi cú pháp hoặc hàm không tồn tại làm test FAIL.\n\n| Test | Cục bộ | Supabase đích |\n|---|---|---|\n`;
report+=tests.results.map(t=>`| ${esc(t.name)} | ${t.status}${t.error?' — '+esc(t.error):''} | CHƯA CHẠY |`).join('\n');
report+=`\n\n## Chưa thể xác minh\n\n- Đăng ký qua Supabase Auth HTTP, email confirmation và trigger trong auth.users thật. Local đã kiểm tra insert/update contract, chưa kiểm tra hệ thống gửi email.\n- Tải/download PDF, MIME sniffing, signed URL và kích thước file qua dịch vụ Storage thật. Local chỉ kiểm tra policy đối với metadata và cấu hình bucket.\n- Nộp bài/đổi đồ thị đồng thời bằng nhiều kết nối PostgreSQL độc lập; local chỉ kiểm tra retry và bất biến, không chứng minh tải đồng thời.\n- Advisors Supabase, hiệu năng HNSW/EXPLAIN trên dữ liệu thật, latency và giới hạn kích thước dữ liệu.\n- Tích hợp backend xác nhận bài học, xử lý PDF/checksum và lưu prompt an toàn. Không triển khai backend/thuật toán AI trong nhiệm vụ database.\n\n## Bằng chứng tái lập\n\n- evidence-local-tests.json: kết quả test máy đọc được.\n- evidence/local-catalog.json: phiên bản engine và 31 bảng local.\n- evidence/local-schema.json: thuộc tính, PK/FK/CHECK/UNIQUE, index, RLS policy, function ACL, trigger, extension và bucket local.\n- ../tests/database.test.mjs và ../tests/bootstrap.sql: test và fixture.\n- ../supabase/preflight.sql: kiểm kê read-only để dùng khi có quyền hợp lệ.\n\nKhông có kết luận triển khai thành công trên Supabase.\n`;
writeFileSync('docs/DATABASE_TEST_REPORT.md',report);
console.log('Generated design, ERD, changelog and test report from local catalog.');
await import('./deployment-docs.mjs');
