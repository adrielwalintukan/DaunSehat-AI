# Design System — "Buku Lapangan"

## 1. Konsep

DaunSehat AI terasa seperti **buku panduan lapangan milik penyuluh yang dicetak ulang untuk HP**: kertas oat yang hangat, tinta hijau tua, judul serif yang kokoh, foto daun asli di siang hari, dan satu warna hijau daun sebagai sinyal. Yang terasa "modern" adalah interaksinya: foto berubah menjadi hasil di depan mata, heatmap menyapu daun, dan angka keyakinan tersusun rapi seperti catatan di buku lapangan.

Dasar visualnya tema **Garden** dari skill Hallmark (genre editorial). Satu bagian sengaja diubah: Garden aslinya tanpa animasi, sedangkan pemilik repo meminta UI yang interaktif dan beranimasi. Aturannya ada di §6: gerak dipakai untuk **momen produk**, bukan hiasan.

Bukan arah ini: halaman *wellness* hijau-sage yang abu-abu, dashboard SaaS dengan gradien ungu-biru, atau aplikasi pertanian penuh ikon kartun.

## 2. Aturan anti-AI-slop (wajib)

Berlaku untuk setiap halaman dan komponen, tanpa pengecualian:

1. Semua warna dan font lewat token (§3). Tidak ada warna literal (`#hex`, `bg-green-600`) di komponen.
2. Tidak ada `transition: all`. Animasi hanya `transform` dan `opacity`, tidak pernah `width`, `height`, `top`, atau `left`.
3. Tidak ada satu kata miring di dalam judul tegak.
4. `overflow-x: clip` pada `html` dan `body`, bukan `hidden`, tidak pernah `100vw`.
5. Track grid berisi gambar memakai `minmax(0, 1fr)`; judul besar memakai `overflow-wrap: break-word; min-width: 0`.
6. Setiap elemen interaktif punya `:focus-visible` yang muncul seketika.
7. Setiap animasi punya fallback `prefers-reduced-motion: reduce`, dan konten tetap terlihat tanpa JavaScript.
8. Tidak ada angka, testimoni, logo mitra, atau jumlah pengguna karangan. Akurasi model hanya diambil dari `model_card.json`.
9. Tidak ada *eyebrow* (label kecil berhuruf kapital di atas judul), dan tidak ada label berhuruf kapital renggang. Label, caption, kepala tabel, tag, dan link nav memakai huruf body satu tingkat lebih kecil, huruf kalimat biasa.
10. Tidak ada deretan meta yang digabung titik tengah (`·`), panah yang menempel di teks link, atau titik status dekoratif.
11. Tidak ada gradien ungu-ke-biru, kartu di dalam kartu, emoji sebagai ikon, atau gambar jendela browser buatan.
12. Pada 1280 × 800, judul hero, satu kalimat, dan tombol utama terlihat tanpa scroll.
13. Sekitar 80 kata per layar. Hero hanya berisi judul, satu kalimat, dan tombolnya.
14. Kontainer dibatasi lebar dan berada di tengah; di 1920 px yang melebar adalah marginnya, bukan teks dan grid.
15. Tautan di dalam kalimat (`p`, `figcaption`, `dd`, `td`) selalu bergaris bawah, bukan hanya beda warna (WCAG 1.4.1). Aturannya ada di `@layer base` di `globals.css`, sehingga kelas `no-underline` tetap bisa menimpanya.

Sebelum PR UI dibuka, halaman diperiksa dengan `sloplint` milik Hallmark (`node <skill-dir>/scripts/sloplint.mjs --url http://localhost:3000/<route> --render`), dan setiap `FAIL` diperbaiki.

## 3. Token

Ditulis di `web/src/app/globals.css` sebagai CSS variable, lalu dipetakan ke Tailwind v4 lewat `@theme inline`, sehingga kelas seperti `bg-paper` dan `text-ink` memakai token yang sama.

```css
:root {
  /* Kertas dan tinta: setiap netral condong ke hijau atau oat, tidak pernah abu-abu murni */
  --color-paper: oklch(95.8% 0.024 90);
  --color-paper-2: oklch(92.6% 0.030 90);
  --color-paper-3: oklch(89% 0.034 90);
  --color-ink: oklch(23% 0.050 152);
  --color-ink-2: oklch(33% 0.048 150);
  --color-muted: oklch(46% 0.034 142);
  --color-rule: oklch(83% 0.024 112);
  --color-rule-2: oklch(68% 0.042 138);

  /* Satu sinyal: hijau daun (klorofil, hue 140) */
  --color-accent: oklch(46% 0.135 142);
  --color-accent-2: oklch(86% 0.075 128);
  --color-accent-ink: oklch(97% 0.015 95);
  --color-focus: oklch(46% 0.135 142);
  --tint-moss: oklch(46% 0.135 142 / 0.11);
  --tint-clay: oklch(54% 0.140 46 / 0.10);

  /* Status hasil (tambahan untuk produk ini) */
  --color-unsure: oklch(54% 0.140 46);   /* clay: "Tidak yakin" */
  --color-healthy: var(--color-accent);

  /* Heatmap: oat transparan → kuning jerami → clay → merah bata, kontras dengan daun hijau */
  --heat-0: oklch(95% 0.03 90 / 0);
  --heat-1: oklch(88% 0.14 95 / 0.55);
  --heat-2: oklch(68% 0.17 55 / 0.70);
  --heat-3: oklch(52% 0.19 30 / 0.80);

  --font-display: "Vollkorn", ui-serif, Georgia, serif;
  --font-body: "Hanken Grotesk", ui-sans-serif, system-ui, sans-serif;
  --font-caption: "Newsreader", ui-serif, Georgia, serif;

  --radius-card: 4px;
  --radius-pill: 999px;
  --rule-hair: 1px;

  --dur-short: 160ms;
  --dur-mid: 280ms;
  --dur-long: 520ms;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
}
```

Warna heatmap dibuat dari token di atas menjadi lookup table 256 warna di canvas, sehingga tema gelap (M7) cukup mengganti token.

## 4. Tipografi

| Peran | Font | Aturan |
|---|---|---|
| Judul | Vollkorn 600 | Satu bobot untuk semua judul, tidak pernah miring, huruf kalimat, line-height 1,04, tracking −0,012em |
| Body | Hanken Grotesk 400/500 | ≥ 16 px; di HP 17 px supaya terbaca di bawah matahari |
| Caption foto | Newsreader 400 | Ukuran label, warna `--color-muted`, satu fakta per baris, seperti label tanaman di persemaian |
| Label, meta, tanggal | Hanken Grotesk 500 | Satu tingkat lebih kecil, huruf kalimat, tanpa tracking |
| Angka keyakinan | Hanken Grotesk, `tabular-nums` | Supaya angka tidak bergoyang saat dianimasikan |
| Angka besar (statistik model) | Vollkorn 600, angka *old-style* | Hanya angka nyata dari `model_card.json` |

Font dimuat lewat `next/font/google` (tanpa tag `<link>`). Tidak ada font mono di UI.

## 5. Permukaan dan komponen

- **Kedalaman datar:** tanpa bayangan. Wadah berupa `--color-paper-2` atau tint, dipisah garis tipis 1 px `--color-rule`, bukan kotak berbingkai.
- **Radius:** 4 px untuk foto dan wadah, pill untuk tombol dan chip.
- **Tombol:** satu gaya tombol utama, yaitu pill hijau daun dengan teks `--color-accent-ink`, di samping pill bergaris `--color-rule-2`. Hijau daun menempati kurang dari 5% layar.
- **Band:** maksimal dua per halaman: tint moss, tint clay, atau tinta hijau tua dengan teks oat.
- **Kontrol:** setiap kontrol punya 8 state: default, hover, focus-visible, active, disabled, loading, error, success. Target sentuh ≥ 44 × 44 px.
- **Ikon:** satu set garis (Lucide, bawaan shadcn) dengan ketebalan 1,5 px, warna mengikuti teks. Tidak ada emoji.
- **shadcn/ui:** dipakai sebagai dasar perilaku dan aksesibilitas (Dialog, Sheet, Tabs, Toast), lalu gayanya diganti ke token di atas. Gaya bawaan shadcn (abu-abu zinc, bayangan) tidak dipakai.

### Komponen kunci

| Komponen | Isi dan perilaku |
|---|---|
| **Bingkai kamera** | Viewfinder persegi dengan sudut garis tipis dan petunjuk satu baris ("Satu daun, cahaya terang"). Tombol potret besar di jangkauan jempol, galeri di sampingnya |
| **Lembar hasil** | Foto di atas; di bawahnya nama penyakit (Vollkorn), tanaman dan keyakinan dalam bahasa ("kemungkinan besar"), lalu 3 kandidat sebagai baris bergaris tipis dengan bar keyakinan dan angka tabular |
| **Penggeser heatmap** | Garis vertikal yang bisa digeser di atas foto: kiri foto asli, kanan heatmap. Bisa disentuh, diseret, dan dioperasikan dengan panah keyboard (`role="slider"`) |
| **Penanda bercak** | Tombol "Heatmap" / "Bercak" di bawah foto. Mode Bercak mewarnai piksel bercak dengan `--heat-2` dan tepinya `--heat-3`, memudar masuk `--dur-mid`; caption menyebut jumlah bercak dan persen luas sebagai perkiraan |
| **Kartu penyakit** | Gejala dan penanganan singkat dari katalog, dengan caption Newsreader. Ditandai "tersedia offline" |
| **Status "Tidak yakin"** | Band tint clay, tanpa nama penyakit, berisi 3 tips memotret ulang dan tombol "Potret ulang" |
| **Chat penyuluh** | Gelembung datar tanpa bayangan: pesan pengguna rata kanan di `--color-paper-2`, jawaban rata kiri tanpa latar dengan garis tipis di kiri. Streaming per kata |
| **Peta** | MapLibre dengan gaya peta yang diredam (warna oat dan hijau sangat pucat), sel grid berwarna dari skala heatmap, legenda sebagai baris teks |
| **Riwayat lahan** | Daftar bergaris tipis per lahan; tiap scan berupa thumbnail 4 px radius, nama penyakit, dan tanggal |

## 6. Gerak

Prinsip: **gerak menjelaskan apa yang terjadi**, bukan menghias. Semua gerak memakai `transform` dan `opacity`, dibangun dengan Motion (`motion/react`, sama seperti DentaVision).

| Momen | Gerak | Durasi | Bila reduced motion |
|---|---|---|---|
| Foto diambil | Foto menyusut dari viewfinder ke posisinya di lembar hasil (shared layout) | `--dur-mid` | Langsung tampil |
| Model berjalan | Garis tipis hijau menyapu foto dari atas ke bawah sekali, berulang selama inferensi | `--dur-long` per sapuan | Teks "Menganalisis…" tanpa gerak |
| Hasil keluar | Heatmap memudar masuk dan membesar dari titik terpanas (`opacity` + `scale` 0,96 → 1, `transform-origin` di titik itu); bar keyakinan terisi berurutan, jeda 60 ms antar baris | `--dur-long` | Heatmap dan bar langsung tampil penuh |
| Angka keyakinan | Menghitung naik ke nilai akhir, angka tabular | `--dur-long` | Nilai akhir langsung |
| Penggeser heatmap | Mengikuti jari tanpa jeda, berhenti di posisi jari dilepas (tanpa snap) | — | Sama |
| Lembar & dialog | Naik dari bawah (Sheet) dengan pegas lembut | `--dur-mid` | Fade saja |
| Insight streaming | Kursor tipis di akhir teks, teks muncul per potongan | — | Sama (bukan animasi dekoratif) |
| Tombol & link | Pill menggelap satu tingkat; garis bawah link berubah hijau | `--dur-short` | Sama |
| Landing | Satu *reveal* saja: demo scan di hero yang berjalan sendiri satu kali saat terlihat | `--dur-long` | Gambar akhir statis |

Tidak ada parallax, efek mengetik pada judul, kursor kustom, atau elemen yang melayang tanpa alasan.

## 7. Halaman

**Landing (`/`):** bentuk *Field Guide*, hero *Stage*.
- **Hero:** judul ≤ 7 kata di kiri, satu kalimat, tombol "Coba scan" dan "Lihat contoh". Di kanan, **signature halaman**: demo scan yang bekerja. Foto daun tomat sakit, garis analisis menyapu, heatmap menyala, lalu hasil tersusun. Pengunjung bisa menggeser penggeser heatmap langsung di hero.
- Bagian berikutnya (6 sampai 8 bagian, ≤ 450 kata): cara kerja dengan tiga foto nyata dari alur scan (bukan ikon langkah 1-2-3), daftar tanaman dan penyakit sebagai daftar bergaris seperti indeks buku lapangan, offline di lahan (band tinta hijau, satu kalimat), peta sebaran (cuplikan peta nyata), keterbatasan model dengan angka dari `model_card.json`, lalu footer berisi kredit foto dan disclaimer.
- Versi sekarang (M2) memuat hero, cara kerja (daftar bergaris teks, belum tiga foto alur), daftar tanaman dan penyakit, keterbatasan model (band clay), dan footer. Bagian offline dan peta ditambahkan setelah fiturnya ada di M5/M6, supaya landing tidak menjanjikan fitur yang belum ada.
- Demo hero memakai hasil nyata model yang sudah dihitung untuk satu foto contoh (`samples.json`), sehingga landing tidak mengunduh model 16,6 MB.

**Layar aplikasi** (`/scan`, `/scan/[id]`, `/lahan`, `/peta`, `/chat`): mobile-first. Navigasi bawah di HP (Scan, Lahan, Peta, Akun) dan nav atas di desktop. Satu tugas per layar.

## 8. Gambar

- Foto daun nyata di siang hari, warna asli, tidak di-*boost*. Sumber: foto sendiri, dataset dengan lisensi yang mengizinkan, atau perpustakaan foto Hallmark sebagai pengganti sementara (dengan kredit di footer) sampai foto sendiri tersedia.
- Tidak ada ilustrasi gambar tangan, blob abstrak, atau ikon raksasa sebagai pengganti foto.
- Gambar contoh "Coba contoh" diambil dari set uji dengan lisensi yang jelas dan dicatat sumbernya.

## 9. Responsif dan aksesibilitas

- Mobile-first dari lebar 360 px; layout diuji di 360, 768, 1280, dan 1920.
- Kontras: body ≥ 7:1 (pemakaian di bawah matahari), teks besar dan kontrol ≥ 4,5:1.
- Semua alur bisa dijalankan dengan keyboard dan screen reader. Hasil scan diumumkan lewat `aria-live="polite"`.
- Heatmap selalu punya alternatif teks ("Area yang paling dicurigai: tepi kiri daun").

## 10. Tema gelap (M7)

Dasarnya tinta hijau tua (`--color-ink`) sebagai latar dan oat sebagai teks, dengan `--color-accent-2` (hijau pucat) menggantikan aksen. Hanya token yang diganti, komponen tidak.

Implementasi M7 (`web/src/app/globals.css`): blok `@media (prefers-color-scheme: dark)` mengganti token warna di `:root` dan memasang `color-scheme: dark`, jadi tema mengikuti setelan HP atau browser. Belum ada tombol pilih tema manual. Kontras teks dihitung dari nilai oklch: semua pasangan teks dan latar di tema gelap ≥ 7:1, misalnya `ink-2` di `paper` 12,7:1, `muted` di `paper-2` 7,3:1, dan `accent-ink` di `accent` 11:1. `--heat-*` sengaja tidak diganti karena ditumpuk di atas foto. Di luar token, ada dua penyesuaian: `themeColor` di `layout.tsx` punya varian gelap (`#0b1d10`), dan peta memakai gaya OpenFreeMap `dark` saat tema gelap aktif.
