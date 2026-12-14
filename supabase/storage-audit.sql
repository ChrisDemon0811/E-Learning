-- Backend/admin read-only reconciliation. Never delete files by SQL.
select t.id,t.duong_dan,'THIEU_OBJECT' as van_de from public.tai_lieu t
left join storage.objects o on o.bucket_id='tai-lieu' and o.name=t.duong_dan where o.id is null;
select o.name,'THIEU_METADATA' as van_de from storage.objects o
left join public.tai_lieu t on t.duong_dan=o.name where o.bucket_id='tai-lieu' and t.id is null;
select t.id,t.duong_dan,'SAI_KICH_THUOC_HOAC_MIME' as van_de from public.tai_lieu t
join storage.objects o on o.bucket_id='tai-lieu' and o.name=t.duong_dan
where (t.kich_thuoc_byte is not null and o.metadata->>'size' is distinct from t.kich_thuoc_byte::text)
or o.metadata->>'mimetype' is distinct from t.mime_type;
