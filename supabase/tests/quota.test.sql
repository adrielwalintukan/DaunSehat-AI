-- consume_quota: atomik per akun per hari, tabel gemini_usage tertutup untuk klien.
begin;
select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select allowed from public.consume_quota(2)), true, 'pemakaian pertama diizinkan');
select is((select used from public.consume_quota(2)), 2, 'pemakaian kedua diizinkan, terpakai 2');
select is((select allowed from public.consume_quota(2)), false, 'pemakaian ketiga ditolak saat batas 2');
select is((select used from public.consume_quota(2)), 2, 'penolakan tidak menambah hitungan');
select ok(
  (select reset_at from public.consume_quota(2)) > now(),
  'waktu reset ada di masa depan'
);
select throws_ok('select * from public.consume_quota(0)', '22023', null, 'batas < 1 ditolak');
select throws_ok('select * from public.gemini_usage', '42501', null, 'pengguna tidak bisa membaca gemini_usage');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is((select allowed from public.consume_quota(2)), true, 'kuota dihitung per akun');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select * from public.consume_quota(2)', '42501', null, 'anon tidak bisa memanggil consume_quota');

reset role;
select is(
  (select count from public.gemini_usage where user_id = '11111111-1111-1111-1111-111111111111'),
  2,
  'tersimpan 2 pemakaian untuk akun pertama'
);

select * from finish();
rollback;
