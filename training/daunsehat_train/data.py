"""Indeks gambar, split, dan buang duplikat lintas split (Docs/model-training.md §3)."""

import json
import random
from collections import Counter, defaultdict
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image

from .sources import FIELD_SOURCES, IGNORED, lookup, normalize

IMAGE_EXTS = {".jpg", ".jpeg", ".png"}


@dataclass(frozen=True)
class Sample:
    path: Path
    class_id: int
    source: str
    split: str  # train | val | test_lab | test_field


@dataclass
class Report:
    counts: Counter = field(default_factory=Counter)  # (split, key) -> jumlah
    unknown_folders: dict[str, set[str]] = field(default_factory=lambda: defaultdict(set))
    dropped_duplicates: int = 0
    missing_train: list[str] = field(default_factory=list)


def load_catalog(path: Path) -> list[dict]:
    catalog = json.loads(Path(path).read_text(encoding="utf-8"))
    ids = [c["id"] for c in catalog]
    assert ids == list(range(len(catalog))), "id katalog harus 0..N-1 berurutan"
    return catalog


def average_hash(path: Path) -> bytes:
    """Average hash 8x8 yang sama untuk gambar dan salinannya yang diputar 90° atau dibalik.

    Gambar asli diubah ke 8 orientasi sebelum dikecilkan: salinan yang diputar menghasilkan himpunan
    8 hash yang persis sama, jadi nilai terkecilnya sama. Memutar hash 8x8 saja tidak cukup karena
    interpolasi gambar persegi panjang tidak komutatif dengan rotasi.
    """
    with Image.open(path) as im:
        gray = im.convert("L")
        hashes = []
        for op in _ORIENTATIONS:
            px = np.asarray((gray if op is None else gray.transpose(op)).resize((8, 8), Image.BILINEAR), np.float32)
            hashes.append(np.packbits((px > px.mean()).flatten()).tobytes())
    return min(hashes)


_ORIENTATIONS = [None, *Image.Transpose]  # identitas + 7 transpose PIL = grup simetri persegi (8 orientasi)


def _scan(root: Path, source: str, key_to_id: dict[str, int], report: Report):
    table = lookup(source)
    ignored = {normalize(n) for n in IGNORED.get(source, ())}
    for folder in sorted(p for p in root.iterdir() if p.is_dir()):
        key = table.get(normalize(folder.name))
        if key is None:
            if normalize(folder.name) not in ignored:
                report.unknown_folders[source].add(folder.name)
            continue
        if key not in key_to_id:
            continue
        for f in sorted(folder.rglob("*")):
            if f.suffix.lower() in IMAGE_EXTS:
                yield f, key_to_id[key]


def _split_80_10_10(items: list, rng: random.Random) -> tuple[list, list, list]:
    items = items[:]
    rng.shuffle(items)
    n_val = n_test = max(1, len(items) // 10) if len(items) >= 3 else 0
    return items[n_val + n_test :], items[:n_val], items[n_val : n_val + n_test]


def build_index(
    roots: dict[str, Path],
    catalog: list[dict],
    seed: int = 0,
    hash_fn: Callable[[Path], bytes] = average_hash,
) -> tuple[list[Sample], Report]:
    """`roots`: nama sumber -> folder. PlantDoc menunjuk folder yang berisi `train/` dan `test/`."""
    key_to_id = {c["key"]: c["id"] for c in catalog}
    report = Report()
    rng = random.Random(seed)
    samples: list[Sample] = []
    hashes: dict[Path, bytes] = {}

    def hash_of(p: Path) -> bytes:
        if p not in hashes:
            hashes[p] = hash_fn(p)
        return hashes[p]

    for source, root in roots.items():
        root = Path(root)
        if source == "plantdoc":
            for sub, split in (("train", "train"), ("test", "test_field")):
                samples += [Sample(p, c, source, split) for p, c in _scan(root / sub, source, key_to_id, report)]
            continue
        test_split = "test_field" if source in FIELD_SOURCES else "test_lab"
        by_class = defaultdict(list)
        for p, c in _scan(root, source, key_to_id, report):
            by_class[c].append(p)
        for c, paths in sorted(by_class.items()):
            # Salinan hasil augmentasi di dalam dataset (mis. Sethy) dibuang sebelum split,
            # supaya satu foto asli tidak muncul di latih dan uji sekaligus.
            first_by_hash: dict[bytes, Path] = {}
            for p in paths:
                first_by_hash.setdefault(hash_of(p), p)
            report.dropped_duplicates += len(paths) - len(first_by_hash)
            paths = list(first_by_hash.values())
            train, val, test = _split_80_10_10(paths, rng)
            samples += [Sample(p, c, source, "train") for p in train]
            samples += [Sample(p, c, source, "val") for p in val]
            samples += [Sample(p, c, source, test_split) for p in test]

    # shortcut: hash 8x8 harus sama persis (rotasi 90° dan flip tertangkap; crop, zoom, dan ubah warna tidak);
    # pakai jarak Hamming bila evaluasi masih terlihat bocor.
    train_hashes = {hash_of(s.path) for s in samples if s.split == "train"}
    kept = [s for s in samples if s.split == "train" or hash_of(s.path) not in train_hashes]
    report.dropped_duplicates += len(samples) - len(kept)

    id_to_key = {c["id"]: c["key"] for c in catalog}
    report.counts = Counter((s.split, id_to_key[s.class_id]) for s in kept)
    report.missing_train = [c["key"] for c in catalog if report.counts[("train", c["key"])] == 0]
    return kept, report
