-- M5: agregat peta sebaran penyakit (US-4, Docs/security-privacy.md).
-- Hanya scan yang dibagikan (share_to_map), 90 hari terakhir, bukan "Tidak yakin" dan bukan daun sehat.
-- Satu baris (sel, penyakit) hanya keluar bila dilaporkan >= 3 pengguna berbeda. Ambang dipasang per
-- penyakit, bukan hanya per sel, supaya satu laporan penyakit langka di sel yang ramai tidak ikut tampil.
-- Tidak ada user_id, scan_id, atau waktu persis yang keluar.

create function public.disease_map()
returns table (grid_lat numeric, grid_lng numeric, class_key text, reports integer, users integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.grid_lat, s.grid_lng, s.class_key,
         count(*)::integer as reports,
         count(distinct s.user_id)::integer as users
  from public.scans s
  where s.share_to_map
    and not s.unsure
    and s.class_key not like '%\_healthy' escape '\'
    and s.created_at >= now() - interval '90 days'
  group by s.grid_lat, s.grid_lng, s.class_key
  having count(distinct s.user_id) >= 3
  order by reports desc, s.grid_lat, s.grid_lng, s.class_key
  limit 5000;
$$;

revoke all on function public.disease_map() from public;
grant execute on function public.disease_map() to anon, authenticated;
