-- M5: disease_map() hanya mengeluarkan agregat yang dibagikan, >= 3 pengguna, 90 hari terakhir (US-4).
begin;
select plan(8);

-- Mulai dari tabel kosong supaya hasil tidak bergantung pada data lain di database (di-rollback di akhir).
delete from public.scans;

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@test.local'
from generate_series(1, 5) i;

-- Fungsi bantu: satu scan untuk pengguna i.
create function pg_temp.scan(i int, cls text, lat numeric, lng numeric, share boolean,
                             unsure boolean default false, age interval default '1 day')
returns void language sql as $$
  with n as (select gen_random_uuid() as id, ('00000000-0000-0000-0000-00000000000' || i)::uuid as uid)
  insert into public.scans (id, user_id, image_path, class_key, confidence, unsure, top3, model_version,
                            share_to_map, grid_lat, grid_lng, captured_at, created_at)
  select n.id, n.uid, n.uid::text || '/' || n.id::text || '.jpg', cls, 0.9, unsure,
         '[{"classId":0,"prob":0.9}]', 'test', share,
         case when share then lat end, case when share then lng end, now() - age, now() - age
  from n
$$;

-- Sel A (1,45; 124,85): blas padi dari 3 pengguna (satu melapor 2 kali) -> tampil, reports 4.
select pg_temp.scan(1, 'rice_blast', 1.45, 124.85, true);
select pg_temp.scan(1, 'rice_blast', 1.45, 124.85, true);
select pg_temp.scan(2, 'rice_blast', 1.45, 124.85, true);
select pg_temp.scan(3, 'rice_blast', 1.45, 124.85, true);
-- Sel A: hawar tomat hanya 2 pengguna -> tidak tampil walau selnya ramai.
select pg_temp.scan(4, 'tomato_late_blight', 1.45, 124.85, true);
select pg_temp.scan(5, 'tomato_late_blight', 1.45, 124.85, true);
-- Sel B: 3 pengguna tetapi satu tidak dibagikan -> tidak tampil.
select pg_temp.scan(1, 'corn_common_rust', -6.20, 106.85, true);
select pg_temp.scan(2, 'corn_common_rust', -6.20, 106.85, true);
select pg_temp.scan(3, 'corn_common_rust', -6.20, 106.85, false);
-- Sel C: 3 pengguna tetapi salah satunya lebih dari 90 hari lalu -> tidak tampil.
select pg_temp.scan(1, 'potato_early_blight', -7.25, 112.75, true);
select pg_temp.scan(2, 'potato_early_blight', -7.25, 112.75, true);
select pg_temp.scan(3, 'potato_early_blight', -7.25, 112.75, true, false, '91 days');
-- Sel D: daun sehat dan "Tidak yakin" tidak dihitung.
select pg_temp.scan(1, 'rice_healthy', 0.55, 123.05, true);
select pg_temp.scan(2, 'rice_healthy', 0.55, 123.05, true);
select pg_temp.scan(3, 'rice_healthy', 0.55, 123.05, true);
select pg_temp.scan(1, 'rice_brown_spot', 0.55, 123.05, true, true);
select pg_temp.scan(2, 'rice_brown_spot', 0.55, 123.05, true, true);
select pg_temp.scan(3, 'rice_brown_spot', 0.55, 123.05, true, true);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is((select count(*)::int from public.disease_map()), 1, 'hanya satu baris yang lolos ambang');
select results_eq(
  'select grid_lat, grid_lng, class_key, reports, users from public.disease_map()',
  $$ values (1.45::numeric, 124.85::numeric, 'rice_blast'::text, 4, 3) $$,
  'blas padi di sel A: 4 laporan dari 3 pengguna'
);
select is_empty(
  $$ select 1 from public.disease_map() where class_key = 'tomato_late_blight' $$,
  'penyakit dengan < 3 pengguna tidak tampil walau sel ramai'
);
select is_empty($$ select 1 from public.disease_map() where class_key = 'corn_common_rust' $$,
  'scan yang tidak dibagikan tidak dihitung');
select is_empty($$ select 1 from public.disease_map() where class_key = 'potato_early_blight' $$,
  'scan lebih dari 90 hari tidak dihitung');
select is_empty($$ select 1 from public.disease_map() where grid_lat = 0.55 $$,
  'daun sehat dan Tidak yakin tidak dihitung');
select throws_ok('select * from public.scans', '42501', null, 'anon tetap tidak bisa membaca scans langsung');
reset role;
select is(
  (select proargnames from pg_proc where proname = 'disease_map'),
  array['grid_lat', 'grid_lng', 'class_key', 'reports', 'users'],
  'keluaran tanpa user_id, scan_id, atau waktu'
);

select * from finish();
rollback;
