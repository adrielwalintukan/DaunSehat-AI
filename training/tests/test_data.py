from collections import Counter

import numpy as np
from PIL import Image

from daunsehat_train.data import average_hash, build_index

CATALOG = [
    {"id": 0, "key": "tomato_late_blight"},
    {"id": 1, "key": "tomato_healthy"},
    {"id": 2, "key": "rice_healthy"},
]


def _img(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (8, 8), (value % 256, value // 256, 0)).save(path)


def _hash_by_content(path):
    return path.read_bytes()


def test_splits_sources_and_report(tmp_path):
    n = 0
    for i in range(20):
        _img(tmp_path / "pv" / "Tomato___Late_blight" / f"{i}.png", n := n + 1)
        _img(tmp_path / "pv" / "Tomato___healthy" / f"{i}.JPG", n := n + 1)
    _img(tmp_path / "pv" / "Apple___healthy" / "a.png", n := n + 1)  # bukan kelas MVP
    for i in range(3):
        _img(tmp_path / "pd" / "train" / "Tomato leaf late blight" / f"{i}.jpg", n := n + 1)
        _img(tmp_path / "pd" / "test" / "Tomato leaf" / f"{i}.jpg", n := n + 1)
    for i in range(10):
        _img(tmp_path / "bd5" / "Normal Leaf" / f"{i}.jpg", n := n + 1)
    _img(tmp_path / "bd5" / "Sheath Blight" / "x.jpg", n := n + 1)  # sengaja diabaikan

    samples, report = build_index(
        {"plantvillage": tmp_path / "pv", "plantdoc": tmp_path / "pd", "rice_bd5": tmp_path / "bd5"},
        CATALOG,
        hash_fn=str,  # tiap berkas unik; JPEG 8x8 berwarna mirip bisa menghasilkan byte yang sama
    )

    by = Counter((s.source, s.split, s.class_id) for s in samples)
    assert by[("plantvillage", "train", 0)] == 16
    assert by[("plantvillage", "val", 0)] == 2
    assert by[("plantvillage", "test_lab", 0)] == 2
    assert by[("plantdoc", "train", 0)] == 3
    assert by[("plantdoc", "test_field", 1)] == 3
    assert by[("rice_bd5", "test_field", 2)] == 1  # sumber lapangan -> set uji lapangan
    assert dict(report.unknown_folders) == {"plantvillage": {"Apple___healthy"}}
    assert report.dropped_duplicates == 0
    assert report.missing_train == []


def test_identical_images_within_a_source_collapse_before_split(tmp_path):
    for i in range(10):
        _img(tmp_path / "pv" / "Tomato___healthy" / f"{i}.png", 7)  # semua isi sama
    samples, report = build_index({"plantvillage": tmp_path / "pv"}, CATALOG, hash_fn=_hash_by_content)
    assert [s.split for s in samples] == ["train"]
    assert report.dropped_duplicates == 9
    assert report.missing_train == ["tomato_late_blight", "rice_healthy"]


def test_plantdoc_test_image_identical_to_train_image_is_dropped(tmp_path):
    _img(tmp_path / "pd" / "train" / "Tomato leaf" / "a.png", 5)
    _img(tmp_path / "pd" / "test" / "Tomato leaf" / "b.png", 5)
    _img(tmp_path / "pd" / "test" / "Tomato leaf" / "c.png", 6)
    samples, report = build_index({"plantdoc": tmp_path / "pd"}, CATALOG, hash_fn=_hash_by_content)
    assert sorted(s.path.name for s in samples) == ["a.png", "c.png"]
    assert report.dropped_duplicates == 1


def _noise(path, seed):
    path.parent.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(seed)
    Image.fromarray(rng.integers(0, 256, (24, 32, 3), dtype=np.uint8)).save(path)


def test_hash_matches_rotated_and_flipped_copies(tmp_path):
    _noise(tmp_path / "a.png", 0)
    _noise(tmp_path / "other.png", 1)
    with Image.open(tmp_path / "a.png") as im:
        for i, t in enumerate([Image.Transpose.ROTATE_90, Image.Transpose.ROTATE_180, Image.Transpose.FLIP_LEFT_RIGHT]):
            im.transpose(t).save(tmp_path / f"a{i}.png")
    h = average_hash(tmp_path / "a.png")
    assert all(average_hash(tmp_path / f"a{i}.png") == h for i in range(3))
    assert average_hash(tmp_path / "other.png") != h


def test_augmented_copies_never_span_splits(tmp_path):
    """Sethy-style: tiap foto asli punya salinan yang diputar; semua salinan harus jatuh ke split yang sama."""
    folder = tmp_path / "sethy" / "Blast"
    for i in range(30):
        _noise(folder / f"{i}.png", 100 + i)
        with Image.open(folder / f"{i}.png") as im:
            im.transpose(Image.Transpose.ROTATE_90).save(folder / f"{i}_rot.png")
    catalog = [{"id": 0, "key": "rice_blast"}]
    samples, report = build_index({"rice_sethy": tmp_path / "sethy"}, catalog)
    assert len(samples) == 30 and report.dropped_duplicates == 30
    split_of = {}
    for s in samples:
        split_of.setdefault(average_hash(s.path), set()).add(s.split)
    assert all(len(v) == 1 for v in split_of.values())
