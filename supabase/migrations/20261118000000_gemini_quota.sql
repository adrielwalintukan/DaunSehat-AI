-- Kuota Gemini per akun per hari (Docs/ai-design.md §4, Docs/PRD.md: 20 per hari, reset 00.00 WITA).
-- Klien tidak pernah membaca atau menulis tabel ini; hanya consume_quota() yang menulisnya.

create table public.gemini_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);

alter table public.gemini_usage enable row level security;
-- Sengaja tanpa policy: anon dan authenticated tidak punya akses langsung.
revoke all on table public.gemini_usage from anon, authenticated;

-- Tambah satu pemakaian untuk pengguna yang sedang login bila belum mencapai batas, secara atomik.
-- Dipanggil Route Handler dengan sesi pengguna sebelum setiap insight dan pesan chat.
create function public.consume_quota(p_limit integer)
returns table (allowed boolean, used integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Asia/Makassar')::date;
  n integer;
begin
  if uid is null then
    raise exception 'consume_quota butuh pengguna yang login' using errcode = '28000';
  end if;
  if p_limit is null or p_limit < 1 then
    raise exception 'p_limit harus >= 1' using errcode = '22023';
  end if;

  insert into public.gemini_usage as g (user_id, day, count)
  values (uid, today, 1)
  on conflict (user_id, day) do update
    set count = g.count + 1
    where g.count < p_limit
  returning g.count into n;

  allowed := n is not null;
  if not allowed then
    select g.count into n from public.gemini_usage g where g.user_id = uid and g.day = today;
  end if;
  used := n;
  reset_at := (today + 1)::timestamp at time zone 'Asia/Makassar';
  return next;
end;
$$;

revoke all on function public.consume_quota(integer) from public, anon;
grant execute on function public.consume_quota(integer) to authenticated;
