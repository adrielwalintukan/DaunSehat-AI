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
3. **Augmentasi:** RandomResizedCrop (skala 0,5 sampai 1), flip horizontal dan vertikal, rotasi 25°, color jitter, blur. Penggantian latar polos PlantVillage **tidak** dikerjakan di versi pertama; dikerjakan bila akurasi lapangan jauh di bawah target.
4. **Model:** `timm` `efficientnet_b0` pretrained ImageNet, input 224 px.
5. **Latih:** dua tahap. Head saja 3 epoch, lalu seluruh jaringan 15 sampai 25 epoch, AdamW, cosine LR, label smoothing 0,1, mixed precision, early stopping pada akurasi validasi. Ketidakseimbangan kelas ditangani dengan weighted sampler.
6. **Evaluasi:** lihat §5.
7. **Kalibrasi:** temperature scaling pada set validasi; suhu `T` sudah dimasukkan ke output `logits` ONNX, jadi browser cukup menghitung softmax. Ambang "Tidak yakin" = ambang terendah (0,30 sampai 0,95) yang membuat akurasi prediksi di atas ambang ≥ 90% pada set validasi.
8. **Export:** ONNX opset 18 (exporter `torch.export`, satu berkas tanpa *external data*) dengan output `logits` dan `features`, lalu kuantisasi **statis** int8 format QDQ per-channel dengan sekitar 200 gambar validasi sebagai kalibrasi. Kuantisasi dinamis tidak dipakai karena hanya mengecilkan layer linear, bukan konvolusi. Disimpan juga `classifier.json` (bobot `[N, 1280]` + bias untuk CAM) dan `model_card.json`.
9. **Unggah:** ke model repo HF Hub publik `adrielwalintukan/daunsehat-effnetb0`, catat hash commit untuk URL di web.

## 4. Kenapa EfficientNet-B0

| Kandidat | Ukuran int8 (perkiraan) | Catatan |
|---|---|---|
| **EfficientNet-B0** | Sekitar 6 MB | Seimbang antara akurasi dan kecepatan di HP; head GAP + linear cocok untuk CAM |
| MobileNetV3-Large | Sekitar 5 MB | Lebih cepat, biasanya sedikit kurang akurat; cadangan bila B0 lambat di HP murah |
| ConvNeXt-Tiny | Sekitar 28 MB | Lebih akurat, tetapi terlalu berat untuk unduhan pertama dan offline |

Ukuran di atas perkiraan; angka sebenarnya dicatat di `model_card.json` setelah export.

## 5. Evaluasi dan target

| Metrik | Set | Target awal |
|---|---|---|
| Akurasi top-1 | Uji PlantVillage | ≥ 95% |
| Akurasi top-1 | Uji lapangan (PlantDoc + foto sendiri) | ≥ 55% |
| Akurasi top-3 | Uji lapangan | ≥ 75% |
| Selisih top-1 ONNX int8 vs PyTorch fp32 | Uji PlantVillage | ≤ 1 poin persen |
| Waktu inferensi | HP Android kelas menengah, WASM | ≤ 1 detik |

Target lapangan adalah tebakan awal karena foto lapangan jauh lebih sulit; angka ini ditinjau ulang setelah training pertama dan dicatat di roadmap. Semua metrik ditulis di `model_card.json` dan ditampilkan apa adanya di halaman "Tentang model", termasuk bila di bawah target.
