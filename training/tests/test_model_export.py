import json

import numpy as np
import onnxruntime as ort
import pytest
import torch

from daunsehat_train.export import export_onnx, quantize_int8, write_classifier_json
from daunsehat_train.model import CamExport, cam, choose_threshold, classifier_weights, create_model, fit_temperature

N = 24


@pytest.fixture(scope="module")
def model():
    torch.manual_seed(0)
    return create_model(N, pretrained=False).eval()


def test_logits_are_pooled_features_times_classifier(model):
    """Kontrak yang dipakai browser untuk CAM: logits * T = mean(features) @ W.T + b."""
    x = torch.randn(2, 3, 224, 224)
    with torch.no_grad():
        logits, features = CamExport(model, temperature=2.0)(x)
    weight, bias = classifier_weights(model)
    assert features.shape == (2, weight.shape[1], 7, 7)
    expected = features.mean(dim=(2, 3)).numpy() @ weight.T + bias
    np.testing.assert_allclose(logits.numpy() * 2.0, expected, rtol=1e-4, atol=1e-4)


def test_cam_is_normalised_map():
    features = np.random.default_rng(0).random((5, 7, 7)).astype(np.float32)
    weight = np.eye(3, 5, dtype=np.float32)
    m = cam(features, weight, 1)
    assert m.shape == (7, 7) and m.max() == pytest.approx(1.0) and m.min() >= 0
    np.testing.assert_allclose(m, features[1] / features[1].max(), rtol=1e-6)


def test_temperature_softens_overconfident_logits():
    torch.manual_seed(0)
    labels = torch.randint(0, 4, (400,))
    logits = torch.randn(400, 4)
    logits[torch.arange(400)[:200], labels[:200]] += 3  # setengah benar
    assert fit_temperature(logits * 10, labels) > 2


def test_threshold_picks_lowest_value_reaching_target():
    max_prob = np.array([0.2, 0.4, 0.6, 0.8, 0.9])
    correct = np.array([0, 0, 1, 1, 1], dtype=bool)
    assert choose_threshold(max_prob, correct, target_acc=0.9) == 0.45
    assert choose_threshold(max_prob, np.zeros(5, dtype=bool)) == 0.95


def test_onnx_fp32_matches_torch_and_int8_runs(model, tmp_path):
    wrapper = CamExport(model, temperature=1.5)
    fp32, int8 = tmp_path / "m.onnx", tmp_path / "m.int8.onnx"
    export_onnx(wrapper, fp32)

    x = np.random.default_rng(0).standard_normal((1, 3, 224, 224)).astype(np.float32)
    with torch.no_grad():
        t_logits, t_features = wrapper(torch.from_numpy(x))
    o_logits, o_features = ort.InferenceSession(str(fp32)).run(None, {"image": x})
    np.testing.assert_allclose(o_logits, t_logits.numpy(), rtol=1e-3, atol=1e-3)
    np.testing.assert_allclose(o_features, t_features.numpy(), rtol=1e-3, atol=1e-3)

    calibration = [np.random.default_rng(i).standard_normal((1, 3, 224, 224)).astype(np.float32) for i in range(4)]
    quantize_int8(fp32, int8, calibration)
    q_logits, q_features = ort.InferenceSession(str(int8)).run(None, {"image": x})
    assert q_logits.shape == (1, N) and q_features.shape == o_features.shape
    assert int8.stat().st_size < fp32.stat().st_size / 2

    write_classifier_json(model, tmp_path / "classifier.json")
    head = json.loads((tmp_path / "classifier.json").read_text())
    assert np.array(head["weight"]).shape == (N, o_features.shape[1]) and len(head["bias"]) == N
