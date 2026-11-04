"""Nama folder kelas di tiap dataset -> `key` di class_catalog.json.

Folder PlantVillage (raw/color) dan PlantDoc (train/, test/) dicek dari repo GitHub-nya.
Folder dua dataset padi belum dilihat langsung; `scan_source` melaporkan folder yang
tidak dikenal, jadi bila namanya beda, tambahkan di sini setelah melihat isi arsipnya.
"""

import re

SOURCES: dict[str, dict[str, str]] = {
    "plantvillage": {
        "Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot": "corn_gray_leaf_spot",
        "Corn_(maize)___Common_rust_": "corn_common_rust",
        "Corn_(maize)___Northern_Leaf_Blight": "corn_northern_leaf_blight",
        "Corn_(maize)___healthy": "corn_healthy",
        "Potato___Early_blight": "potato_early_blight",
        "Potato___Late_blight": "potato_late_blight",
        "Potato___healthy": "potato_healthy",
        "Tomato___Bacterial_spot": "tomato_bacterial_spot",
        "Tomato___Early_blight": "tomato_early_blight",
        "Tomato___Late_blight": "tomato_late_blight",
        "Tomato___Leaf_Mold": "tomato_leaf_mold",
        "Tomato___Septoria_leaf_spot": "tomato_septoria_leaf_spot",
        "Tomato___Spider_mites Two-spotted_spider_mite": "tomato_spider_mites",
        "Tomato___Target_Spot": "tomato_target_spot",
        "Tomato___Tomato_Yellow_Leaf_Curl_Virus": "tomato_yellow_leaf_curl_virus",
        "Tomato___Tomato_mosaic_virus": "tomato_mosaic_virus",
        "Tomato___healthy": "tomato_healthy",
        "Pepper,_bell___Bacterial_spot": "pepper_bacterial_spot",
        "Pepper,_bell___healthy": "pepper_healthy",
    },
    "plantdoc": {
        "Corn Gray leaf spot": "corn_gray_leaf_spot",
        "Corn rust leaf": "corn_common_rust",
        "Corn leaf blight": "corn_northern_leaf_blight",
        "Potato leaf early blight": "potato_early_blight",
        "Potato leaf late blight": "potato_late_blight",
        "Tomato leaf bacterial spot": "tomato_bacterial_spot",
        "Tomato Early blight leaf": "tomato_early_blight",
        "Tomato leaf late blight": "tomato_late_blight",
        "Tomato mold leaf": "tomato_leaf_mold",
        "Tomato Septoria leaf spot": "tomato_septoria_leaf_spot",
        "Tomato two spotted spider mites leaf": "tomato_spider_mites",
        "Tomato leaf yellow virus": "tomato_yellow_leaf_curl_virus",
        "Tomato leaf mosaic virus": "tomato_mosaic_virus",
        "Tomato leaf": "tomato_healthy",
        "Bell_pepper leaf spot": "pepper_bacterial_spot",
        "Bell_pepper leaf": "pepper_healthy",
    },
    # Sethy dkk., "Rice Leaf Disease Image Samples" (Mendeley fwcj7stb8r v2).
    "rice_sethy": {
        "Bacterialblight": "rice_bacterial_blight",
        "Blast": "rice_blast",
        "Brownspot": "rice_brown_spot",
        "Tungro": "rice_tungro",
    },
    # RiceLeafDisease-BD5, foto lapangan (Mendeley sjkptpgv79 v1).
    # Narrow Brown Spot dan Sheath Blight sengaja tidak dipakai (bukan kelas MVP).
    "rice_bd5": {
        "Blast": "rice_blast",
        "Tungro": "rice_tungro",
        "Normal Leaf": "rice_healthy",
    },
}

# Foto lapangan; split test-nya masuk set uji lapangan (Docs/model-training.md §5).
FIELD_SOURCES = frozenset({"plantdoc", "rice_bd5"})

# Folder dataset yang diketahui tapi sengaja dilewati, supaya tidak dilaporkan sebagai "tidak dikenal".
IGNORED = {"rice_bd5": {"Narrow Brown Spot", "Sheath Blight"}}


def normalize(name: str) -> str:
    """Bandingkan nama folder tanpa peduli huruf besar, spasi, garis bawah, dan tanda baca."""
    return re.sub(r"[^a-z0-9]", "", name.lower())


def lookup(source: str) -> dict[str, str]:
    return {normalize(folder): key for folder, key in SOURCES[source].items()}
