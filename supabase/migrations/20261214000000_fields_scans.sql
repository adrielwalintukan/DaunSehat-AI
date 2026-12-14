-- M4: lahan, scan tersimpan, riwayat chat, foto di Storage, rate limit simpan scan, dan hapus akun.
-- Skema: Docs/architecture.md §6. Semua tabel hanya bisa dibaca/diubah pemiliknya (RLS).

-- ---------------------------------------------------------------------------
-- Lahan
-- ---------------------------------------------------------------------------
create table public.fields (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  crop text not null check (crop in ('rice', 'corn', 'tomato', 'potato', 'pepper')),
  created_at timestamptz not null default now()
);

create index fields_user_idx on public.fields (user_id, created_at desc);

alter table public.fields enable row level security;

create policy "fields: pemilik membaca" on public.fields
  for select to authenticated using (user_id = (select auth.uid()));
create policy "fields: pemilik menambah" on public.fields
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "fields: pemilik mengubah" on public.fields
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "fields: pemilik menghapus" on public.fields
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.fields from anon;

-- ---------------------------------------------------------------------------
-- Scan tersimpan
-- ---------------------------------------------------------------------------
create table public.scans (
  -- Dibuat di klien, supaya kirim ulang dari antrean offline tidak membuat duplikat.
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  field_id uuid null,
  image_path text not null,
  class_key text not null check (class_key ~ '^[a-z0-9_]{1,64}$'),
  confidence real not null check (confidence between 0 and 1),
  unsure boolean not null default false,
  top3 jsonb not null check (jsonb_typeof(top3) = 'array' and jsonb_array_length(top3) between 1 and 3),
  model_version text not null check (char_length(model_version) between 1 and 80),
  crop_guess text null check (char_length(crop_guess) <= 40),
  share_to_map boolean not null default false,
  -- Grid 0,05° di Indonesia (Docs/security-privacy.md). Koordinat asli tidak pernah dikirim.
  grid_lat numeric(5, 2) null check (grid_lat between -11.00 and 6.00 and mod(grid_lat * 100, 5) = 0),
  grid_lng numeric(5, 2) null check (grid_lng between 95.00 and 141.00 and mod(grid_lng * 100, 5) = 0),
  captured_at timestamptz not null check (captured_at <= now() + interval '1 day'),
  created_at timestamptz not null default now(),
  check (share_to_map = (grid_lat is not null and grid_lng is not null)),
  check (image_path = user_id::text || '/' || id::text || '.jpg'),
  -- Lahan harus milik pengguna yang sama; hapus lahan membuat field_id null (lihat trigger di bawah).
  foreign key (field_id) references public.fields (id) on delete set null
);

create index scans_user_idx on public.scans (user_id, captured_at desc);
create index scans_field_idx on public.scans (field_id, captured_at desc) where field_id is not null;
create index scans_map_idx on public.scans (created_at) where share_to_map;

alter table public.scans enable row level security;

create policy "scans: pemilik membaca" on public.scans
  for select to authenticated using (user_id = (select auth.uid()));
create policy "scans: pemilik menambah" on public.scans
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "scans: pemilik mengubah" on public.scans
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "scans: pemilik menghapus" on public.scans
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.scans from anon;
-- Hasil prediksi, path foto, dan lokasi tidak bisa diubah setelah tersimpan; yang boleh diubah hanya lahannya.
revoke update on table public.scans from authenticated;
grant update (field_id) on table public.scans to authenticated;

-- FK biasa tidak mencegah scan ditautkan ke lahan milik orang lain, jadi diperiksa di sini.
create function public.scans_check_field_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.field_id is not null and not exists (
    select 1 from public.fields f where f.id = new.field_id and f.user_id = new.user_id
  ) then
    raise exception 'lahan tidak ditemukan' using errcode = '23503';
  end if;
  return new;
end;
$$;

revoke all on function public.scans_check_field_owner() from public, anon, authenticated;

create trigger scans_check_field_owner
  before insert or update of field_id on public.scans
  for each row execute function public.scans_check_field_owner();

-- ---------------------------------------------------------------------------
-- Riwayat chat per scan
-- ---------------------------------------------------------------------------
create table public.chat_messages (
  id bigint generated always as identity primary key,
  scan_id uuid not null references public.scans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'model')),
  -- kind 'insight' = penjelasan pertama; 'chat' = tanya-jawab lanjutan.
  kind text not null default 'chat' check (kind in ('insight', 'chat')),
  content text not null check (char_length(content) between 1 and 8000),
  prompt_version text null,
  created_at timestamptz not null default now()
);

create index chat_messages_scan_idx on public.chat_messages (scan_id, id);

alter table public.chat_messages enable row level security;

create policy "chat: pemilik membaca" on public.chat_messages
  for select to authenticated using (user_id = (select auth.uid()));
create policy "chat: pemilik menambah ke scan miliknya" on public.chat_messages
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.scans s where s.id = scan_id and s.user_id = (select auth.uid()))
  );
create policy "chat: pemilik menghapus" on public.chat_messages
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.chat_messages from anon;
revoke update on table public.chat_messages from authenticated;

-- ---------------------------------------------------------------------------
-- Rate limit simpan scan: 30 per jam per akun (Docs/ai-design.md §4), karena validasi daun memanggil Gemini.
-- ---------------------------------------------------------------------------
create table public.scan_rate (
  user_id uuid not null references auth.users (id) on delete cascade,
  hour timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, hour)
);

alter table public.scan_rate enable row level security;
-- Sengaja tanpa policy: hanya consume_scan_rate() yang menulisnya.
revoke all on table public.scan_rate from anon, authenticated;

create function public.consume_scan_rate(p_limit integer)
returns table (allowed boolean, used integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  this_hour timestamptz := date_trunc('hour', now());
  n integer;
begin
  if uid is null then
    raise exception 'consume_scan_rate butuh pengguna yang login' using errcode = '28000';
  end if;
  if p_limit is null or p_limit < 1 then
    raise exception 'p_limit harus >= 1' using errcode = '22023';
  end if;

  insert into public.scan_rate as r (user_id, hour, count)
  values (uid, this_hour, 1)
  on conflict (user_id, hour) do update
    set count = r.count + 1
    where r.count < p_limit
  returning r.count into n;

  allowed := n is not null;
  if not allowed then
    select r.count into n from public.scan_rate r where r.user_id = uid and r.hour = this_hour;
  end if;
  used := n;
  reset_at := this_hour + interval '1 hour';
  return next;
end;
$$;

revoke all on function public.consume_scan_rate(integer) from public, anon;
grant execute on function public.consume_scan_rate(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: bucket privat "scans", path <user_id>/<scan_id>.jpg, hanya pemilik.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scans', 'scans', false, 300000, array['image/jpeg'])
on conflict (id) do nothing;

create policy "scans bucket: pemilik membaca" on storage.objects
  for select to authenticated
  using (bucket_id = 'scans' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "scans bucket: pemilik mengunggah" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'scans' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "scans bucket: pemilik menghapus" on storage.objects
  for delete to authenticated
  using (bucket_id = 'scans' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Hapus akun sendiri (US-3). File Storage dihapus lebih dulu oleh Route Handler lewat Storage API
-- dengan sesi pengguna; fungsi ini lalu menghapus auth.users, yang ber-cascade ke semua tabel di atas.
-- Dengan begitu service role tidak dibutuhkan sama sekali.
-- ---------------------------------------------------------------------------
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'delete_my_account butuh pengguna yang login' using errcode = '28000';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
