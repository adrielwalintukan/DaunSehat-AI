# Security & Privacy

## 1. Data yang disimpan

| Data | Di mana | Kapan | Siapa bisa baca |
|---|---|---|---|
| Foto scan tamu | Hanya memori browser | Tidak disimpan | Pengguna sendiri |
| Antrean offline | IndexedDB di HP | Sampai tersinkron atau dihapus | Pengguna sendiri |
| Foto scan tersimpan (512 px) | Supabase Storage privat | Sampai dihapus | Pemilik (signed URL) |
| Hasil scan, lahan, chat | Supabase Postgres | Sampai dihapus | Pemilik (RLS) |
| Lokasi | Grid 0,05° di `scans`, hanya bila opt-in per scan | Sampai dihapus | Publik hanya dalam bentuk agregat ≥ 3 pengguna |
| Email, nama | Supabase Auth | Sampai akun dihapus | Pemilik |

**Koordinat GPS asli tidak pernah meninggalkan HP.** Browser membulatkannya ke grid sebelum dikirim.

## 2. Pihak ketiga

| Pihak | Data yang diterima |
|---|---|
| Google Gemini | Foto 512 px dan konteks scan, hanya untuk pengguna login yang menyimpan scan atau meminta insight/chat |
| Supabase | Semua data tersimpan di §1 |
| Hugging Face Hub | Hanya permintaan unduh model (alamat IP, seperti unduhan file biasa) |
| OpenFreeMap | Permintaan tile peta (alamat IP, area yang dilihat) |

Hal ini dijelaskan di halaman Privasi (`/privasi`, tautan di footer setiap halaman) dalam bahasa sehari-hari. Bila tabel di dokumen ini berubah, ubah juga `web/src/app/privasi/page.tsx`.

## 3. Ancaman & mitigasi

| Ancaman | Mitigasi |
|---|---|
| Secret bocor ke browser | Gemini key dan service role Supabase hanya di server; env divalidasi Zod dengan pemisahan `server`/`client`; `.env*` di `.gitignore` |
| Akses data pengguna lain | RLS di setiap tabel + pgTAP; Storage policy per `user_id`; Route Handler memakai klien Supabase dengan sesi pengguna, bukan service role, termasuk hapus akun (`delete_my_account()`, security definer, hanya untuk `auth.uid()`) |
| Hasil prediksi palsu dikirim langsung ke API | Hanya memengaruhi data pemilik sendiri; untuk peta: login wajib, validasi daun Gemini, rate limit, ambang ≥ 3 pengguna berbeda per sel |
| Re-identifikasi lokasi dari peta | Grid kasar, agregat tanpa `user_id`/waktu persis, ambang k-anonimitas ≥ 3, rentang 90 hari |
| Penyalahgunaan kuota Gemini | Kuota atomik per akun per hari, rate limit `/api/scans`, tamu tidak bisa memanggil Gemini |
| Upload berbahaya | Cek magic bytes JPEG, batas 300 KB, gambar dikodekan ulang di browser sebelum upload; path Storage dibuat server, bukan dari input klien |
| Prompt injection lewat chat | Instruksi sistem di sisi server, konteks dari DB bukan dari klien, guardrail topik, output dirender sebagai Markdown yang disanitasi |
| Model ditukar di tengah jalan | URL model memakai hash commit HF Hub; sha256 dicek di Worker sebelum dipakai |

## 4. Hapus data

- Hapus satu scan: baris + file Storage + chat-nya.
- Hapus lahan: scan tetap ada, `field_id` jadi null.
- Hapus akun (`/akun`, ketik HAPUS): semua file Storage pengguna dihapus dulu lewat Storage API dengan sesi pengguna, lalu `delete_my_account()` menghapus `auth.users` (cascade ke semua tabel). Service role tidak dipakai. IndexedDB lokal dibersihkan saat logout.
