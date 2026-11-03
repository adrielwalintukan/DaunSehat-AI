# Model & Training

## 1. Dataset

| Dataset | Isi | Dipakai untuk | Lisensi |
|---|---|---|---|
| PlantVillage | Sekitar 54 ribu foto daun berlatar polos, 38 kelas, 14 tanaman | Data latih utama | Perlu dicek di M1 sebelum dipakai |
| PlantDoc | Sekitar 2,6 ribu foto lapangan dengan bounding box, 27 kelas | Crop per box → data latih lapangan + **set uji lapangan** | Perlu dicek di M1 |
| Dataset penyakit daun padi (Kaggle/Roboflow) | Dipilih di M1; PlantVillage tidak memuat padi | Kelas padi | Perlu dicek di M1 |
| Foto uji sendiri | 10 sampai 20 foto per tanaman, diambil dengan HP | Uji akhir yang jujur, tidak pernah dipakai untuk latih | Milik sendiri |

Tanaman subtropis di PlantVillage (apel, anggur, ceri, persik, stroberi, blueberry, raspberry) **tidak dipakai** karena jarang di Indonesia dan hanya menambah kelas yang membingungkan.

## 2. Kelas

Kandidat kelas MVP. Daftar final ditetapkan setelah eksplorasi data di M1 dan dicatat di `training/class_catalog.json`.

| Tanaman | Kelas | Sumber |
|---|---|---|
| Padi | Blas, hawar daun bakteri, bercak coklat, tungro, sehat (bergantung dataset yang dipilih) | Dataset padi |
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

`symptoms` dan `action` adalah teks offline (2 sampai 3 kalimat). Isinya ditulis dari sumber resmi (Balitbangtan/Kementan, panduan ekstensi universitas) dan **ditinjau pemilik repo** sebelum M2 selesai.

## 3. Pipeline Colab

Notebook `training/daunsehat_train.ipynb`, runtime GPU T4 gratis. Dataset diunduh ke disk Colab; checkpoint disimpan ke Google Drive supaya tidak hilang saat sesi putus.

1. **Data:** unduh dataset, saring tanaman MVP, crop box PlantDoc, petakan nama kelas antar dataset ke `key` di katalog, buang duplikat (hash perseptual) agar foto yang sama tidak masuk latih dan uji sekaligus.
2. **Split:** PlantVillage 80/10/10 per kelas. PlantDoc memakai split test bawaannya sebagai **set uji lapangan**; sisanya ikut latih.
3. **Augmentasi:** RandomResizedCrop, flip, rotasi, color jitter, blur, dan penggantian latar polos PlantVillage dengan latar acak, untuk mempersempit jarak foto lab ke foto lapangan.
4. **Model:** `timm` `efficientnet_b0` pretrained ImageNet, input 224 px.
5. **Latih:** dua tahap. Head saja 3 epoch, lalu seluruh jaringan 15 sampai 25 epoch, AdamW, cosine LR, label smoothing 0,1, mixed precision, early stopping pada akurasi validasi. Ketidakseimbangan kelas ditangani dengan weighted sampler.
6. **Evaluasi:** lihat §5.
7. **Kalibrasi:** temperature scaling pada set validasi, supaya persentase keyakinan di aplikasi bermakna; ambang "Tidak yakin" dipilih dari kurva akurasi-vs-cakupan.
8. **Export:** ONNX (opset 17) dengan output `logits` dan `features`, kuantisasi dinamis int8 (`onnxruntime.quantization`), simpan `classifier.json` dan `model_card.json`.
9. **Unggah:** ke model repo HF Hub publik, catat hash commit.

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
