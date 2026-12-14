import {existsSync,readFileSync,writeFileSync} from 'node:fs';
const path='docs/evidence/remote-deployment.json';
if(existsSync(path)) {
 const r=JSON.parse(readFileSync(path,'utf8'));
 if(r.status==='DEPLOYED_VERIFIED') {
  const status=`**Đã triển khai và xác minh trên Supabase** project E-Learning (${r.project_ref}), PostgreSQL 17.12. Migration ${r.migration.version}_${r.migration.name}. Trước triển khai: 0 bảng public, 0 tài khoản Auth, 0 migration, bucket/policy trống; chỉ có hàm hệ thống rls_auto_enable. Sau triển khai: **31 bảng bật RLS, 219 cột, 31 PK, 61 FK, 70 CHECK, 16 UNIQUE, 93 index, 81 policy public, 101 trigger public, pgvector 0.8.2, 2 HNSW**. Bucket tai-lieu private, PDF tối đa 20 MiB. Hàm RLS hệ thống và ACL được giữ nguyên.\n\n**Kiểm thử hosted: 19 nhóm PASS** bằng SET ROLE anon/authenticated/service_role với Admin, 2 giảng viên và 2 học viên. Dữ liệu test nằm trong subtransaction rollback; xác minh sau test 0 tài khoản Auth, 0 khóa học, 0 lượt làm bài. Script: supabase/tests-hosted.sql. Chưa kiểm thử HTTP Auth/Storage, signed URL, concurrency đa kết nối và đề luyện cá nhân trên hosted (local đã kiểm tra).\n\nSecurity Advisors có 2 WARN trên hàm hệ thống có sẵn public.rls_auto_enable() do quyền EXECUTE cho anon/authenticated; không có cảnh báo hàm ứng dụng. Chưa thay quyền hàm hệ thống. Bằng chứng: docs/evidence/remote-deployment.json. Lỗi CLI 403 trước đó vẫn được giữ như lịch sử tại remote-preflight.json; MCP OAuth hiện đã hoạt động.\n\n`;
  let op=readFileSync('docs/DATABASE_OPERATIONS.md','utf8');
  op=op.replace(/## Triển khai và trạng thái quyền[\s\S]*?(?=## Tái tạo)/,`## Triển khai và trạng thái quyền\n\n${status}Migration khởi tạo đã áp dụng, không chạy lại trên database hiện tại. Lần thay đổi tiếp theo phải kiểm kê và tạo migration nâng cấp mới. Không DROP/reset hoặc sửa migration đã áp dụng. CLI vẫn có thể dùng credential khác MCP; ưu tiên kết nối MCP OAuth đã xác minh đúng project.\n\n`);
  op=op.replace('**chưa đối chiếu với phiên bản Supabase đích**','đã đối chiếu major version 17 với Supabase đích (17.12)').replace('cần kiểm thử lại đúng major version/extension version của hosted project sau khi có quyền','đã kiểm tra luồng SQL chính trên hosted PostgreSQL 17.12/vector 0.8.2');
  writeFileSync('docs/DATABASE_OPERATIONS.md',op);
  let design=readFileSync('docs/DATABASE_DESIGN.md','utf8');
  design=design.replace('**Chưa triển khai remote: HTTP 403**.','**Đã triển khai remote: 31 bảng, migration '+r.migration.version+'**.');
  design=design.replace('không phải từ Supabase đích.','dictionary local; số lượng và ràng buộc đã đối chiếu hosted tại evidence/remote-deployment.json.');
  design=design.replace(/## Triển khai và trạng thái quyền[\s\S]*?(?=## Tái tạo)/,`## Triển khai và trạng thái quyền\n\n${status}`);
  writeFileSync('docs/DATABASE_DESIGN.md',design);
  let changes=readFileSync('docs/DATABASE_CHANGELOG.md','utf8');
  changes=changes.replace('Số bảng thực tế trên remote chưa xác định do HTTP 403.','Remote trước triển khai: 0 bảng public. Remote sau triển khai: 31 bảng đã xác minh.');
  changes=changes.replace(/\*\*Đã áp dụng remote: 0\.\*\*[\s\S]*$/,`${status}Bản gốc giữ tại archive/supabase_hoc_tap_thong_minh.v1.sql. Migration local được đổi timestamp khớp lịch sử MCP, không áp dụng hai lần.\n`);
  changes+='\nĐiều chỉnh theo kiểm kê thực: chốt khởi tạo cho phép riêng managed event-trigger function public.rls_auto_enable(), giữ nguyên định nghĩa/ACL; không thu hồi EXECUTE của hàm hệ thống này.\n';
  writeFileSync('docs/DATABASE_CHANGELOG.md',changes);
  let report=readFileSync('docs/DATABASE_TEST_REPORT.md','utf8');
  report=report.replace(/## Trạng thái triển khai thực tế[\s\S]*?(?=## Kiểm thử cục bộ)/,`## Trạng thái triển khai thực tế\n\n${status}`);
  report=report.replaceAll('| Supabase đích |','| Hosted kiểm thử riêng bên trên |').replaceAll('| CHƯA CHẠY |','| Xem phạm vi hosted bên trên |');
  report=report.replace('- Đăng ký qua Supabase Auth HTTP, email confirmation và trigger trong auth.users thật. Local đã kiểm tra insert/update contract, chưa kiểm tra hệ thống gửi email.','- Auth HTTP/email confirmation chưa chạy. Trigger trên auth.users thật đã kiểm tra trong rollback transaction.');
  report=report.replace('- Advisors Supabase, hiệu năng HNSW/EXPLAIN trên dữ liệu thật, latency và giới hạn kích thước dữ liệu.','- Security Advisors đã chạy (2 WARN hàm hệ thống); hiệu năng HNSW/EXPLAIN ở tải thực, latency và concurrency chưa đo.');
  report=report.replace('Không có kết luận triển khai thành công trên Supabase.','Đã xác minh triển khai thành công trên Supabase; các kiểm thử chưa chạy vẫn được liệt kê rõ.');
  writeFileSync('docs/DATABASE_TEST_REPORT.md',report);
 }
}
