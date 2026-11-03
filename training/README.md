# training/

Notebook Google Colab untuk melatih model klasifikasi penyakit daun. Desain lengkap: [Docs/model-training.md](../Docs/model-training.md).

| Berkas | Isi |
|---|---|
| `daunsehat_train.ipynb` | Data → train → evaluasi → export ONNX (dibuat di M1) |
| `class_catalog.json` | Sumber kebenaran kelas. Masih kosong sampai daftar kelas final ditetapkan di M1 |

`class_catalog.json` disalin ke `web/src/features/scan/class-catalog.json`. CI gagal bila isi keduanya berbeda. Setelah mengubah katalog, salin ulang dari folder root proyek:

```powershell
Copy-Item training\class_catalog.json web\src\features\scan\class-catalog.json
```

Dataset, checkpoint (`*.pt`), dan model (`*.onnx`) tidak pernah di-commit. Model hasil export diunggah ke HF Hub.
