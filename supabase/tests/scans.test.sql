-- M4: RLS fields / scans / chat_messages / Storage, aturan grid, rate limit, dan hapus akun (US-3).
begin;
select plan(31);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local');

-- Lahan dan scan milik B, dibuat sebagai superuser.
insert into public.fields (id, user_id, name, crop) values
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Sawah B', 'rice');
insert into public.scans (id, user_id, image_path, class_key, confidence, top3, model_version, captured_at) values
  ('bbbbbbbb-1111-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   '22222222-2222-2222-2222-222222222222/bbbbbbbb-1111-0000-0000-000000000001.jpg',
   'rice_blast', 0.9, '[{"classId":0,"prob":0.9}]', 'effnetb0@test', now());
insert into public.chat_messages (scan_id, user_id, role, content) values
  ('bbbbbbbb-1111-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'user', 'rahasia B');

-- ---------------------------------------------------------------- sebagai A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.fields (id, name, crop) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Kebun tomat', 'tomato') $$,
  'A bisa membuat lahan; user_id diisi dari sesi'
);
select is((select user_id from public.fields where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  '11111111-1111-1111-1111-111111111111'::uuid, 'user_id lahan = auth.uid()');
select throws_ok(
  $$ insert into public.fields (name, crop, user_id) values ('Palsu', 'rice', '22222222-2222-2222-2222-222222222222') $$,
  '42501', null, 'A tidak bisa membuat lahan atas nama B'
);
select throws_ok(
  $$ insert into public.fields (name, crop) values ('   ', 'rice') $$,
  '23514', null, 'nama lahan kosong ditolak'
);
select throws_ok(
  $$ insert into public.fields (name, crop) values ('Kebun', 'apple') $$,
  '23514', null, 'tanaman di luar katalog ditolak'
);
select is((select count(*)::int from public.fields), 1, 'A hanya melihat lahannya sendiri');

select lives_ok(
  $$ insert into public.scans (id, field_id, image_path, class_key, confidence, top3, model_version, captured_at)
     values ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001',
       '11111111-1111-1111-1111-111111111111/aaaaaaaa-1111-0000-0000-000000000001.jpg',
       'tomato_late_blight', 0.8, '[{"classId":1,"prob":0.8}]', 'effnetb0@test', now()) $$,
  'A bisa menyimpan scan ke lahannya'
);
select throws_ok(
  $$ insert into public.scans (id, image_path, class_key, confidence, top3, model_version, captured_at)
     values ('aaaaaaaa-1111-0000-0000-000000000001',
       '11111111-1111-1111-1111-111111111111/aaaaaaaa-1111-0000-0000-000000000001.jpg',
       'tomato_late_blight', 0.8, '[{"classId":1,"prob":0.8}]', 'effnetb0@test', now()) $$,
  '23505', null, 'id scan yang sama tidak bisa disimpan dua kali (idempoten)'
);
select throws_ok(
  $$ insert into public.scans (id, field_id, image_path, class_key, confidence, top3, model_version, captured_at)
     values ('aaaaaaaa-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001',
       '11111111-1111-1111-1111-111111111111/aaaaaaaa-1111-0000-0000-000000000002.jpg',
       'rice_blast', 0.8, '[{"classId":0,"prob":0.8}]', 'effnetb0@test', now()) $$,
  '23503', null, 'A tidak bisa menautkan scan ke lahan milik B'
);
select throws_ok(
  $$ insert into public.scans (id, image_path, class_key, confidence, top3, model_version, captured_at)
     values ('aaaaaaaa-1111-0000-0000-000000000003',
       '22222222-2222-2222-2222-222222222222/aaaaaaaa-1111-0000-0000-000000000003.jpg',
       'rice_blast', 0.8, '[{"classId":0,"prob":0.8}]', 'effnetb0@test', now()) $$,
  '23514', null, 'path foto harus <user_id>/<id>.jpg milik sendiri'
);
select throws_ok(
  $$ insert into public.scans (id, image_path, class_key, confidence, top3, model_version, captured_at, share_to_map, grid_lat, grid_lng)
     values ('aaaaaaaa-1111-0000-0000-000000000004',
       '11111111-1111-1111-1111-111111111111/aaaaaaaa-1111-0000-0000-000000000004.jpg',
       'rice_blast', 0.8, '[{"classId":0,"prob":0.8}]', 'effnetb0@test', now(), true, 1.47, 124.85) $$,
  '23514', null, 'grid yang bukan kelipatan 0,05 ditolak'
);
select throws_ok(
  $$ insert into public.scans (id, image_path, class_key, confidence, top3, model_version, captured_at, share_to_map, grid_lat, grid_lng)
     values ('aaaaaaaa-1111-0000-0000-000000000005',
       '11111111-1111-1111-1111-111111111111/aaaaaaaa-1111-0000-0000-000000000005.jpg',
       'rice_blast', 0.8, '[{"classId":0,"prob":0.8}]', 'effnetb0@test', now(), true, 48.85, 2.35) $$,
  '23514', null, 'grid di luar Indonesia ditolak'
);
select throws_ok(
  $$ insert into public.scans (id, image_path, class_key, confidence, top3, model_version, captured_at, share_to_map)
     values ('aaaaaaaa-1111-0000-0000-000000000006',
       '11111111-1111-1111-1111-111111111111/aaaaaaaa-1111-0000-0000-000000000006.jpg',
       'rice_blast', 0.8, '[{"classId":0,"prob":0.8}]', 'effnetb0@test', now(), true) $$,
  '23514', null, 'bagikan ke peta tanpa grid ditolak'
);
select lives_ok(
  $$ insert into public.scans (id, image_path, class_key, confidence, top3, model_version, captured_at, share_to_map, grid_lat, grid_lng)
     values ('aaaaaaaa-1111-0000-0000-000000000007',
       '11111111-1111-1111-1111-111111111111/aaaaaaaa-1111-0000-0000-000000000007.jpg',
       'rice_blast', 0.8, '[{"classId":0,"prob":0.8}]', 'effnetb0@test', now(), true, 1.45, 124.85) $$,
  'grid valid di Indonesia diterima'
);
select is((select count(*)::int from public.scans), 2, 'A hanya melihat scan miliknya');
select is_empty($$ select 1 from public.scans where id = 'bbbbbbbb-1111-0000-0000-000000000001' $$,
  'A tidak bisa membaca scan B');

select throws_ok(
  $$ update public.scans set class_key = 'rice_healthy' where id = 'aaaaaaaa-1111-0000-0000-000000000001' $$,
  '42501', null, 'hasil prediksi tidak bisa diubah setelah tersimpan'
);
select lives_ok(
  $$ update public.scans set field_id = null where id = 'aaaaaaaa-1111-0000-0000-000000000001' $$,
  'lahan pada scan boleh diubah pemiliknya'
);
update public.scans set field_id = 'aaaaaaaa-0000-0000-0000-000000000001' where id = 'aaaaaaaa-1111-0000-0000-000000000001';

update public.scans set field_id = null where id = 'bbbbbbbb-1111-0000-0000-000000000001';
delete from public.scans where id = 'bbbbbbbb-1111-0000-0000-000000000001';
delete from public.fields where id = 'bbbbbbbb-0000-0000-0000-000000000001';

select lives_ok(
  $$ insert into public.chat_messages (scan_id, role, content) values ('aaaaaaaa-1111-0000-0000-000000000001', 'user', 'daun dibuang ke mana?') $$,
  'A bisa menulis chat di scan miliknya'
);
select throws_ok(
  $$ insert into public.chat_messages (scan_id, role, content) values ('bbbbbbbb-1111-0000-0000-000000000001', 'user', 'iseng') $$,
  '42501', null, 'A tidak bisa menulis chat di scan B'
);
select is((select count(*)::int from public.chat_messages), 1, 'A hanya melihat chat miliknya');

-- Rate limit simpan scan
select is((select allowed from public.consume_scan_rate(2)), true, 'rate limit: permintaan pertama diizinkan');
select is((select allowed from public.consume_scan_rate(2)), true, 'rate limit: permintaan kedua diizinkan');
select is((select allowed from public.consume_scan_rate(2)), false, 'rate limit: permintaan ketiga ditolak');
select throws_ok('select * from public.scan_rate', '42501', null, 'klien tidak bisa membaca scan_rate');

-- Storage
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('scans', '11111111-1111-1111-1111-111111111111/x.jpg', '11111111-1111-1111-1111-111111111111') $$,
  'A bisa mengunggah ke foldernya sendiri'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('scans', '22222222-2222-2222-2222-222222222222/x.jpg', '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'A tidak bisa mengunggah ke folder B'
);

-- ---------------------------------------------------------------- sebagai superuser: cek data B tetap utuh
reset role;
select is((select count(*)::int from public.scans where user_id = '22222222-2222-2222-2222-222222222222'), 1,
  'scan B tidak terhapus oleh A');
select is((select count(*)::int from public.fields where user_id = '22222222-2222-2222-2222-222222222222'), 1,
  'lahan B tidak terhapus oleh A');

-- ---------------------------------------------------------------- anon
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select * from public.scans', '42501', null, 'anon tidak bisa membaca scans');

-- ---------------------------------------------------------------- hapus akun A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select public.delete_my_account();
reset role;
select is(
  (select count(*)::int from public.scans where user_id = '11111111-1111-1111-1111-111111111111')
  + (select count(*)::int from public.fields where user_id = '11111111-1111-1111-1111-111111111111')
  + (select count(*)::int from public.chat_messages where user_id = '11111111-1111-1111-1111-111111111111')
  + (select count(*)::int from auth.users where id = '11111111-1111-1111-1111-111111111111'),
  0, 'hapus akun menghapus akun, lahan, scan, dan chat A'
);

select * from finish();
rollback;
