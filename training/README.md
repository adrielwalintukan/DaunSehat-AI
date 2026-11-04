# training/

Pipeline training model klasifikasi penyakit daun. Desain lengkap: [Docs/model-training.md](../Docs/model-training.md).

| Berkas | Isi |
|---|---|
| `daunsehat_train.ipynb` | Notebook Google Colab: data → latih → kalibrasi → evaluasi → export ONNX → unggah HF Hub |
| `daunsehat_train/` | Logika yang dipanggil notebook: `sources.py` (folder dataset → kelas), `data.py` (indeks, split, buang duplikat), `model.py` (model, wrapper CAM, kalibrasi), `train.py`, `export.py` |
| `class_catalog.json` | Sumber kebenaran kelas (24 kelas). Teks gejala dan penanganan masih draf (`"reviewed": false`) |
| `make_samples.py` | Foto contoh Wikimedia Commons untuk web: hasil nyata model asli + salinan model card (`web/src/features/samples/`, `web/src/features/model/`). Jalankan ulang setiap kali model diganti |
| `tests/` | pytest dengan model acak dan gambar buatan; tidak butuh dataset atau GPU |

## Menjalankan di Colab

Buka `daunsehat_train.ipynb` di Colab (File → Open notebook → GitHub), lalu ikuti sel pertama: runtime T4, secret `GITHUB_TOKEN` dan `HF_TOKEN`, serta dua arsip padi dari Mendeley di `MyDrive/daunsehat/raw/`. Training penuh sekitar 1 sampai 2 jam.

## Test lokal

Dari folder root proyek (PowerShell):

```powershell
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r training\requirements.txt -r training\requirements-dev.txt --extra-index-url https://download.pytorch.org/whl/cpu
cd training
..\.venv\Scripts\ruff check .
..\.venv\Scripts\ruff format --check .
..\.venv\Scripts\python -m pytest -q -p no:logging
```

## Katalog kelas

`class_catalog.json` disalin ke `web/src/features/scan/class-catalog.json`. CI gagal bila isi keduanya berbeda. Setelah mengubah katalog, salin ulang dari folder root proyek:

```powershell
Copy-Item training\class_catalog.json web\src\features\scan\class-catalog.json
```

Dataset, checkpoint (`*.pt`), dan model (`*.onnx`) tidak pernah di-commit. Model hasil export diunggah ke HF Hub.
