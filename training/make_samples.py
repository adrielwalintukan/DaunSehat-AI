"""Foto contoh untuk landing dan "Coba contoh": foto Wikimedia Commons + hasil nyata dari model asli.

Dari folder training/:  ..\\.venv\\Scripts\\python make_samples.py
Menulis web/public/samples/*.jpg, web/src/features/samples/samples.json, dan salinan model card
ke web/src/features/model/model-card.json (halaman "Tentang model" membaca angka dari sini).
"""

import io
import json
import re
import socket
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

from daunsehat_train.model import INPUT_SIZE, MEAN, STD

# Sama dengan MODEL_BASE di web/src/features/scan/inference.worker.ts; ganti keduanya saat model baru diunggah.
MODEL_BASE = (
    "https://huggingface.co/adrielwalintukan/daunsehat-effnetb0/resolve/e90fea70fecf90e61f5c0066c75cf6a4ffccdef3"
)
socket.setdefaulttimeout(60)
UA = {"User-Agent": "DaunSehatAI/0.1 (https://github.com/adrielwalintukan/DaunSehat-AI)"}
ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(__file__).with_name(".cache")

# (id, berkas Commons, kelas yang diharapkan). Hanya CC0 / CC BY / CC BY-SA / domain publik.
SAMPLES = [
    ("tomat-hawar", "File:Tomato late blight leaf sporulating lesions 1 (5816170621).jpg", "tomato_late_blight"),
    ("tomat-septoria", "File:Tomato septoria leaf spot 3006.jpg", "tomato_septoria_leaf_spot"),
    ("cabai-bercak", "File:Bacterial leaf spot on pepper.jpg", "pepper_bacterial_spot"),
    ("jagung-hawar", "File:Northern corn leaf blight.JPG", "corn_northern_leaf_blight"),
    ("padi-bercak", "File:Helminthosporium oryzae at Oryza sativa (01).jpg", "rice_brown_spot"),
]


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA)) as r:
        return r.read()


def cached(name: str) -> Path:
    path = CACHE / name
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        path.write_bytes(get(f"{MODEL_BASE}/{name}"))
    return path


def commons(title: str) -> dict:
    q = urllib.parse.urlencode(
        {
            "action": "query",
            "format": "json",
            "titles": title,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata",
            "iiextmetadatafilter": "LicenseShortName|Artist",
            "iiurlwidth": 1024,
        }
    )
    page = next(iter(json.loads(get(f"https://commons.wikimedia.org/w/api.php?{q}"))["query"]["pages"].values()))
    info = page["imageinfo"][0]
    meta = info["extmetadata"]
    return {
        "url": info["thumburl"],
        "title": title.removeprefix("File:"),
        "author": re.sub(r"<[^>]+>", "", meta["Artist"]["value"]).strip(),
        "license": meta["LicenseShortName"]["value"],
        "page": info["descriptionurl"],
    }


def square(im: Image.Image) -> Image.Image:
    side = min(im.size)
    left, top = (im.width - side) // 2, (im.height - side) // 2
    return im.crop((left, top, left + side, top + side))


if __name__ == "__main__":
    card = json.loads(cached("model_card.json").read_text(encoding="utf-8"))
    head = json.loads(cached("classifier.json").read_text())
    weight = np.array(head["weight"], np.float32)
    session = ort.InferenceSession(str(cached("model.onnx")))
    classes = card["classes"]

    photos = ROOT / "web" / "public" / "samples"
    photos.mkdir(parents=True, exist_ok=True)
    out, wrong = [], []
    for sample_id, title, expect in SAMPLES:
        credit = commons(title)
        crop = square(Image.open(io.BytesIO(get(credit.pop("url")))).convert("RGB"))
        crop.resize((512, 512), Image.LANCZOS).save(photos / f"{sample_id}.jpg", quality=82, optimize=True)

        x = np.asarray(crop.resize((INPUT_SIZE, INPUT_SIZE), Image.BILINEAR), np.float32) / 255
        x = ((x - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)
        logits, features = session.run(["logits", "features"], {"image": x})
        probs = np.exp(logits[0] - logits[0].max())
        probs /= probs.sum()
        top3 = [{"classId": int(i), "prob": round(float(probs[i]), 4)} for i in np.argsort(-probs)[:3]]
        f = features[0]
        m = np.maximum(np.tensordot(weight[top3[0]["classId"]], f, axes=1), 0)
        m = m / m.max() if m.max() > 0 else m

        got = classes[top3[0]["classId"]]
        print(f"{sample_id:16} {got:30} {top3[0]['prob']:.3f}  harapan {expect}")
        if got != expect:
            wrong.append(sample_id)
        out.append(
            {
                "id": sample_id,
                "expected": classes.index(expect),
                "photo": f"/samples/{sample_id}.jpg",
                "credit": credit,
                "top3": top3,
                "cam": [round(float(v), 3) for v in m.flatten()],
                "camSide": int(f.shape[-1]),
            }
        )

    (ROOT / "web" / "src" / "features" / "samples").mkdir(exist_ok=True)
    (ROOT / "web" / "src" / "features" / "samples" / "samples.json").write_text(
        json.dumps({"modelVersion": card["version"], "samples": out}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    (ROOT / "web" / "src" / "features" / "model").mkdir(exist_ok=True)
    (ROOT / "web" / "src" / "features" / "model" / "model-card.json").write_text(
        json.dumps(card, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    # Contoh yang salah tetap ditulis supaya terlihat jujur; skrip hanya memberi tahu.
    if wrong:
        print("Prediksi tidak sesuai harapan:", ", ".join(wrong), file=sys.stderr)
