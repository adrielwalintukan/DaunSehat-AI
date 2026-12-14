# DaunSehat AI

Foto daun tanaman, lalu lihat apa yang dikenali AI: nama penyakit, tingkat keyakinan, heatmap bagian daun yang dicurigai, saran penanganan dalam bahasa sehari-hari, dan chat dengan "penyuluh AI". Bisa dipasang di HP dan tetap jalan tanpa internet.

> Hasil DaunSehat AI bukan diagnosis pasti. Untuk serangan berat atau pemakaian pestisida, konsultasikan ke penyuluh pertanian (PPL) setempat.

## Status

| Milestone | Status |
|---|---|
| M0 Fondasi (docs, repo, CI) | Selesai: dokumen desain, skeleton `web/` + `supabase/` + `training/`, CI 3 job (#1), design system "Buku Lapangan" |
| M1 Training model di Colab | Selesai (#4): model v1 dipakai web, top-1 uji lab 99,5%, PlantDoc 65,2% ([metrik](Docs/model-training.md#6-hasil-training-pertama)). Model v2 untuk foto lapangan dicoba dan ditolak ([§7](Docs/model-training.md#7-model-v2-untuk-foto-lapangan)) |
| M2 Web scan & hasil (inferensi di browser) | Berjalan (#8): halaman `/scan` dengan inferensi di Web Worker, top-3, "Tidak yakin", heatmap CAM + penggeser, kartu penyakit, landing dengan demo scan, "Coba contoh", halaman Tentang model. Memakai model asli dari HF Hub. Belum diuji di HP sungguhan |
| M3 Insight & chat penyuluh AI (Gemini) | Berjalan: login email (kode / tautan) dan Google + kuota Gemini per akun (RLS + pgTAP), penjelasan AI dan chat di hasil scan (prompt v2, eval 15/15) |
| M4 Akun & riwayat lahan | Berjalan: tabel `fields`/`scans`/`chat_messages` + Storage privat (RLS + pgTAP), simpan scan dengan validasi daun Gemini, halaman Lahan, Riwayat, detail scan dengan chat tersimpan, hapus akun |
| M5 Peta sebaran penyakit | Berjalan: opt-in "Bagikan ke peta" dengan grid 0,05° dibulatkan di browser, `disease_map()` (≥ 3 pengguna per sel dan penyakit, 90 hari, pgTAP), halaman `/peta` MapLibre + daftar teks. Tile OpenFreeMap belum dicek di browser sungguhan |
| M6 PWA & offline | Berjalan: manifest + ikon, `public/sw.js` (halaman scan, aset, dan model di-cache), model dihangatkan saat `/scan` dibuka, antrean IndexedDB + sinkron otomatis tanpa duplikat. Diuji di Chromium dengan mode offline, belum di HP sungguhan |
| M7 Polish & deploy (opsional) | Berjalan: halaman `/privasi` (ringkasan Docs/security-privacy.md). Belum: i18n ID/EN, tema gelap, audit Lighthouse/a11y. Deploy menunggu keputusan pemilik |

Detail per milestone: [Docs/roadmap.md](Docs/roadmap.md).

## Cara kerja

```text
Colab (PyTorch + timm) ──export ONNX──> HF Hub (model repo publik)
                                              │ diunduh & di-cache service worker
Browser (Next.js PWA) ── onnxruntime-web: klasifikasi + heatmap CAM di HP pengguna
        │
        └─ Route Handler Next.js ──> Gemini (validasi daun, insight, chat)
                                └──> Supabase (Auth, DB + RLS, Storage, peta agregat)
```

Beda utama dengan DentaVision AI: **tidak ada server inferensi Python.** Model klasifikasi cukup kecil untuk dijalankan di browser, jadi scan tetap jalan offline dan foto tidak perlu dikirim ke server untuk dianalisis. Alasannya ada di [Docs/architecture.md](Docs/architecture.md#2-keputusan-utama).

| Bagian | Stack |
|---|---|
| `training/` | Notebook Google Colab: PyTorch, timm (EfficientNet-B0), export ONNX |
| `web/` | Next.js 16 (App Router), TypeScript strict, Tailwind v4, shadcn/ui, onnxruntime-web (Web Worker), MapLibre GL |
| `supabase/` | Postgres + RLS, Auth (Google, email), Storage privat, pgTAP |
| AI teks | Gemini lewat Route Handler (model sama dengan DentaVision, lihat [Docs/ai-design.md](Docs/ai-design.md)) |

## Dokumen

| Dokumen | Isi |
|---|---|
| [AGENTS.md](AGENTS.md) | Panduan kerja agent (Claude Code, Codex) |
| [Docs/PRD.md](Docs/PRD.md) | Masalah, pengguna, fitur F1 sampai F12, user stories, aturan bisnis, risiko |
| [Docs/architecture.md](Docs/architecture.md) | Keputusan utama, struktur repo, alur data, skema DB, RLS, offline, testing |
| [Docs/model-training.md](Docs/model-training.md) | Dataset, kelas, pipeline Colab, metrik target, export ONNX |
| [Docs/ai-design.md](Docs/ai-design.md) | Prompt Gemini, guardrail pestisida, kuota |
| [Docs/design-system.md](Docs/design-system.md) | Konsep "Buku Lapangan", aturan anti-AI-slop, token, tipografi, komponen, gerak, halaman |
| [Docs/security-privacy.md](Docs/security-privacy.md) | Data yang disimpan, privasi lokasi, ancaman & mitigasi |
| [Docs/roadmap.md](Docs/roadmap.md) | Milestone M0 sampai M7, keputusan yang masih terbuka |

## Menjalankan di komputer sendiri

Perintah untuk **Windows PowerShell**, dari folder root proyek. Prasyarat: Git dan Node.js 22 (sama dengan CI). Test database (pgTAP) butuh Docker + Supabase CLI; tanpa keduanya, test itu cukup dijalankan di CI.

```powershell
cd web
npm ci
npm run dev
```

`npm ci` juga menyalin runtime WASM onnxruntime ke `web/public/ort/`. Halaman `/scan` memuat model asli (16,6 MB) dari HF Hub pada scan pertama dan memakainya ulang selama halaman terbuka. Service worker (cache offline) hanya aktif di build production: `npm run build` lalu `npm start`.

Untuk bekerja tanpa internet, buat **model sementara berbobot acak** di `web/public/model/` (hasilnya tidak bermakna) lalu isi `NEXT_PUBLIC_MODEL_BASE_URL=/model` di `web/.env.local`. Butuh venv training ([training/README.md](training/README.md)):

```powershell
cd training
$env:PYTHONIOENCODING = "utf-8"
..\.venv\Scripts\python export_placeholder.py
```

Login (opsional untuk scan, wajib untuk fitur AI) memakai project Supabase cloud. Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` di `web/.env.local` (lihat `web/.env.example`), lalu di dashboard Supabase tambahkan `http://localhost:3000/**` di Authentication → URL Configuration → Redirect URLs.

Supaya email berisi kode masuk (bukan hanya tautan), di Authentication → Email Templates ubah template **Magic Link** dan **Confirm signup** agar memuat `{{ .Token }}`, misalnya `<p>Kode masuk: <strong>{{ .Token }}</strong></p>` di atas tautan `{{ .ConfirmationURL }}`.

Masuk dengan Google (opsional):

1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID (Web application). Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Supabase → Authentication → Sign In / Providers → Google: aktifkan, isi Client ID dan Client Secret.
3. Isi `GOOGLE_AUTH_ENABLED=true` di `web/.env.local` (dan di env hosting), lalu jalankan ulang `npm run dev`.

Tabel, RLS, bucket Storage `scans`, dan fungsi peta ada di `supabase/migrations/`. Terapkan ke project cloud sekali setiap ada migration baru (butuh Supabase CLI yang sudah `supabase link`):

```powershell
supabase db push
```

Penjelasan dan chat AI butuh `GEMINI_API_KEY` di `web/.env.local` (hanya dibaca server). `GEMINI_MODEL` opsional, bawaannya `gemini-3.5-flash-lite`.

Pemeriksaan yang sama dengan CI:

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```
