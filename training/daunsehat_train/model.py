"""Model, wrapper export CAM, kalibrasi, dan ambang "Tidak yakin"."""

import numpy as np
import timm
import torch
from torch import nn

ARCH = "efficientnet_b0"
INPUT_SIZE = 224
MEAN = (0.485, 0.456, 0.406)
STD = (0.229, 0.224, 0.225)


def create_model(num_classes: int, pretrained: bool = True) -> nn.Module:
    return timm.create_model(ARCH, pretrained=pretrained, num_classes=num_classes, drop_rate=0.2)


class CamExport(nn.Module):
    """Dua output untuk browser (Docs/architecture.md §4.1): logits terkalibrasi dan peta fitur sebelum pooling."""

    def __init__(self, model: nn.Module, temperature: float = 1.0):
        super().__init__()
        self.model = model
        self.temperature = temperature

    def forward(self, image: torch.Tensor):
        features = self.model.forward_features(image)
        return self.model.forward_head(features) / self.temperature, features


def classifier_weights(model: nn.Module) -> tuple[np.ndarray, np.ndarray]:
    head = model.get_classifier()
    return head.weight.detach().cpu().numpy(), head.bias.detach().cpu().numpy()


def cam(features: np.ndarray, weight: np.ndarray, class_id: int) -> np.ndarray:
    """CAM satu kelas, [C,h,w] -> [h,w] dalam 0..1. Implementasi acuan untuk versi browser."""
    m = np.maximum(np.tensordot(weight[class_id], features, axes=1), 0)
    return m / m.max() if m.max() > 0 else m


def fit_temperature(logits: torch.Tensor, labels: torch.Tensor) -> float:
    """Temperature scaling: cari T > 0 yang meminimalkan NLL di set validasi."""
    log_t = torch.zeros(1, requires_grad=True)
    opt = torch.optim.LBFGS([log_t], lr=0.1, max_iter=200)

    def closure():
        opt.zero_grad()
        loss = nn.functional.cross_entropy(logits / log_t.exp(), labels)
        loss.backward()
        return loss

    opt.step(closure)
    return float(log_t.detach().exp())


def choose_threshold(max_prob: np.ndarray, correct: np.ndarray, target_acc: float = 0.90) -> float:
    """Ambang terendah (0,30..0,95) yang membuat akurasi prediksi di atas ambang >= target."""
    for t in np.arange(30, 96, 5) / 100:
        keep = max_prob >= t
        if keep.any() and correct[keep].mean() >= target_acc:
            return float(t)
    return 0.95
