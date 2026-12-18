# Architecture

## 1. Gambaran

```mermaid
flowchart LR
  C[Colab: PyTorch + timm] -->|export ONNX| H[(HF Hub: model repo)]
  B[Browser / PWA] -->|unduh model, di-cache SW| H
  B -->|onnxruntime-web di Web Worker| B
  B -->|HTTPS| W[web: Route Handler Next.js]
  W -->|validasi daun, insight, chat| G[Gemini API]
  W -->|Auth, DB, Storage| S[(Supabase)]
```

- Inferensi berjalan **di browser**. Server tidak pernah menjalankan model.
- Browser tidak pernah memanggil Gemini langsung. Semua lewat Route Handler (BFF) yang memegang secret, memeriksa sesi, dan menegakkan kuota. Pola ini sama dengan DentaVision AI.
- Browser memanggil Supabase langsung hanya untuk Auth dan query yang dilindungi RLS; operasi yang butuh kuota atau validasi (simpan scan, insight, chat) lewat Route Handler.

## 2. Keputusan utama

| Keputusan | Alasan | Konsekuensi |
|---|---|---|
| Klasifikasi (bukan deteksi kotak) | Label klasifikasi sudah tersedia dalam jumlah besar; dataset dengan bounding box daun sakit kecil (pengalaman DentaVision: mAP50 0,33) | Satu foto = satu prediksi. Pengguna diminta memotret satu daun |
| Inferensi di browser, tanpa server Python | EfficientNet-B0 ONNX fp32 16,6 MB masih wajar untuk unduhan sekali lalu di-cache; offline jadi mungkin; tidak ada HF Space yang tidur (cold start); foto tidak keluar dari HP untuk dianalisis | Hasil prediksi datang dari klien, jadi tidak bisa dipercaya penuh oleh server (lihat §6 dan [security-privacy.md](security-privacy.md)) |
| CAM, bukan Grad-CAM | EfficientNet berakhir dengan global average pooling + satu layer linear. Untuk arsitektur ini Grad-CAM sama dengan CAM (beda skala saja), dan CAM tidak butuh gradien, jadi bisa dihitung di browser dari output ONNX | Model ONNX punya dua output: `logits` dan `features` |
| Supabase, Next.js, Gemini sama dengan DentaVision | Pola auth, RLS, kuota atomik, dan Route Handler Gemini bisa dipakai ulang | Satu bahasa (TypeScript) untuk semua logika aplikasi |
| Service worker ditulis tangan (`public/sw.js`) | Kebutuhannya kecil (cache app shell, model, kartu penyakit); plugin PWA untuk Next.js 16 + Turbopack masih perlu dicek kecocokannya | Strategi cache dikelola sendiri dan diuji manual di M6 |
| MapLibre GL + tile OpenFreeMap | Gratis, tanpa API key | Ketersediaan dan batas pemakaian OpenFreeMap perlu dicek ulang di M5 |

## 3. Struktur repo

```text
training/
  daunsehat_train.ipynb    notebook Colab: data → train → eval → export
  class_catalog.json       sumber kebenaran kelas (id, key, tanaman, nama ID/EN)
  README.md                cara menjalankan di Colab
web/
  public/sw.js             service worker
  public/manifest.webmanifest
  src/app/                 halaman & Route Handler (src/app/api/*)
  src/features/scan/       kamera, crop, worker inferensi, heatmap, kartu hasil
  src/features/insight/    insight streaming
  src/features/chat/
  src/features/fields/     lahan & riwayat
  src/features/map/        peta sebaran
  src/features/offline/    antrean IndexedDB + sinkronisasi
  src/lib/                 env (Zod), supabase, gemini, quota, grid, i18n
  messages/id.json, en.json
supabase/
  migrations/*.sql
  tests/*.test.sql         pgTAP
Docs/
.github/
```

`training/class_catalog.json` disalin ke `web/src/features/scan/class-catalog.json` lewat skrip, dan CI memeriksa keduanya identik, sehingga urutan kelas di model dan di web tidak bisa berbeda.

## 4. Inferensi di browser

### 4.1 Kontrak model

| | Nilai |
|---|---|
| Input `image` | `float32 [1, 3, 224, 224]`, RGB, dinormalisasi mean/std ImageNet |
| Output `logits` | `float32 [1, N]`, N = jumlah kelas di `class_catalog.json`, sudah dibagi suhu kalibrasi `T` (cukup di-softmax) |
| Output `features` | `float32 [1, C, 7, 7]`, peta fitur sebelum pooling (C = 1280 untuk EfficientNet-B0) |
| Bobot klasifier | `classifier.json`: matriks `[N, C]` + bias, dipakai untuk CAM |
| Metadata | `model_card.json`: versi, sha256, metrik, ambang "Tidak yakin" |

Versi model ditulis `effnetb0-fp32@<sha256-8>` dan disimpan bersama setiap scan.

### 4.2 Alur

1. Foto dari kamera/galeri → crop persegi dari tengah → resize 224 px di canvas (`web/src/features/scan/image.ts`). Crop manual oleh pengguna belum ada; ditambahkan bila foto lapangan sering meleset.
2. Web Worker (`inference.worker.ts`) memuat `model_card.json`, `classifier.json`, dan `model.onnx` sekali, menolak model yang sha256-nya tidak cocok dengan versi di model card, lalu menjalankan inferensi dengan `onnxruntime-web` (WASM satu thread; runtime-nya disalin ke `public/ort/` saat `npm install`, tanpa CDN). WebGPU dan multithread baru dicoba bila inferensi > 1 detik di HP.
3. Softmax → 3 kelas teratas. Bila teratas < max(ambang di model card, 0,50), status "Tidak yakin".
4. CAM kelas teratas = Σ_k w[c,k] · features[k] → ReLU → normalisasi 0 sampai 1 → pangkat 0,7 (supaya aktivasi sedang ikut terlihat) → upscale → colormap di canvas.
5. Kartu penyakit statis ditampilkan dari `class-catalog.json` (tersedia offline).
   Bila hasilnya penyakit (bukan "Tidak yakin" dan bukan kelas sehat), `lesions.ts` memperkirakan bercak dari warna piksel 224 px: coklat/jingga jenuh, di dalam area daun (cukup banyak hijau di sekitarnya), di dalam area CAM ≥ 0,15, dan tidak menyambung ke latar berwarna sama. Hasilnya mask bercak, jumlah bercak, dan perkiraan persen luas daun. Ini aturan citra, bukan model, dan selalu diberi label "perkiraan". Batasan yang diketahui: bercak abu-abu atau pucat dan foto kanopi (banyak daun) sering terlewat.
6. "Coba contoh" memakai foto Wikimedia Commons di `public/samples/` lewat alur yang sama (inferensi asli), lalu menampilkan label sebenarnya. Hero landing memakai hasil yang sudah dihitung `training/make_samples.py` (`samples.json`), dan halaman Tentang model membaca salinan `model_card.json` (`web/src/features/model/model-card.json`).

### 4.3 Hosting model

Model disimpan di model repo HF Hub publik dan diunduh dengan URL yang memuat hash commit (bukan `main`), sehingga versi yang dipakai web tetap. Hash commit dikunci di `inference.worker.ts` dan bisa ditimpa `NEXT_PUBLIC_MODEL_BASE_URL` (mis. `/model` untuk model sementara). Service worker menyimpannya di Cache Storage. File model tidak pernah di-commit ke repo ini.

## 5. Route Handler (`web/src/app/api`)

| Method | Path | Auth | Fungsi |
|---|---|---|---|
| `POST` | `/api/scans` | Wajib | Multipart: `id` (UUID dari klien), `photo` (JPEG ≤ 300 KB, magic bytes dicek), `result` (`top3`, `unsure`, `modelVersion`), `fieldId?`, `capturedAt`, `shareToMap`, `grid?`. Rate limit 30/jam (`consume_scan_rate`) → validasi daun Gemini → unggah Storage → baris `scans`. Idempoten: `id` yang sudah ada dibalas 200 tanpa memanggil Gemini lagi |
| `GET` | `/api/fields` | Wajib | Daftar lahan untuk pilihan "Simpan ke lahan" di halaman scan |
| `POST` | `/api/insight` | Wajib | JSON: `top3`, `unsure`, `photo` (data URL JPEG ≤ 300 KB, magic bytes dicek). Insight Gemini streaming (teks biasa) untuk scan yang **belum** disimpan, memakai kuota |
| `POST` | `/api/chat` | Wajib | JSON: `top3`, `unsure`, `messages` (≤ 20, pesan pengguna ≤ 1000 karakter, diakhiri pesan pengguna). Chat untuk scan yang belum disimpan, memakai kuota |
| `POST` | `/api/scans/:id/insight` | Wajib | Insight untuk scan tersimpan. Konteks dari baris `scans`, foto dari Storage, hasil disimpan di `chat_messages` (`kind = 'insight'`). Bila sudah ada, dikembalikan tanpa memakai kuota |
| `POST` | `/api/scans/:id/chat` | Wajib | JSON: `text`. Riwayat dibaca dari `chat_messages`, bukan dari klien; pertanyaan dan jawaban disimpan setelah jawaban lengkap |
| `GET` | `/api/map` | Publik | Agregat peta dari fungsi `disease_map()`, di-cache 10 menit |
| `DELETE` | `/api/account` | Wajib | Hapus semua file Storage pengguna (Storage API, sesi pengguna) lalu `delete_my_account()` (cascade). Tanpa service role |

Insight dan chat di M3 bekerja langsung dari hasil scan yang sedang tampil, tanpa scan tersimpan, jadi path-nya `/api/insight` dan `/api/chat`; riwayatnya hanya ada di browser. Sejak M4, scan yang disimpan memakai `/api/scans/:id/insight` dan `/api/scans/:id/chat`, yang membaca konteks dari DB dan menyimpan riwayat di `chat_messages`. Komponen `AiPanel` dipakai untuk keduanya.

Kelola lahan, pindah lahan, dan hapus satu scan memakai Server Action (`src/features/fields/actions.ts`) dengan sesi pengguna dan RLS, bukan Route Handler, karena hanya dipakai dari halaman `/lahan` dan `/riwayat/[id]`.

Tanpa `GEMINI_API_KEY` (pengembangan lokal), `/api/scans` melewati validasi daun dan tetap menyimpan scan; di production kunci wajib diisi. Validasi input M3 memakai fungsi biasa di `src/features/insight/request.ts` (dengan test), belum Zod. Header respons `X-Quota-Used`, `X-Quota-Limit`, `X-Quota-Reset`, `X-Prompt-Version` dipakai UI untuk sisa kuota.

Semua input divalidasi di server dengan fungsi parse biasa yang punya test (belum Zod, supaya tidak menambah dependensi). Error `/api/scans` dan `/api/account` memakai bentuk `{ "code": "...", "message": "..." }` seperti DentaVision; route M3 masih `{ "error": "..." }`.

### 5.1 Login (M3)

Dua cara masuk lewat `@supabase/ssr` dengan publishable key, tanpa kata sandi:

- **Email**: `signInWithOtp` mengirim email berisi kode angka dan tautan. Kode diketik di tab yang sama lalu ditukar dengan `verifyOtp({ type: "email" })` di Server Action; ini menghindari kegagalan PKCE saat tautan dibuka aplikasi email di browser lain. Tautan tetap berlaku sebagai cadangan.
- **Google**: `signInWithOAuth` (PKCE) dari Server Action. Tombol hanya tampil bila `GOOGLE_AUTH_ENABLED=true`, supaya tidak ada tombol rusak sebelum provider Google diaktifkan di Supabase.

Tautan email dan callback Google menuju `/auth/confirm`, yang menukar `code` (PKCE) atau `token_hash` menjadi sesi lalu kembali ke `/scan`. Sesi disimpan di cookie dan `src/proxy.ts` menyegarkannya di setiap request (tidak mengalihkan siapa pun; scan tetap terbuka untuk tamu), jadi pengguna hanya perlu masuk sekali per browser sampai menekan Keluar. Bila env Supabase kosong (mis. build CI), fitur akun disembunyikan.

## 6. Skema database

```sql
fields (
  id uuid pk default gen_random_uuid(), user_id uuid default auth.uid() fk auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  crop text not null check (crop in ('rice','corn','tomato','potato','pepper')),
  created_at timestamptz default now()
)

scans (
  id uuid pk,                         -- dibuat di klien, untuk idempotensi sinkron offline
  user_id uuid default auth.uid() fk auth.users on delete cascade,
  field_id uuid null fk fields on delete set null,   -- trigger: lahan harus milik user yang sama
  image_path text not null,           -- <user_id>/<id>.jpg (check constraint)
  class_key text not null,            -- dihitung server dari top3, bukan dari klien
  confidence real not null check (confidence between 0 and 1),
  unsure boolean not null,            -- ditegakkan ulang server: < 0,50 selalu true
  top3 jsonb not null,                -- 1 sampai 3 kandidat
  model_version text not null,
  crop_guess text null,               -- tebakan tanaman dari validasi daun Gemini
  share_to_map boolean not null default false,
  grid_lat numeric(5,2) null,         -- kelipatan 0,05 dan -11..6 (check constraint)
  grid_lng numeric(5,2) null,         -- kelipatan 0,05 dan 95..141 (check constraint)
  captured_at timestamptz not null,   -- waktu foto (bisa offline)
  created_at timestamptz default now(),
  check (share_to_map = (grid_lat is not null and grid_lng is not null))
)

chat_messages (
  id bigint identity pk, scan_id uuid fk scans on delete cascade,
  user_id uuid default auth.uid() fk auth.users on delete cascade,
  role text check (role in ('user','model')),
  kind text check (kind in ('insight','chat')),
  content text check (char_length(content) between 1 and 8000),
  prompt_version text null, created_at timestamptz
)

gemini_usage (user_id uuid, day date, count int, refunded int, primary key (user_id, day))
scan_rate    (user_id uuid, hour timestamptz, count int, primary key (user_id, hour))
```

- **RLS:** `fields`, `scans`, `chat_messages` hanya bisa dibaca/diubah pemiliknya. `gemini_usage` tidak bisa diakses klien; hanya fungsi `consume_quota(p_limit)` (security definer, atomik, memakai `auth.uid()`) dan `refund_quota()` yang menulisnya. Fungsi ini bisa dipanggil `authenticated` lewat RPC (advisor Supabase memberi WARN); itu disengaja karena pemanggil hanya bisa menghabiskan kuotanya sendiri. Migration: `supabase/migrations/20261118000000_gemini_quota.sql`, test: `supabase/tests/quota.test.sql`. `refund_quota()` (security definer, `auth.uid()`, hanya baris hari ini milik pemanggil, minimal 0, maksimal 3 refund per hari lewat kolom `refunded`) mengembalikan satu kuota saat jawaban Gemini gagal atau terputus; migration `20261216000000_refund_quota.sql`, test `supabase/tests/refund_quota.test.sql`.
- **M4** (migration `20261214000000_fields_scans.sql`, test `supabase/tests/scans.test.sql`): RLS per pemilik di `fields`, `scans`, `chat_messages`. Setelah tersimpan, kolom `scans` yang boleh diubah klien hanya `field_id` (grant kolom), dan `chat_messages` tidak bisa diubah. `scan_rate` tertutup untuk klien seperti `gemini_usage`; hanya `consume_scan_rate(p_limit)` yang menulisnya. `delete_my_account()` (security definer) menghapus `auth.users` milik `auth.uid()` sehingga hapus akun tidak butuh service role.
- **Server memeriksa ulang** grid: `grid_lat`/`grid_lng` harus kelipatan 0,05 dan berada dalam batas Indonesia; selain itu ditolak.
- **Peta (M5):** fungsi `disease_map()` (security definer, bisa dipanggil `anon`) mengembalikan `(grid_lat, grid_lng, class_key, reports, users)` hanya dari scan `share_to_map`, 90 hari terakhir, bukan "Tidak yakin" dan bukan kelas `*_healthy`. Ambang ≥ 3 `user_id` berbeda dipasang **per pasangan (sel, penyakit)**, lebih ketat dari "per sel", supaya satu laporan penyakit langka di sel yang ramai tidak ikut tampil. Tidak ada `user_id`, `scan_id`, atau waktu persis yang keluar. Migration `20261215000000_disease_map.sql`, test `supabase/tests/map.test.sql`.
- **Halaman `/peta`:** `GET /api/map` memanggil `disease_map()` dengan publishable key tanpa sesi lalu menggabungkan baris per sel (`src/features/map/map-data.ts`), `Cache-Control: s-maxage=600`. Peta MapLibre GL memuat gaya `positron` (atau `dark` saat tema gelap) dari OpenFreeMap; titik berukuran sesuai jumlah laporan. Bila belum ada sel, MapLibre tidak dimuat sama sekali dan kotak peta berisi pesan kosong. Di bawah peta selalu ada daftar teks 20 sel teratas, yang juga menjadi cadangan bila tile gagal dimuat.
- **Opt-in lokasi:** kotak "Bagikan ke peta sebaran" di panel Simpan. Lokasi baru diminta saat dicentang (`enableHighAccuracy: false`), langsung dibulatkan `snapToGrid()` di browser, dan hanya grid yang disimpan di state dan dikirim.
- **Storage:** bucket `scans` privat (≤ 300 KB, hanya `image/jpeg`), path `<user_id>/<scan_id>.jpg`, policy baca/unggah/hapus hanya pemilik (folder pertama = `auth.uid()`). Gambar ditampilkan lewat signed URL 10 menit.

## 7. Offline (M6)

- **Service worker** (`web/public/sw.js`, ditulis tangan, didaftarkan `OfflineSync` hanya di build production):
  - Saat install: menyimpan halaman `/`, `/scan`, `/tentang-model` dan semua `/_next/static/*` yang dirujuk HTML-nya. Regex pengambil aset mengecualikan `\` karena payload RSC di HTML menulis `\"/_next/...\"`; di `v1` hal ini membuat tiap aset terunduh dan tersimpan dua kali (`.../x.js/`). Nama cache memakai `VERSION` (sekarang `v2`); cache lama dihapus saat `activate`, kecuali cache `model`.
  - Halaman publik tersebut: `stale-while-revalidate`. Halaman lain: jaringan dulu, bila gagal tampil halaman "Tidak ada internet" dengan tautan ke Scan. Halaman pribadi (`/riwayat`, `/lahan`, `/akun`) tidak pernah disimpan di cache.
  - `/_next/static`, `/ort`, `/samples`, `/icons`: `cache-first` (nama berkas sudah memuat hash). Daftar "Coba contoh" menampilkan thumbnail 128 px (`/samples/thumb/`, sekitar 5 KB per foto); foto 512 px baru diunduh, lalu disimpan di cache, saat contoh itu dipilih. Akibatnya contoh yang belum pernah dipilih saat online tidak bisa dipakai offline.
  - Model (`model.onnx`, `classifier.json`, `model_card.json` dari `huggingface.co` atau `/model`): `cache-first` di cache `model`. URL memuat hash commit; saat berkas dengan nama sama dari commit lain disimpan, versi lama dihapus.
  - `/api/*`: tidak disentuh (network-only).
  - `/sw.js` dikirim dengan `Cache-Control: no-cache` (`next.config.ts`).
- **Model dihangatkan:** `useClassifier` meminta worker memuat model saat browser senggang (`requestIdleCallback`) setelah `/scan` dibuka, kecuali `navigator.connection.saveData`. Jadi "kunjungan pertama online" ke halaman scan sudah cukup untuk scan offline, walau belum memotret apa pun. Biayanya: model sekitar 16 MB terunduh walau pengguna tidak jadi memotret.
- **Antrean** (`src/features/offline/`, `idb-keyval`): `{ id, photo (Blob), prediction, fieldId, grid, capturedAt }`. Panel Simpan memasukkan scan ke antrean bila `navigator.onLine` false atau kiriman gagal karena jaringan. Daftar lahan terakhir disimpan di IndexedDB supaya lahan tetap bisa dipilih saat offline; panel Simpan hanya tampil offline bila cache itu ada (artinya pernah login di HP ini).
- **Sinkron** (`syncQueue`, diuji Vitest): dipicu saat halaman dibuka, event `online`, tab kembali terlihat, dan antrean berubah. Selama kiriman terakhir gagal karena jaringan, sinkron juga dicoba setiap 30 detik, karena `navigator.onLine` bisa tetap `true` walau internet putus (Wi-Fi tanpa internet, juga setelah navigasi saat DevTools Offline) sehingga event `online` tidak pernah datang. Item dikirim satu per satu dari foto terlama. 2xx (termasuk 200 duplikat) → dibuang; 400/422 → dibuang dengan pemberitahuan (mis. bukan daun); 401 → berhenti sampai pengguna masuk; 429, 5xx, atau jaringan putus → berhenti dan dicoba lagi nanti. `id` sama → server mengabaikan duplikat, sehingga sinkron aman diulang.
- **Keluar dan hapus akun** membersihkan kedua database IndexedDB (`daunsehat-queue`, `daunsehat-meta`).
- Insight dan chat tidak tersedia offline; tombolnya nonaktif dengan keterangan (`useOnline`).
- **Manifest:** `src/app/manifest.ts` (`start_url: /scan`, `display: standalone`), ikon di `public/icons/`.

## 8. Pengujian

| Lapisan | Alat | Yang diuji |
|---|---|---|
| Model | Notebook (sel evaluasi) | Akurasi, confusion matrix, akurasi lapangan, selisih ONNX vs PyTorch (top-1 harus sama pada set uji) |
| Web unit | Vitest | Softmax/top-3, CAM, pembulatan grid, antrean offline, validasi input (`request.ts`, `save-request.ts`) |
| Route Handler | Vitest + mock Gemini/Supabase | Kuota, idempotensi `/api/scans`, penolakan grid tidak valid |
| Database | pgTAP | RLS per tabel, `consume_quota` atomik, `disease_map` ambang ≥ 3 pengguna |
| E2E | Playwright | Scan contoh → hasil + heatmap; mode offline (context offline) |

CI (GitHub Actions): lint + typecheck + Vitest + build web, pgTAP Supabase, cek `class_catalog.json` identik.
