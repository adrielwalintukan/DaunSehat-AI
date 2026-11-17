import random

import numpy as np
from PIL import Image

from daunsehat_train.data import Sample
from daunsehat_train.train import BackgroundSwap, sample_weights, segmented_path


def test_segmented_path_follows_plantvillage_layout(tmp_path):
    color = tmp_path / "raw" / "color" / "Tomato___Late_blight" / "abc___RS_Late.B 1.JPG"
    assert segmented_path(color) == (
        tmp_path / "raw" / "segmented" / "Tomato___Late_blight" / "abc___RS_Late.B 1_final_masked.jpg"
    )


def test_background_swap_keeps_leaf_and_replaces_plain_background(tmp_path):
    color = tmp_path / "raw" / "color" / "Tomato___healthy" / "a.JPG"
    color.parent.mkdir(parents=True)
    Image.new("RGB", (64, 64), (150, 150, 150)).save(color)  # latar abu-abu polos
    seg = segmented_path(color)
    seg.parent.mkdir(parents=True)
    leaf = Image.new("RGB", (64, 64), (0, 0, 0))
    leaf.paste((40, 160, 40), (16, 16, 48, 48))
    leaf.save(seg)
    bg = tmp_path / "bg.png"
    Image.new("RGB", (100, 100), (200, 40, 40)).save(bg)

    random.seed(0)
    swap = BackgroundSwap([bg], p=1.0)
    with Image.open(color) as im:
        out = np.asarray(swap(Sample(color, 0, "plantvillage", "train"), im.convert("RGB")))
    assert abs(int(out[32, 32, 1]) - 160) < 10  # daun tetap
    assert abs(int(out[2, 2, 0]) - 200) < 10  # latar diganti

    # Sumber lain tidak disentuh.
    with Image.open(color) as im:
        same = np.asarray(swap(Sample(color, 0, "plantdoc", "train"), im.convert("RGB")))
    assert same[2, 2, 0] == 150


def test_source_boost_raises_field_samples():
    samples = [Sample(None, 0, "plantvillage", "train")] * 3 + [Sample(None, 0, "plantdoc", "train")]
    w = sample_weights(samples, 1, {"plantdoc": 3.0})
    assert w[3] == 3 * w[0]
