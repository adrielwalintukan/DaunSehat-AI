from pathlib import Path

from daunsehat_train.data import load_catalog
from daunsehat_train.sources import SOURCES, lookup, normalize

ROOT = Path(__file__).resolve().parents[1]
CATALOG = load_catalog(ROOT / "class_catalog.json")
KEYS = {c["key"] for c in CATALOG}


def test_catalog_keys_unique_and_crops_known():
    assert len(KEYS) == len(CATALOG)
    assert {c["crop"] for c in CATALOG} == {"rice", "corn", "tomato", "potato", "pepper"}
    for c in CATALOG:
        assert c["key"].startswith(c["crop"] + "_")
        assert c["name"]["id"] and c["symptoms"]["id"] and c["action"]["id"]


def test_every_class_has_a_source_and_every_source_maps_to_catalog():
    mapped = {key for table in SOURCES.values() for key in table.values()}
    assert mapped == KEYS


def test_normalize_ignores_case_and_punctuation():
    assert normalize("Corn_(maize)___Common_rust_") == normalize("corn (maize) common rust")
    assert lookup("rice_bd5")[normalize("normal_leaf")] == "rice_healthy"
