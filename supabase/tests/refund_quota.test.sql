-- refund_quota: hanya baris milik pemanggil, tidak pernah di bawah 0, anon ditolak.
begin;
select plan(5);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
do $$ begin perform public.consume_quota(20); perform public.consume_quota(20); end $$;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
do $$ begin perform public.consume_quota(20); end $$;
select lives_ok('select public.refund_quota()', 'pengguna bisa mengembalikan kuotanya');
select is((select used from public.consume_quota(20)), 1, 'kuota yang dikembalikan bisa dipakai lagi');
do $$ begin perform public.refund_quota(); perform public.refund_quota(); perform public.refund_quota(); end $$;

reset role;
select is(
  (select count from public.gemini_usage where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'hitungan tidak pernah di bawah 0'
);
select is(
  (select count from public.gemini_usage where user_id = '22222222-2222-2222-2222-222222222222'),
  2,
  'baris akun lain tidak berubah'
);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select public.refund_quota()', '42501', null, 'anon tidak bisa memanggil refund_quota');

select * from finish();
rollback;
