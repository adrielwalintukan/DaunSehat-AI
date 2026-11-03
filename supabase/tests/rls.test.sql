-- Penjaga aturan AGENTS.md §4: setiap tabel di schema public wajib RLS.
begin;
select plan(1);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and not c.relrowsecurity
  $$,
  'semua tabel di schema public memakai RLS'
);

select * from finish();
rollback;
