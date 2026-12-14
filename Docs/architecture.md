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
| `POST` | `/api/scans` | Wajib | Multipart: foto 512 px + hasil prediksi + `field_id?` + `share_to_map` + `grid?`. Validasi daun dengan Gemini → simpan Storage + baris `scans`. Idempoten berdasarkan `id` (UUID dari klien) |
| `POST` | `/api/insight` | Wajib | JSON: `top3`, `unsure`, `photo` (data URL JPEG ≤ 300 KB, magic bytes dicek). Insight Gemini streaming (teks biasa), memakai kuota |
| `POST` | `/api/chat` | Wajib | JSON: `top3`, `unsure`, `messages` (≤ 20, pesan pengguna ≤ 1000 karakter, diakhiri pesan pengguna). Satu jawaban chat streaming, memakai kuota |
| `GET` | `/api/map` | Publik | Agregat peta dari fungsi `disease_map()`, di-cache 10 menit |
| `DELETE` | `/api/account` | Wajib | Hapus file Storage lalu akun (cascade) |

Insight dan chat di M3 bekerja langsung dari hasil scan yang sedang tampil, tanpa scan tersimpan, jadi path-nya `/api/insight` dan `/api/chat` (bukan `/api/scans/:id/...`). Riwayat chat hanya ada di browser sampai M4 menambah tabel `chat_messages`. Validasi input M3 memakai fungsi biasa di `src/features/insight/request.ts` (dengan test), belum Zod. Header respons `X-Quota-Used`, `X-Quota-Limit`, `X-Quota-Reset`, `X-Prompt-Version` dipakai UI untuk sisa kuota.

Semua input divalidasi Zod. Error memakai bentuk `{ "code": "...", "message": "..." }` seperti DentaVision.

### 5.1 Login (M3)

Dua cara masuk lewat `@supabase/ssr` dengan publishable key, tanpa kata sandi:

- **Email**: `signInWithOtp` mengirim email berisi kode angka dan tautan. Kode diketik di tab yang sama lalu ditukar dengan `verifyOtp({ type: "email" })` di Server Action; ini menghindari kegagalan PKCE saat tautan dibuka aplikasi email di browser lain. Tautan tetap berlaku sebagai cadangan.
- **Google**: `signInWithOAuth` (PKCE) dari Server Action. Tombol hanya tampil bila `GOOGLE_AUTH_ENABLED=true`, supaya tidak ada tombol rusak sebelum provider Google diaktifkan di Supabase.

Tautan email dan callback Google menuju `/auth/confirm`, yang menukar `code` (PKCE) atau `token_hash` menjadi sesi lalu kembali ke `/scan`. Sesi disimpan di cookie dan `src/proxy.ts` menyegarkannya di setiap request (tidak mengalihkan siapa pun; scan tetap terbuka untuk tamu), jadi pengguna hanya perlu masuk sekali per browser sampai menekan Keluar. Bila env Supabase kosong (mis. build CI), fitur akun disembunyikan.

## 6. Skema database

```sql
fields (
  id uuid pk, user_id uuid fk auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  crop text not null,                 -- key tanaman dari class catalog
  created_at timestamptz default now()
)

scans (
  id uuid pk,                         -- dibuat di klien, untuk idempotensi sinkron offline
  user_id uuid fk auth.users on delete cascade,
  field_id uuid null fk fields on delete set null,
  image_path text not null,           -- scans/<user_id>/<id>.jpg
  class_key text not null,
  confidence real not null check (confidence between 0 and 1),
  top3 jsonb not null,
  model_version text not null,
  share_to_map boolean not null default false,
  grid_lat numeric(5,2) null,         -- sudah dibulatkan ke grid 0,05°
  grid_lng numeric(5,2) null,
  captured_at timestamptz not null,   -- waktu foto (bisa offline)
  created_at timestamptz default now(),
  check (share_to_map = (grid_lat is not null and grid_lng is not null))
)

chat_messages (
  id bigint identity pk, scan_id uuid fk scans on delete cascade,
  user_id uuid fk auth.users on delete cascade,
  role text check (role in ('user','model')), content text, created_at timestamptz
)

gemini_usage (user_id uuid, day date, count int, primary key (user_id, day))
```

- **RLS:** `fields`, `scans`, `chat_messages` hanya bisa dibaca/diubah pemiliknya. `gemini_usage` tidak bisa diakses klien; hanya fungsi `consume_quota(p_limit)` (security definer, atomik, memakai `auth.uid()`) yang menulisnya. Fungsi ini bisa dipanggil `authenticated` lewat RPC (advisor Supabase memberi WARN); itu disengaja karena pemanggil hanya bisa menghabiskan kuotanya sendiri. Migration: `supabase/migrations/20261118000000_gemini_quota.sql`, test: `supabase/tests/quota.test.sql`.
- **Server memeriksa ulang** grid: `grid_lat`/`grid_lng` harus kelipatan 0,05 dan berada dalam batas Indonesia; selain itu ditolak.
- **Peta:** fungsi `disease_map()` (security definer) mengembalikan `(grid_lat, grid_lng, class_key, reports)` hanya dari scan `share_to_map`, 90 hari terakhir, dan sel dengan ≥ 3 `user_id` berbeda. Tidak ada `user_id`, `scan_id`, atau waktu persis yang keluar.
- **Storage:** bucket `scans` privat, path `<user_id>/<scan_id>.jpg`, policy hanya pemilik. Gambar ditampilkan lewat signed URL berumur pendek.

## 7. Offline (M6)

- Service worker: app shell dan halaman scan `stale-while-revalidate`; model dan `class-catalog.json` `cache-first` dengan kunci versi; Route Handler `network-only`.
- Scan offline yang ingin disimpan masuk IndexedDB (`idb-keyval`): `{ id, imageBlob, result, fieldId, shareToMap, grid, capturedAt }`.
- Saat `online` dan sesi ada, antrean dikirim satu per satu ke `/api/scans`. `id` sama → server mengabaikan duplikat, sehingga sinkron aman diulang. Item yang ditolak validasi daun dihapus dari antrean dengan pemberitahuan.
- Insight dan chat tidak tersedia offline; tombolnya nonaktif dengan keterangan.

## 8. Pengujian

| Lapisan | Alat | Yang diuji |
|---|---|---|
| Model | Notebook (sel evaluasi) | Akurasi, confusion matrix, akurasi lapangan, selisih ONNX vs PyTorch (top-1 harus sama pada set uji) |
| Web unit | Vitest | Softmax/top-3, CAM, pembulatan grid, antrean offline, skema Zod |
| Route Handler | Vitest + mock Gemini/Supabase | Kuota, idempotensi `/api/scans`, penolakan grid tidak valid |
| Database | pgTAP | RLS per tabel, `consume_quota` atomik, `disease_map` ambang ≥ 3 pengguna |
| E2E | Playwright | Scan contoh → hasil + heatmap; mode offline (context offline) |

CI (GitHub Actions): lint + typecheck + Vitest + build web, pgTAP Supabase, cek `class_catalog.json` identik.
