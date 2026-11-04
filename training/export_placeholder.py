"""Model berbobot acak dengan kontrak yang sama seperti model asli, untuk mengembangkan web sebelum training selesai.

Dari folder training/:  ..\\.venv\\Scripts\\python export_placeholder.py
Menulis ke web/public/model/ (di-.gitignore). Prediksinya tidak bermakna.
"""

from pathlib import Path

import numpy as np
import torch

from daunsehat_train.data import load_catalog
from daunsehat_train.export import export_onnx, quantize_int8, sha256_8, write_classifier_json, write_model_card
from daunsehat_train.model import ARCH, INPUT_SIZE, MEAN, STD, CamExport, create_model

OUT = Path(__file__).resolve().parents[1] / "web" / "public" / "model"

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    catalog = load_catalog(Path(__file__).with_name("class_catalog.json"))
    torch.manual_seed(0)
    model = create_model(len(catalog), pretrained=True).eval()
    export_onnx(CamExport(model), OUT / "model.fp32.onnx")
    calib = [
        np.random.default_rng(i).standard_normal((1, 3, INPUT_SIZE, INPUT_SIZE)).astype(np.float32) for i in range(8)
    ]
    quantize_int8(OUT / "model.fp32.onnx", OUT / "model.int8.onnx", calib)
    (OUT / "model.fp32.onnx").unlink()
    write_classifier_json(model, OUT / "classifier.json")
    write_model_card(
        OUT / "model_card.json",
        {
            "version": f"placeholder@{sha256_8(OUT / 'model.int8.onnx')}",
            "arch": ARCH,
            "input": {"size": INPUT_SIZE, "mean": MEAN, "std": STD, "layout": "NCHW RGB"},
            "temperature": 1.0,
            # 0: model acak selalu di bawah 0,5, jadi tampilan hasil dan heatmap tak pernah terlihat saat develop.
            "unsure_threshold": 0.0,
            "classes": [c["key"] for c in catalog],
            "metrics": None,
            "placeholder": True,
        },
    )
    print("ditulis ke", OUT)
