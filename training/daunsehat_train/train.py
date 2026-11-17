"""Dataset, loader, loop latih, dan evaluasi."""

import random
from collections.abc import Callable
from pathlib import Path

import numpy as np
import torch
from PIL import Image, ImageFilter
from torch import nn
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision.transforms import v2

from .data import Sample
from .model import INPUT_SIZE, MEAN, STD

Pre = Callable[[Sample, Image.Image], Image.Image]

_to_tensor = [v2.ToImage(), v2.ToDtype(torch.float32, scale=True), v2.Normalize(MEAN, STD)]

# v2: crop lebih kecil, perspektif, blur, dan kompresi JPEG meniru foto HP di kebun (Docs/model-training.md §3).
TRAIN_TF = v2.Compose(
    [
        v2.RandomResizedCrop(INPUT_SIZE, scale=(0.3, 1.0)),
        v2.RandomHorizontalFlip(),
        v2.RandomVerticalFlip(),
        v2.RandomRotation(25),
        v2.RandomPerspective(0.2, p=0.3),
        v2.ColorJitter(0.35, 0.35, 0.3, 0.03),
        v2.RandomApply([v2.GaussianBlur(7, sigma=(0.1, 3.0))], p=0.4),
        v2.RandomApply([v2.JPEG((40, 95))], p=0.3),
        *_to_tensor,
    ]
)
# Sama dengan browser: crop persegi oleh pengguna lalu resize langsung ke 224.
EVAL_TF = v2.Compose([v2.Resize((INPUT_SIZE, INPUT_SIZE)), *_to_tensor])


def segmented_path(color: Path) -> Path:
    """PlantVillage raw/color/<kelas>/<id>.JPG -> raw/segmented/<kelas>/<id>_final_masked.jpg (latar hitam)."""
    return color.parents[2] / "segmented" / color.parent.name / f"{color.stem}_final_masked.jpg"


class BackgroundSwap:
    """Ganti latar polos PlantVillage dengan potongan foto lapangan yang diburamkan.

    Tanpa ini model belajar "latar abu-abu polos = foto PlantVillage" dan gagal di foto kebun.
    Memakai modul `random`, yang di-seed ulang PyTorch per worker DataLoader.
    """

    def __init__(self, backgrounds: list[Path], p: float = 0.5):
        self.backgrounds, self.p = list(backgrounds), p

    def __call__(self, sample: Sample, im: Image.Image) -> Image.Image:
        if sample.source != "plantvillage" or not self.backgrounds or random.random() >= self.p:
            return im
        seg = segmented_path(sample.path)
        if not seg.exists():
            return im
        with Image.open(seg) as s:
            leaf = s.convert("RGB").resize(im.size)
        mask = Image.fromarray(np.where(np.asarray(leaf).max(axis=2) > 20, 255, 0).astype(np.uint8))
        mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
        with Image.open(random.choice(self.backgrounds)) as b:
            bg = b.convert("RGB")
        side = int(min(bg.size) * random.uniform(0.4, 1.0))
        x, y = random.randint(0, bg.width - side), random.randint(0, bg.height - side)
        bg = bg.crop((x, y, x + side, y + side)).resize(im.size)
        # Blur kuat supaya bercak di daun latar tidak terbaca sebagai penyakit kelas lain.
        bg = bg.filter(ImageFilter.GaussianBlur(random.uniform(4, 10)))
        return Image.composite(leaf, bg, mask)


class ImageDataset(Dataset):
    def __init__(self, samples: list[Sample], transform, pre: Pre | None = None):
        self.samples, self.transform, self.pre = samples, transform, pre

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, i):
        s = self.samples[i]
        with Image.open(s.path) as im:
            im = im.convert("RGB")
        if self.pre:
            im = self.pre(s, im)
        return self.transform(im), s.class_id


def sample_weights(samples: list[Sample], num_classes: int, source_boost: dict[str, float] | None = None):
    """Tiap kelas terambil kira-kira sama sering; sumber di `source_boost` (mis. PlantDoc) lebih sering lagi."""
    counts = np.bincount([s.class_id for s in samples], minlength=num_classes)
    boost = source_boost or {}
    return [boost.get(s.source, 1.0) / counts[s.class_id] for s in samples]


def train_loader(
    samples: list[Sample],
    num_classes: int,
    batch_size: int = 64,
    workers: int = 2,
    pre: Pre | None = None,
    source_boost: dict[str, float] | None = None,
) -> DataLoader:
    sampler = WeightedRandomSampler(
        sample_weights(samples, num_classes, source_boost), num_samples=len(samples), replacement=True
    )
    dataset = ImageDataset(samples, TRAIN_TF, pre)
    return DataLoader(dataset, batch_size, sampler=sampler, num_workers=workers, drop_last=True)


def eval_loader(samples: list[Sample], batch_size: int = 128, workers: int = 2) -> DataLoader:
    return DataLoader(ImageDataset(samples, EVAL_TF), batch_size, num_workers=workers)


def train_epoch(model, loader, optimizer, scheduler, scaler, device, label_smoothing=0.1) -> float:
    model.train()
    loss_fn = nn.CrossEntropyLoss(label_smoothing=label_smoothing)
    total, n = 0.0, 0
    for x, y in loader:
        x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
        optimizer.zero_grad(set_to_none=True)
        with torch.autocast(device.type, enabled=device.type == "cuda"):
            loss = loss_fn(model(x), y)
        scaler.scale(loss).backward()
        scaler.step(optimizer)
        scaler.update()
        scheduler.step()
        total += loss.item() * len(y)
        n += len(y)
    return total / n


@torch.no_grad()
def predict(model, loader, device) -> tuple[torch.Tensor, torch.Tensor]:
    model.eval()
    logits, labels = [], []
    for x, y in loader:
        with torch.autocast(device.type, enabled=device.type == "cuda"):
            logits.append(model(x.to(device)).float().cpu())
        labels.append(y)
    return torch.cat(logits), torch.cat(labels)


def metrics(logits: torch.Tensor, labels: torch.Tensor, num_classes: int) -> dict:
    top3 = logits.topk(min(3, num_classes), dim=1).indices
    pred = top3[:, 0]
    confusion = torch.zeros(num_classes, num_classes, dtype=torch.long)
    confusion.index_put_((labels, pred), torch.ones_like(labels), accumulate=True)
    return {
        "n": len(labels),
        "top1": round((pred == labels).float().mean().item(), 4),
        "top3": round((top3 == labels[:, None]).any(dim=1).float().mean().item(), 4),
        "confusion": confusion.tolist(),
    }
