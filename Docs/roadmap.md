# Roadmap

Setiap milestone dikerjakan lewat Issue + PR ke `development`, seperti DentaVision AI. Satu milestone selesai bila Definition of Done di [AGENTS.md](../AGENTS.md#5-definition-of-done) terpenuhi.

| Milestone | Isi | Selesai bila |
|---|---|---|
| **M0 Fondasi** | Docs, repo GitHub, branch `main` + `development`, template PR, skeleton `web/` + `supabase/` + `training/`, CI | CI hijau pada skeleton |
| **M1 Model** | Pilih dataset padi, cek lisensi, notebook Colab lengkap, `class_catalog.json` final, export ONNX int8, unggah HF Hub, `model_card.json` | Metrik di [model-training.md §5](model-training.md#5-evaluasi-dan-target) tercatat (target tercapai atau dijelaskan) |
| **M2 Scan** | Kamera/galeri + crop, Worker onnxruntime-web, top-3, heatmap CAM, kartu penyakit, "Coba contoh", halaman Tentang model | US-1 lulus di HP sungguhan |
| **M3 Gemini** | Validasi daun, insight streaming, chat penyuluh AI, kuota | US-2 lulus, eval prompt §5 dicatat |
| **M4 Akun & lahan** | Auth Google + email, tabel + RLS + pgTAP, simpan scan, lahan, riwayat, hapus data | US-3 lulus |
| **M5 Peta** | Opt-in lokasi + grid, `disease_map()`, halaman peta MapLibre | US-4 lulus |
| **M6 PWA & offline** | Manifest, `sw.js`, cache model, antrean IndexedDB + sinkron | US-5 lulus dalam mode pesawat |
| **M7 Polish & deploy** | i18n ID/EN, tema, audit a11y/kontras/performa, landing, Privasi. Deploy (Vercel + Supabase) **hanya bila pemilik memutuskan** | Lighthouse PWA/a11y lulus; deploy opsional |

## Keputusan yang masih terbuka

| Keputusan | Kapan diputuskan |
|---|---|
| Dataset padi yang dipakai dan kelas padi final | M1, setelah cek lisensi dan kualitas data |
| Target akurasi lapangan final | M1, setelah training pertama |
| EfficientNet-B0 atau MobileNetV3 (bila B0 > 1 detik di HP) | M2, setelah uji di HP sungguhan |
| Arah desain visual (design system) | Awal M2 |
| Nama produk final (sementara "DaunSehat AI") | Sebelum M7 |
| Deploy production | M7, keputusan pemilik |
