-- MVP serializes writes to avoid write skew across graph, publication and submission.
-- READ COMMITTED is required so statements after taking the lock see preceding commits.
create function private.khoa_ghi() returns trigger language plpgsql set search_path='' as $$
begin
 if current_setting('transaction_isolation')<>'read committed' then
   raise exception 'Writes require READ COMMITTED isolation';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(73521,1);
 return null;
end $$;

-- Freeze relationships in the content hierarchy. A move requires creating a new version.
create function private.bao_toan_lich_su() returns trigger
language plpgsql security definer set search_path='' as $$
declare oldj jsonb:=to_jsonb(old); newj jsonb; r record; col text; q bigint; de bigint;
begin
 if tg_op='UPDATE' then
   newj:=to_jsonb(new);
   if oldj->'id' is distinct from newj->'id' then raise exception 'Không đổi khóa chính'; end if;
   for r in select conkey from pg_constraint where conrelid=tg_relid and contype='f' loop
     for col in select attname from pg_attribute where attrelid=tg_relid and attnum=any(r.conkey) loop
       if (oldj->col) is distinct from (newj->col) and not
          ((tg_table_name='tra_loi' and col='lua_chon_id') or
           (tg_table_name='nguoi_dung' and col='vai_tro_id') or
           (tg_table_name='cau_hoi' and col='nguoi_duyet_id') or
           (tg_table_name='buoc_lo_trinh' and col='luot_hoan_thanh_id')) then
         raise exception 'Quan hệ %.% bất biến; tạo bản ghi phiên bản mới',tg_table_name,col;
       end if;
     end loop;
   end loop;
 end if;
 if tg_table_name='bai_kiem_tra' then
   de:=old.id;
   if exists(select 1 from public.luot_lam_bai where bai_kiem_tra_id=de)
      and (tg_op='DELETE' or (oldj-'trang_thai') is distinct from (newj-'trang_thai')) then
     raise exception 'Đề đã được sử dụng: tạo phiên bản mới';
   end if;
 elsif tg_table_name='bai_kiem_tra_cau_hoi' then
   if tg_op='INSERT' then de:=new.bai_kiem_tra_id; else de:=old.bai_kiem_tra_id; end if;
   if exists(select 1 from public.luot_lam_bai where bai_kiem_tra_id=de) then
     raise exception 'Không thay cấu trúc đề đã sử dụng';
   end if;
 elsif tg_table_name in ('cau_hoi','lua_chon','dap_an','cau_hoi_doan_tai_lieu') then
   if tg_table_name='cau_hoi' then q:=old.id;
   elsif tg_op='INSERT' then q:=new.cau_hoi_id;
   else q:=old.cau_hoi_id; end if;
   if exists(select 1 from public.bai_kiem_tra_cau_hoi b join public.luot_lam_bai l on l.bai_kiem_tra_id=b.bai_kiem_tra_id where b.cau_hoi_id=q) then
     raise exception 'Câu hỏi đã sử dụng: tạo phiên bản mới';
   end if;
 elsif tg_table_name='luot_lam_bai' and oldj->>'trang_thai'<>'DANG_LAM' then
   raise exception 'Lượt đã nộp là bất biến';
 elsif tg_table_name='tra_loi' then
   if exists(select 1 from public.luot_lam_bai l where l.id=old.luot_lam_bai_id and l.trang_thai<>'DANG_LAM') then
     raise exception 'Không sửa trả lời sau nộp';
   end if;
 elsif tg_table_name='danh_gia_nang_luc' then
   raise exception 'Lịch sử đánh giá bất biến';
 elsif tg_table_name='doan_tai_lieu' then
   if exists(select 1 from public.cau_hoi_doan_tai_lieu s
     join public.bai_kiem_tra_cau_hoi x on x.cau_hoi_id=s.cau_hoi_id
     join public.luot_lam_bai l on l.bai_kiem_tra_id=x.bai_kiem_tra_id where s.doan_tai_lieu_id=old.id)
     and (tg_op='DELETE' or (oldj-'embedding'-'embedding_model') is distinct from (newj-'embedding'-'embedding_model')) then
     raise exception 'Đoạn nguồn đã dùng trong lịch sử là bất biến';
   end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

-- Cross-table constraints cannot be CHECK subqueries. These deferred constraint triggers
-- validate the committed state, including changes in parent rows, under the shared write lock.
create function private.kiem_tra_toan_ven() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.khoa_hoc k join public.nguoi_dung n on n.id=k.giang_vien_id join public.vai_tro v on v.id=n.vai_tro_id where v.ma_vai_tro<>'GIANG_VIEN') then
   raise exception 'Chủ khóa học phải là GIANG_VIEN'; end if;
 if exists(select 1 from (
   select hoc_vien_id as id from public.dang_ky_khoa_hoc union all select hoc_vien_id from public.luot_lam_bai
   union all select hoc_vien_id from public.nang_luc_hoc_vien union all select hoc_vien_id from public.lo_trinh_hoc_tap
   union all select hoc_vien_id from public.hoc_vien_quan_tam union all select hoc_vien_id from public.goi_y_khoa_hoc
   union all select hoc_vien_id from public.bai_kiem_tra where hoc_vien_id is not null
 ) s join public.nguoi_dung n on n.id=s.id join public.vai_tro v on v.id=n.vai_tro_id where v.ma_vai_tro<>'HOC_VIEN') then
   raise exception 'Quan hệ học viên cần vai trò HOC_VIEN'; end if;
 if exists(select 1 from public.bai_hoc b join public.chu_de d on d.id=b.chu_de_id where b.chuong_id<>d.chuong_id) then
   raise exception 'Chủ đề bài học khác chương'; end if;
 if exists(select 1 from public.tai_lieu t join public.chuong c on c.id=t.chuong_id where t.khoa_hoc_id<>c.khoa_hoc_id)
 or exists(select 1 from public.bai_kiem_tra b join public.chuong c on c.id=b.chuong_id where b.khoa_hoc_id<>c.khoa_hoc_id) then
   raise exception 'Chương không thuộc khóa học'; end if;
 if exists(select 1 from public.tai_lieu t join public.nguoi_dung n on n.id=t.nguoi_tai_len_id join public.vai_tro v on v.id=n.vai_tro_id
   join public.khoa_hoc k on k.id=t.khoa_hoc_id where v.ma_vai_tro<>'ADMIN' and (v.ma_vai_tro<>'GIANG_VIEN' or k.giang_vien_id<>n.id)) then
   raise exception 'Người tải tài liệu không quản lý khóa'; end if;
 if exists(select 1 from public.cau_hoi q join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   join public.tai_lieu t on t.id=q.tai_lieu_id where t.khoa_hoc_id<>c.khoa_hoc_id or (t.chuong_id is not null and t.chuong_id<>c.id)) then
   raise exception 'Tài liệu nguồn ngoài phạm vi câu hỏi'; end if;
 if exists(select 1 from public.cau_hoi_doan_tai_lieu s join public.cau_hoi q on q.id=s.cau_hoi_id
   join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   join public.doan_tai_lieu x on x.id=s.doan_tai_lieu_id join public.tai_lieu t on t.id=x.tai_lieu_id
   where t.khoa_hoc_id<>c.khoa_hoc_id or (t.chuong_id is not null and t.chuong_id<>c.id)) then
   raise exception 'Đoạn nguồn ngoài phạm vi câu hỏi'; end if;
 if exists(select 1 from public.doan_tai_lieu x join public.tai_lieu t on t.id=x.tai_lieu_id
    where t.so_trang is null or x.trang_ket_thuc>t.so_trang) then raise exception 'Đoạn vượt số trang tài liệu'; end if;
 if exists(select 1 from public.cau_hoi q join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   join public.khoa_hoc k on k.id=c.khoa_hoc_id join public.nguoi_dung n on n.id=q.nguoi_tao_id join public.vai_tro v on v.id=n.vai_tro_id
   where v.ma_vai_tro<>'ADMIN' and (v.ma_vai_tro<>'GIANG_VIEN' or n.id<>k.giang_vien_id))
 or exists(select 1 from public.cau_hoi q join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   join public.khoa_hoc k on k.id=c.khoa_hoc_id join public.nguoi_dung n on n.id=q.nguoi_duyet_id join public.vai_tro v on v.id=n.vai_tro_id
   where v.ma_vai_tro<>'ADMIN' and (v.ma_vai_tro<>'GIANG_VIEN' or n.id<>k.giang_vien_id)) then
   raise exception 'Người tạo/duyệt câu hỏi ngoài quyền quản lý'; end if;
 if exists(select 1 from public.bai_kiem_tra b join public.khoa_hoc k on k.id=b.khoa_hoc_id
   join public.nguoi_dung n on n.id=b.nguoi_tao_id join public.vai_tro v on v.id=n.vai_tro_id
   where v.ma_vai_tro<>'ADMIN' and (v.ma_vai_tro<>'GIANG_VIEN' or n.id<>k.giang_vien_id)) then
   raise exception 'Người tạo đề ngoài quyền quản lý'; end if;
 if exists(select 1 from public.cau_hoi q where q.trang_thai_duyet='DA_DUYET' and (
   (select count(*) from public.lua_chon l where l.cau_hoi_id=q.id)<2 or
   not exists(select 1 from public.dap_an a where a.cau_hoi_id=q.id))) then
   raise exception 'Câu đã duyệt cần >=2 lựa chọn và đúng một đáp án'; end if;
 if exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.bai_kiem_tra b on b.id=x.bai_kiem_tra_id
   join public.cau_hoi q on q.id=x.cau_hoi_id join public.chu_de d on d.id=q.chu_de_id join public.chuong c on c.id=d.chuong_id
   where b.khoa_hoc_id<>c.khoa_hoc_id or (b.chuong_id is not null and b.chuong_id<>c.id)) then
   raise exception 'Câu hỏi không thuộc phạm vi đề'; end if;
 if exists(select 1 from public.bai_kiem_tra b where b.trang_thai='DA_XUAT_BAN' and (
   not exists(select 1 from public.bai_kiem_tra_cau_hoi x where x.bai_kiem_tra_id=b.id) or
   exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.cau_hoi q on q.id=x.cau_hoi_id where x.bai_kiem_tra_id=b.id and q.trang_thai_duyet<>'DA_DUYET'))) then
   raise exception 'Không xuất bản đề rỗng hoặc câu chưa duyệt'; end if;
 if exists(select 1 from public.tien_do_bai_hoc p join public.dang_ky_khoa_hoc dk on dk.id=p.dang_ky_khoa_hoc_id
   join public.bai_hoc b on b.id=p.bai_hoc_id join public.chuong c on c.id=b.chuong_id where dk.khoa_hoc_id<>c.khoa_hoc_id) then
   raise exception 'Tiến độ bài học ngoài khóa đăng ký'; end if;
 if exists(select 1 from public.luot_lam_bai l join public.bai_kiem_tra b on b.id=l.bai_kiem_tra_id
    where (b.hoc_vien_id is not null and b.hoc_vien_id<>l.hoc_vien_id) or not exists(
      select 1 from public.dang_ky_khoa_hoc dk where dk.hoc_vien_id=l.hoc_vien_id and dk.khoa_hoc_id=b.khoa_hoc_id)) then
   raise exception 'Lượt làm bài không có đăng ký hoặc sai học viên'; end if;
 if exists(select 1 from public.tra_loi t join public.luot_lam_bai l on l.id=t.luot_lam_bai_id where not exists(
   select 1 from public.bai_kiem_tra_cau_hoi x where x.bai_kiem_tra_id=l.bai_kiem_tra_id and x.cau_hoi_id=t.cau_hoi_id)) then
   raise exception 'Trả lời chứa câu không thuộc đề'; end if;
 if exists(select 1 from public.danh_gia_nang_luc g join public.luot_lam_bai l on l.id=g.luot_lam_bai_id where
   g.hoc_vien_id<>l.hoc_vien_id or l.trang_thai='DANG_LAM' or not exists(
   select 1 from public.bai_kiem_tra_cau_hoi x join public.cau_hoi q on q.id=x.cau_hoi_id
   where x.bai_kiem_tra_id=l.bai_kiem_tra_id and q.chu_de_id=g.chu_de_id)) then
   raise exception 'Đánh giá sai học viên hoặc thiếu căn cứ chủ đề'; end if;
 if exists(select 1 from public.lo_trinh_hoc_tap r join public.luot_lam_bai l on l.id=r.luot_lam_bai_id
   join public.bai_kiem_tra b on b.id=l.bai_kiem_tra_id where r.hoc_vien_id<>l.hoc_vien_id or r.khoa_hoc_id<>b.khoa_hoc_id or l.trang_thai='DANG_LAM') then
   raise exception 'Lượt nguồn lộ trình sai phạm vi'; end if;
 if exists(select 1 from public.buoc_lo_trinh s join public.lo_trinh_hoc_tap r on r.id=s.lo_trinh_id
   left join public.chu_de d on d.id=s.chu_de_id left join public.chuong cd on cd.id=d.chuong_id
   left join public.bai_hoc h on h.id=s.bai_hoc_id left join public.chuong ch on ch.id=h.chuong_id
   left join public.bai_kiem_tra b on b.id=s.bai_kiem_tra_id
   where (cd.khoa_hoc_id<>r.khoa_hoc_id) or (ch.khoa_hoc_id<>r.khoa_hoc_id) or (b.khoa_hoc_id<>r.khoa_hoc_id)
   or (s.chu_de_id is not null and h.id is not null and h.chu_de_id is distinct from s.chu_de_id)
   or (b.hoc_vien_id is not null and b.hoc_vien_id<>r.hoc_vien_id)
   or (s.loai_buoc='LAM_CAU_HOI_LUYEN_TAP' and (b.muc_dich<>'LUYEN_TAP' or b.pham_vi<>'CA_NHAN'
     or s.so_cau_luyen_tap<>(select count(*) from public.bai_kiem_tra_cau_hoi x where x.bai_kiem_tra_id=b.id)
     or exists(select 1 from public.bai_kiem_tra_cau_hoi x join public.cau_hoi q on q.id=x.cau_hoi_id where x.bai_kiem_tra_id=b.id and q.chu_de_id<>s.chu_de_id)))) then
   raise exception 'Bước lộ trình sai phạm vi hoặc sai tập câu luyện'; end if;
 if exists(select 1 from public.buoc_lo_trinh s join public.lo_trinh_hoc_tap r on r.id=s.lo_trinh_id
   where s.trang_thai='HOAN_THANH' and (
    (s.loai_buoc='XEM_BAI_HOC' and not exists(select 1 from public.tien_do_bai_hoc p join public.dang_ky_khoa_hoc dk on dk.id=p.dang_ky_khoa_hoc_id
      where p.bai_hoc_id=s.bai_hoc_id and dk.hoc_vien_id=r.hoc_vien_id and p.trang_thai='HOAN_THANH')) or
    (s.loai_buoc<>'XEM_BAI_HOC' and not exists(select 1 from public.luot_lam_bai l join public.bai_kiem_tra b on b.id=l.bai_kiem_tra_id
      where l.id=s.luot_hoan_thanh_id and l.hoc_vien_id=r.hoc_vien_id and l.bai_kiem_tra_id=s.bai_kiem_tra_id and l.trang_thai<>'DANG_LAM'
      and case when l.diem_toi_da>0 then l.tong_diem/l.diem_toi_da*100>=b.diem_dat else false end)))) then
   raise exception 'Hoàn thành bước cần bằng chứng học/bài làm đạt'; end if;
 if exists(select 1 from public.lo_trinh_hoc_tap r where r.trang_thai='HOAN_THANH' and
    (not exists(select 1 from public.buoc_lo_trinh s where s.lo_trinh_id=r.id) or
     exists(select 1 from public.buoc_lo_trinh s where s.lo_trinh_id=r.id and s.trang_thai<>'HOAN_THANH'))) then
   raise exception 'Lộ trình chưa hoàn tất các bước'; end if;
 if exists(select 1 from public.chu_de_tien_quyet x join public.chu_de a on a.id=x.chu_de_id join public.chuong ca on ca.id=a.chuong_id
   join public.chu_de b on b.id=x.chu_de_tien_quyet_id join public.chuong cb on cb.id=b.chuong_id where ca.khoa_hoc_id<>cb.khoa_hoc_id) then
   raise exception 'Tiên quyết khác khóa'; end if;
 if exists(with recursive g(a,b) as (
    select chu_de_id,chu_de_tien_quyet_id from public.chu_de_tien_quyet
    union select g.a,x.chu_de_tien_quyet_id from g join public.chu_de_tien_quyet x on x.chu_de_id=g.b
   ) select 1 from g where a=b) then raise exception 'Chu trình kiến thức'; end if;
 return null;
end $$;

do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='public' loop
  execute format('create trigger khoa_ghi before insert or update or delete on public.%I for each statement execute function private.khoa_ghi()',t.tablename);
  execute format('create trigger bao_toan before update or delete on public.%I for each row execute function private.bao_toan_lich_su()',t.tablename);
  execute format('create constraint trigger toan_ven after insert or update or delete on public.%I deferrable initially deferred for each row execute function private.kiem_tra_toan_ven()',t.tablename);
 end loop;
end $$;
-- INSERTs can also change an already used question or exam's structure.
create trigger bao_toan_them before insert on public.bai_kiem_tra_cau_hoi for each row execute function private.bao_toan_lich_su();
create trigger bao_toan_them before insert on public.lua_chon for each row execute function private.bao_toan_lich_su();
create trigger bao_toan_them before insert on public.dap_an for each row execute function private.bao_toan_lich_su();
create trigger bao_toan_them before insert on public.cau_hoi_doan_tai_lieu for each row execute function private.bao_toan_lich_su();
