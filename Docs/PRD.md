# PRD — DaunSehat AI

## 1. Masalah

Petani dan pekebun rumahan sering terlambat mengenali penyakit daun. Penyuluh pertanian (PPL) jumlahnya terbatas, dan sinyal internet di lahan sering lemah. Akibatnya penyakit menyebar, atau pestisida dipakai asal-asalan.

DaunSehat AI memberi "pendapat pertama" yang cepat dari foto daun, menjelaskan artinya dalam bahasa sehari-hari, dan tetap bisa dipakai tanpa internet. Tujuan proyek: **portofolio dengan biaya Rp0** (semua layanan di tier gratis), dengan kualitas setara produk sungguhan.

## 2. Pengguna

| Persona | Kebutuhan |
|---|---|
| Petani / pekebun | Tahu daunnya kenapa dan harus berbuat apa, dari HP, kadang tanpa sinyal |
| Penghobi tanaman rumahan | Sama, tetapi lebih sering online dan ingin bertanya lewat chat |
| Pengunjung portofolio (rekruter) | Mencoba cepat tanpa daftar akun, melihat kualitas teknis |

## 3. Cakupan

**MVP (M1 sampai M6):** 5 tanaman yang relevan di Indonesia (padi, jagung, tomat, kentang, cabai/paprika), sekitar 25 kelas. Daftar kandidat ada di [model-training.md §2](model-training.md#2-kelas).

**Di luar MVP:** komoditas lokal Sulut (kelapa, cengkeh, pala) yang perlu dataset buatan sendiri, deteksi hama (serangga), estimasi luas serangan, notifikasi wabah, aplikasi native.

## 4. Fitur

| ID | Fitur | Milestone |
|---|---|---|
| F1 | Ambil foto dari kamera atau galeri, crop persegi, kompres di browser | M2 |
| F2 | Klasifikasi di browser: 3 kelas teratas dengan persentase keyakinan | M2 |
| F3 | Heatmap CAM di atas foto, bisa dinyalakan/dimatikan | M2 |
| F4 | Kartu penyakit statis: nama Indonesia, gejala, penanganan singkat (dapat dipakai offline) | M2 |
| F5 | Gambar contoh "Coba contoh" untuk pengunjung tanpa daun | M2 |
| F6 | Validasi "apakah ini daun?" dengan Gemini sebelum hasil disimpan | M3 |
| F7 | Insight Gemini streaming: penjelasan, langkah penanganan, pencegahan | M3 |
| F8 | Chat penyuluh AI per scan | M3 |
| F9 | Akun (Google, email), lahan, riwayat scan per lahan, hapus data | M4 |
| F10 | Peta sebaran penyakit (opt-in, lokasi disamarkan, agregat) | M5 |
| F11 | PWA: bisa dipasang, scan offline, antrean sinkron saat online | M6 |
| F12 | Bahasa Indonesia (utama) dan Inggris, tema terang/gelap | M7 |

## 5. User stories

Kriteria penerimaan ditulis agar bisa diuji.

**US-1 Scan tanpa akun (F1 sampai F5).** Sebagai pengunjung, saya memotret daun dan melihat hasil tanpa login.
- Hasil (3 kelas teratas + heatmap) tampil ≤ 3 detik setelah model ter-cache, di HP kelas menengah.
- Bila keyakinan teratas < 50%, tampil status "Tidak yakin" dengan saran memotret ulang (satu daun, cahaya terang, latar polos), bukan nama penyakit.
- Foto tidak dikirim ke server mana pun pada alur ini.

**US-2 Insight & chat (F6 sampai F8).** Sebagai pengguna yang login, saya mendapat penjelasan dan bisa bertanya lanjutan.
- Gambar yang ditolak validasi daun tidak mendapat insight dan tidak disimpan; pengguna diberi tahu alasannya.
- Saran pestisida mengikuti guardrail di [ai-design.md §3](ai-design.md#3-guardrail).
- Kuota Gemini harian per akun ditegakkan di server (atomik); saat habis, tampil pesan dan waktu reset.

**US-3 Lahan & riwayat (F9).** Sebagai petani, saya mencatat scan per lahan untuk memantau perkembangan.
- Pengguna hanya bisa melihat dan mengubah datanya sendiri (diuji pgTAP).
- Hapus akun menghapus semua baris dan file di Storage milik pengguna.

**US-4 Peta sebaran (F10).** Sebagai pengguna, saya melihat penyakit apa yang sedang banyak di sekitar wilayah saya.
- Lokasi hanya dikirim bila pengguna mencentang "Bagikan ke peta" per scan.
- Yang tersimpan hanya koordinat yang dibulatkan ke grid sekitar 5 km; koordinat asli tidak pernah dikirim ke server.
- Satu sel peta hanya tampil bila berisi laporan dari ≥ 3 pengguna berbeda dalam 90 hari terakhir.

**US-5 Offline (F11).** Sebagai petani di lahan tanpa sinyal, saya tetap bisa scan.
- Setelah kunjungan pertama online, scan + kartu penyakit statis berjalan dalam mode pesawat.
- Scan offline yang ingin disimpan masuk antrean lokal dan tersinkron otomatis saat online dan login, tanpa duplikat.

## 6. Aturan bisnis

| Aturan | Nilai awal |
|---|---|
| Ambang "Tidak yakin" | Keyakinan teratas < 0,50 (kalibrasi M1 memberi 0,30; web tetap memakai 0,50) |
| Kuota Gemini (insight + pesan chat) | 20 per akun per hari, reset 00.00 WITA |
| Tamu | Scan di browser tanpa batas; insight dan chat butuh login |
| Ukuran foto yang disimpan | Sisi terpanjang 512 px, JPEG, ≤ 300 KB |
| Grid peta | 0,05° (sekitar 5,5 km) |
| Ambang tampil sel peta | ≥ 3 pengguna berbeda, 90 hari terakhir |

## 7. Kualitas model

Target dan cara ukur ada di [model-training.md §5](model-training.md#5-evaluasi-dan-target). Ringkasnya: akurasi di foto lab (PlantVillage) hampir selalu tinggi, jadi angka yang dipajang di aplikasi adalah **akurasi di foto lapangan** (PlantDoc dan foto uji sendiri), dan keterbatasannya ditulis terang di halaman "Tentang model".

## 8. Risiko

| Risiko | Mitigasi |
|---|---|
| Akurasi di foto lapangan jauh lebih rendah dari foto lab | Latih dengan campuran PlantDoc + augmentasi kuat, ukur terpisah, status "Tidak yakin", tampilkan 3 kelas teratas |
| Saran pestisida yang salah atau berbahaya | Guardrail prompt, utamakan PHT (pengendalian hama terpadu), tanpa dosis selain "ikuti label", arahkan ke PPL |
| Data peta dipalsukan | Hanya akun login, rate limit, validasi daun Gemini sebelum masuk peta, ambang ≥ 3 pengguna |
| Lokasi pengguna bocor | Pembulatan di browser, agregasi, ambang k-anonimitas (lihat [security-privacy.md](security-privacy.md)) |
| Model terlalu berat untuk HP murah | EfficientNet-B0 ONNX fp32 (16,6 MB, di-cache setelah unduhan pertama; int8 ditolak karena akurasi turun jauh), inferensi di Web Worker, fallback WASM bila WebGPU tidak ada |
| Lisensi dataset tidak mengizinkan | Cek lisensi tiap dataset di M1 sebelum dipakai, catat di model card |
