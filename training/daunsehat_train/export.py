"""Export ONNX (logits + features), kuantisasi int8, dan berkas pendamping untuk web."""

import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from onnxruntime.quantization import CalibrationDataReader, QuantFormat, QuantType, quantize_static
from onnxruntime.quantization.shape_inference import quant_pre_process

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


class _Calibration(CalibrationDataReader):
    def __init__(self, batches: list[np.ndarray]):
        self._it = iter({"image": b} for b in batches)

    def get_next(self):
        return next(self._it, None)


def quantize_int8(fp32_path: Path, int8_path: Path, calibration: list[np.ndarray]) -> None:
    """Kuantisasi statis QDQ per-channel; `calibration` = batch [1,3,224,224] float32 dari set validasi."""
    pre = Path(int8_path).with_suffix(".pre.onnx")
    quant_pre_process(str(fp32_path), str(pre))
    quantize_static(
        str(pre),
        str(int8_path),
        _Calibration(calibration),
        quant_format=QuantFormat.QDQ,
        per_channel=True,
        activation_type=QuantType.QUInt8,
        weight_type=QuantType.QInt8,
    )
    pre.unlink()


def write_classifier_json(model, path: Path) -> None:
    weight, bias = classifier_weights(model)
    Path(path).write_text(json.dumps({"weight": weight.round(6).tolist(), "bias": bias.round(6).tolist()}))


def sha256_8(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()[:8]


def write_model_card(path: Path, card: dict) -> None:
    Path(path).write_text(json.dumps(card, indent=2, ensure_ascii=False), encoding="utf-8")
