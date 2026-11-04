from collections import Counter

from PIL import Image

from daunsehat_train.data import build_index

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


def test_test_image_identical_to_train_image_is_dropped(tmp_path):
    for i in range(10):
        _img(tmp_path / "pv" / "Tomato___healthy" / f"{i}.png", 7)  # semua isi sama
    samples, report = build_index({"plantvillage": tmp_path / "pv"}, CATALOG, hash_fn=_hash_by_content)
    assert {s.split for s in samples} == {"train"}
    assert report.dropped_duplicates == 2
    assert report.missing_train == ["tomato_late_blight", "rice_healthy"]
