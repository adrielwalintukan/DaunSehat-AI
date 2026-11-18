# Model & Training

## 1. Dataset

| Dataset | Isi | Dipakai untuk | Lisensi |
|---|---|---|---|
| [PlantVillage](https://github.com/spMohanty/PlantVillage-Dataset) (`raw/color`) | Sekitar 54 ribu foto daun berlatar polos, 38 kelas, 14 tanaman | Data latih utama jagung, tomat, kentang, paprika | CC BY-SA 3.0 menurut makalah Hughes & Salathé; repo GitHub-nya tidak memuat berkas lisensi |
| [PlantDoc](https://github.com/pratikkayal/PlantDoc-Dataset) | 2.598 foto lapangan (seluruh foto, bukan crop), sudah dibagi `train/` dan `test/` | `train/` ikut latih, `test/` jadi **set uji lapangan** | CC BY 4.0 |
| [Rice Leaf Disease Image Samples](https://data.mendeley.com/datasets/fwcj7stb8r/2) (Sethy dkk.) | 5.932 foto: hawar daun bakteri, blas, bercak coklat, tungro | Kelas penyakit padi | CC BY 4.0 |
| [RiceLeafDisease-BD5](https://data.mendeley.com/datasets/sjkptpgv79/1) | 2.545 foto lapangan dari HP (Bangladesh, 2024) | Blas, tungro, dan **satu-satunya sumber padi sehat**; split test-nya masuk set uji lapangan. Kelas *narrow brown spot* dan *sheath blight* tidak dipakai | CC BY 4.0 |
| Foto uji sendiri | 10 sampai 20 foto per tanaman, diambil dengan HP | Uji akhir yang jujur, tidak pernah dipakai untuk latih | Milik sendiri |

**Lisensi model.** Makalah PlantVillage menyatakan model yang dilatih dengan datanya ikut berlisensi CC BY-SA 3.0, jadi model di HF Hub dirilis dengan **CC BY-SA 3.0** beserta atribusi keempat dataset (`model_card.json`). Kode di repo ini tidak terpengaruh.

**Risiko bias sumber.** Padi sehat hanya berasal dari BD5, sedangkan dua penyakit padi hanya dari Sethy. Model bisa belajar "gaya foto" sebuah dataset alih-alih penyakitnya. Notebook karena itu melaporkan akurasi **per sumber**; selisih besar antar sumber adalah tanda bahaya.

Tanaman subtropis di PlantVillage (apel, anggur, ceri, persik, stroberi, blueberry, raspberry) **tidak dipakai** karena jarang di Indonesia dan hanya menambah kelas yang membingungkan.

## 2. Kelas

24 kelas, ditetapkan di M1 dan dicatat di `training/class_catalog.json` (urutannya = urutan output model). Pemetaan nama folder tiap dataset ke `key` ada di `training/daunsehat_train/sources.py`.

| Tanaman | Kelas | Sumber |
|---|---|---|
| Padi | Hawar daun bakteri, blas, bercak coklat, tungro, sehat | Sethy dkk. + BD5 |
| Jagung | Bercak daun abu-abu, karat daun, hawar daun utara, sehat | PlantVillage + PlantDoc |
| Tomat | Bercak bakteri, hawar awal, hawar daun, jamur daun, bercak septoria, tungau laba-laba, bercak target, virus keriting kuning (TYLCV), virus mosaik, sehat | PlantVillage + PlantDoc |
| Kentang | Hawar awal, hawar daun, sehat | PlantVillage + PlantDoc |
| Cabai/paprika | Bercak bakteri, sehat | PlantVillage + PlantDoc |

Format `class_catalog.json`:

```json
[
  {
    "id": 0,
    "key": "tomato_late_blight",
    "crop": "tomato",
    "name": { "id": "Hawar daun tomat", "en": "Tomato late blight" },
    "pathogen": "Phytophthora infestans",
    "symptoms": { "id": "...", "en": "..." },
    "action": { "id": "...", "en": "..." }
  }
]
```

`symptoms` dan `action` adalah teks offline (1 sampai 2 kalimat). Draf saat ini ditulis dari pengetahuan umum fitopatologi dan **belum ditinjau**; setiap kelas bertanda `"reviewed": false` sampai pemilik repo mencocokkannya dengan sumber resmi (Kementan/BRIN, panduan ekstensi universitas). Peninjauan wajib selesai sebelum M2 ditutup.

## 3. Pipeline Colab

Notebook `training/daunsehat_train.ipynb`, runtime GPU T4 gratis. Logikanya ada di paket `training/daunsehat_train/` (diuji pytest di CI tanpa dataset); notebook hanya memanggilnya. Dataset diunduh ke disk Colab; checkpoint disimpan ke Google Drive supaya tidak hilang saat sesi putus.

1. **Data:** PlantVillage dan PlantDoc di-clone dari GitHub; dua arsip padi diunduh manual dari Mendeley ke Drive. Folder dipetakan ke `key` lewat `sources.py`; folder yang tidak dikenal dilaporkan, dan notebook berhenti bila ada kelas tanpa data latih.
2. **Split:** PlantDoc memakai split bawaannya (`test/` = set uji lapangan). Sumber lain 80/10/10 per kelas dengan seed tetap; test BD5 masuk set uji lapangan, test PlantVillage dan Sethy masuk set uji lab. Duplikat dikenali dengan average hash 8×8 yang tahan rotasi 90° dan flip (nilai terkecil dari 8 orientasi gambar asli), dan dibuang di dua tahap: **di dalam tiap sumber sebelum split** (dataset Sethy berisi banyak salinan hasil augmentasi; saat dicoba di Colab, sekitar 950 gambar uji/val padi identik dengan gambar latih), lalu gambar val/test yang sama dengan gambar latih dari sumber mana pun. Salinan hasil crop, zoom, atau ubah warna tidak tertangkap.
3. **Augmentasi:** v1: RandomResizedCrop (skala 0,5 sampai 1), flip horizontal dan vertikal, rotasi 25°, color jitter, blur. v2 menambah penggantian latar PlantVillage, crop lebih kecil, perspektif, dan kompresi JPEG (§7).
4. **Model:** `timm` `efficientnet_b0` pretrained ImageNet, input 224 px.
5. **Latih:** dua tahap. Head saja 3 epoch, lalu seluruh jaringan 15 sampai 25 epoch, AdamW, cosine LR, label smoothing 0,1, mixed precision, early stopping pada akurasi validasi. Ketidakseimbangan kelas ditangani dengan weighted sampler.
6. **Evaluasi:** lihat §5.
7. **Kalibrasi:** temperature scaling pada set validasi; suhu `T` sudah dimasukkan ke output `logits` ONNX, jadi browser cukup menghitung softmax. Ambang "Tidak yakin" = ambang terendah (0,30 sampai 0,95) yang membuat akurasi prediksi di atas ambang ≥ 90% pada set validasi.
8. **Export:** ONNX opset 18 (exporter `torch.export`, satu berkas tanpa *external data*) dengan output `logits` dan `features`, disimpan sebagai **fp32** `model.onnx` (16,6 MB). Kuantisasi int8 dicoba dan ditolak (lihat §6). Disimpan juga `classifier.json` (bobot `[N, 1280]` + bias untuk CAM) dan `model_card.json`.
9. **Unggah:** ke model repo HF Hub publik `adrielwalintukan/daunsehat-effnetb0`, catat hash commit untuk URL di web.

## 4. Kenapa EfficientNet-B0

| Kandidat | Ukuran int8 (perkiraan, sebelum diuji) | Catatan |
|---|---|---|
| **EfficientNet-B0** | Sekitar 6 MB | Seimbang antara akurasi dan kecepatan di HP; head GAP + linear cocok untuk CAM |
| MobileNetV3-Large | Sekitar 5 MB | Lebih cepat, biasanya sedikit kurang akurat; cadangan bila B0 lambat di HP murah |
| ConvNeXt-Tiny | Sekitar 28 MB | Lebih akurat, tetapi terlalu berat untuk unduhan pertama dan offline |

Ukuran di atas perkiraan awal untuk int8. Model yang dipakai sekarang fp32, 16,6 MB (§6).

## 5. Evaluasi dan target

| Metrik | Set | Target awal |
|---|---|---|
| Akurasi top-1 | Uji PlantVillage | ≥ 95% |
| Akurasi top-1 | Uji lapangan (PlantDoc + foto sendiri) | ≥ 55% |
| Akurasi top-3 | Uji lapangan | ≥ 75% |
| Selisih top-1 ONNX vs PyTorch | Uji lab | ≤ 1 poin persen |
| Waktu inferensi | HP Android kelas menengah, WASM | ≤ 1 detik |

Target lapangan adalah tebakan awal karena foto lapangan jauh lebih sulit; angka ini ditinjau ulang setelah training pertama dan dicatat di roadmap. Semua metrik ditulis di `model_card.json` dan ditampilkan apa adanya di halaman "Tentang model", termasuk bila di bawah target.

## 6. Hasil training pertama

Model `effnetb0-fp32@6e87e4c2`, HF Hub commit `e90fea70fecf90e61f5c0066c75cf6a4ffccdef3`. Suhu kalibrasi `T` = 0,520; ambang "Tidak yakin" hasil kalibrasi 0,30, tetapi web memakai minimal 0,50 sesuai aturan bisnis PRD.

| Set | n | Top-1 | Top-3 | Target |
|---|---|---|---|---|
| Validasi | 2.821 | 99,65% | 100% | |
| Uji lab (PlantVillage + Sethy) | 2.631 | 99,51% | 99,89% | ≥ 95%: tercapai |
| Uji lapangan (PlantDoc + BD5) | 300 | 87,33% | 95,33% | ≥ 55% / ≥ 75%: tercapai |
| PlantVillage saja | 2.577 | 99,57% | 99,92% | |
| **PlantDoc saja** | 112 | **65,18%** | **87,50%** | |
| Rice Sethy saja | 54 | 96,30% | 98,15% | |
| Rice BD5 saja | 188 | 100% | 100% | |

Catatan jujur:

- **Angka lapangan yang paling bisa dipercaya adalah PlantDoc (65% top-1).** Gabungan "uji lapangan" 87% terangkat oleh BD5 yang 100%. Kemungkinan besar foto BD5 di uji dan latih diambil dalam kondisi yang sangat mirip (sesi, latar, kamera yang sama), jadi model mengenali gaya foto, bukan hanya penyakit.
- Kelas padi kecil setelah duplikat dibuang (misalnya hawar daun bakteri 73 gambar latih, bercak coklat 96), sehingga akurasi padi di foto petani belum teruji dengan baik.
- Foto lapangan sendiri belum dikumpulkan; target lapangan ditinjau ulang setelah ada.

**Kuantisasi.** Diukur pada subset 826 gambar (seperlima uji lab + seluruh uji lapangan) di onnxruntime CPU Colab:

| Varian | Top-1 subset | Ukuran | Waktu per gambar |
|---|---|---|---|
| **fp32 (dipakai)** | 94,92% | 16,6 MB | 28 ms |
| int8 statis QDQ per-channel, kalibrasi MinMax ~200 gambar | 73,76% | 5,2 MB | 39 ms |
| int8 dinamis | 4,11% | 4,5 MB | 214 ms |

Kedua varian int8 jauh di luar batas selisih ≤ 1 poin, jadi web memakai fp32. Unduhan pertama lebih besar (16,6 MB), tetapi hanya sekali karena di-cache. Opsi bila ukuran jadi masalah: fp16, kalibrasi persentil/entropi, atau mengecualikan blok depthwise/SE dari kuantisasi.

**Cek tambahan: foto lapangan Wikimedia Commons.** Lima foto berlisensi bebas di luar data latih (`training/make_samples.py`, dipakai juga sebagai "Coba contoh" di web). Hanya hawar daun jagung yang benar (100%). Hawar daun tomat 40% ke bercak kering kentang (benar di urutan 2), septoria tomat salah yakin 92% ke bercak kering kentang, bercak bakteri cabai salah total, bercak coklat padi tertukar dengan blas (54%). Resize penuh vs crop tengah memberi hasil serupa, jadi masalahnya generalisasi ke foto kebun, bukan pra-proses. Ini alasan utama model v2: augmentasi untuk foto lapangan (penggantian latar PlantVillage, crop kecil, blur/noise) dan bobot PlantDoc lebih besar.

## 7. Model v2 (untuk foto lapangan)

Alasan: v1 hanya benar pada 1 dari 5 foto Commons dan 65% di PlantDoc (§6). Perubahan, semuanya di `daunsehat_train/train.py` dan notebook:

| Perubahan | Isi |
|---|---|
| Penggantian latar | `BackgroundSwap`: 50% gambar PlantVillage latih memakai versi `raw/segmented` (latar hitam) yang ditempel ke potongan foto PlantDoc latih yang diburamkan kuat (sigma 4 sampai 10), supaya bercak di daun latar tidak terbaca |
| Augmentasi | RandomResizedCrop skala 0,3 sampai 1, perspektif (p 0,3), blur sigma sampai 3 (p 0,4), kompresi JPEG kualitas 40 sampai 95 (p 0,3), color jitter sedikit lebih kuat |
| Bobot sumber | PlantDoc diambil 3× lebih sering di sampler (di atas penyeimbangan kelas) |
| Cek tambahan | `test_commons`: 5 foto Commons dari `web/src/features/samples/samples.json` |
| Checkpoint | `MyDrive/daunsehat/runs/effnetb0_v2.pt`, versi `effnetb0v2-fp32@<sha8>`; v1 tidak tertimpa |

Model v2 dipakai web hanya bila PlantDoc top-1 naik dan uji lab tetap ≥ 95%. Bila tidak naik, web tetap memakai v1 dan hasilnya dicatat di sini. Training v2 kemungkinan lebih lambat karena setiap gambar PlantVillage membuka dua berkas tambahan.

### Hasil v2 (ditolak)

Dilatih di Colab dengan set data dan split yang sama persis dengan v1 (5.920 duplikat dibuang, jumlah per kelas identik). Checkpoint terbaik di epoch 16 (val top-1 0,9943); suhu 0,504; ambang kalibrasi 0,30.

| Set | n | v1 top-1 / top-3 | v2 top-1 / top-3 |
|---|---|---|---|
| Uji lab | 2.631 | 99,5% / 99,9% | 99,2% / 100% |
| Uji lapangan (gabungan) | 300 | 87,3% / 95,3% | 84,3% / 94,0% |
| **PlantDoc** | 112 | **65,2% / 87,5%** | **58,0% / 83,9%** |
| Padi Sethy | 54 | 96,3% / 98,2% | 98,2% / 100% |
| Padi BD5 | 188 | 100% / 100% | 100% / 100% |
| Foto Commons | 5 | 1 dari 5 | 3 dari 5 |

Keputusan: **web tetap memakai v1**, karena PlantDoc turun dan aturan di atas mensyaratkan PlantDoc naik. v2 tidak diunggah ke HF Hub. Selisih PlantDoc hanya 8 dari 112 foto (ketidakpastian sekitar ±9 poin), dan selisih Commons hanya 2 dari 5 foto, jadi tidak ada versi yang terbukti lebih baik di foto lapangan.

Dugaan penyebab (belum diuji):

1. Checkpoint dipilih dari validasi yang isinya foto lab.
2. Bobot PlantDoc 3× membuat model menghafal 1.348 foto PlantDoc latih.
3. Latar pengganti diambil dari foto PlantDoc sendiri.

Bila model dicoba lagi, langkah pertama adalah menyisihkan sebagian PlantDoc latih sebagai validasi lapangan untuk memilih checkpoint, dan memakai bobot yang lebih kecil. Foto lapangan sendiri tetap cara paling kuat untuk mengukur kemajuan.

