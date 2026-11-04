"""Export ONNX fp32 (logits + features) dan berkas pendamping untuk web.

Kuantisasi int8 sengaja tidak dipakai: statis QDQ menurunkan top-1 ~20 poin, dinamis merusak model
(Docs/model-training.md §4 langkah 8).
"""

import hashlib
import json
from pathlib import Path

import torch

from .model import INPUT_SIZE, CamExport, classifier_weights


def export_onnx(wrapper: CamExport, path: Path) -> None:
    wrapper.eval()
    dummy = torch.zeros(1, 3, INPUT_SIZE, INPUT_SIZE)
    torch.onnx.export(
        wrapper,
        (dummy,),
        str(path),
        input_names=["image"],
        output_names=["logits", "features"],
        opset_version=18,
        dynamo=True,
        external_data=False,  # satu berkas, supaya browser cukup mengunduh dan meng-cache satu URL
    )


def write_classifier_json(model, path: Path) -> None:
    weight, bias = classifier_weights(model)
    Path(path).write_text(json.dumps({"weight": weight.round(6).tolist(), "bias": bias.round(6).tolist()}))


def sha256_8(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()[:8]


def write_model_card(path: Path, card: dict) -> None:
    Path(path).write_text(json.dumps(card, indent=2, ensure_ascii=False), encoding="utf-8")
