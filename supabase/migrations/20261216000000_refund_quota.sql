-- Kembalikan satu kuota Gemini bila jawaban gagal atau terputus (Docs/ai-design.md §4).
-- Hanya mengubah baris milik pemanggil (auth.uid()) untuk hari ini, tidak pernah di bawah 0.

create function public.refund_quota()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'refund_quota butuh pengguna yang login' using errcode = '28000';
  end if;

  update public.gemini_usage g
    set count = greatest(g.count - 1, 0)
    where g.user_id = uid and g.day = (now() at time zone 'Asia/Makassar')::date;
end;
$$;

revoke all on function public.refund_quota() from public, anon;
grant execute on function public.refund_quota() to authenticated;
