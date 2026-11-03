"""Dataset, loader, loop latih, dan evaluasi."""

import numpy as np
import torch
from PIL import Image
from torch import nn
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision.transforms import v2

from .data import Sample
from .model import INPUT_SIZE, MEAN, STD

_to_tensor = [v2.ToImage(), v2.ToDtype(torch.float32, scale=True), v2.Normalize(MEAN, STD)]

TRAIN_TF = v2.Compose(
    [
        v2.RandomResizedCrop(INPUT_SIZE, scale=(0.5, 1.0)),
        v2.RandomHorizontalFlip(),
        v2.RandomVerticalFlip(),
        v2.RandomRotation(25),
        v2.ColorJitter(0.3, 0.3, 0.3, 0.03),
        v2.RandomApply([v2.GaussianBlur(5, sigma=(0.1, 2.0))], p=0.3),
        *_to_tensor,
    ]
)
# Sama dengan browser: crop persegi oleh pengguna lalu resize langsung ke 224.
EVAL_TF = v2.Compose([v2.Resize((INPUT_SIZE, INPUT_SIZE)), *_to_tensor])


class ImageDataset(Dataset):
    def __init__(self, samples: list[Sample], transform):
        self.samples, self.transform = samples, transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, i):
        s = self.samples[i]
        with Image.open(s.path) as im:
            return self.transform(im.convert("RGB")), s.class_id


def train_loader(samples: list[Sample], num_classes: int, batch_size: int = 64, workers: int = 2) -> DataLoader:
    """Weighted sampler: tiap kelas terambil kira-kira sama sering."""
    counts = np.bincount([s.class_id for s in samples], minlength=num_classes)
    weights = [1.0 / counts[s.class_id] for s in samples]
    sampler = WeightedRandomSampler(weights, num_samples=len(samples), replacement=True)
    return DataLoader(ImageDataset(samples, TRAIN_TF), batch_size, sampler=sampler, num_workers=workers, drop_last=True)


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
