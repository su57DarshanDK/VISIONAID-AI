"""Shared constants for the Phase 5.2 road hazard dataset pipeline."""

from __future__ import annotations

HAZARD_CLASSES: tuple[str, ...] = (
    "pothole",
    "open_drain",
    "uncovered_manhole",
    "broken_footpath",
    "road_debris",
    "construction_obstacle",
)

CLASS_TO_ID: dict[str, int] = {name: idx for idx, name in enumerate(HAZARD_CLASSES)}

HARD_NEGATIVE_CATEGORIES: tuple[str, ...] = (
    "road_shadow",
    "flat_puddle",
    "wet_asphalt",
    "oil_stain",
    "road_marking",
    "intact_manhole_cover",
    "intact_drain_slab_or_grate",
    "normal_paving_blocks",
    "tactile_paving",
    "repair_patch",
    "ordinary_street_furniture",
)

SUPPORTED_IMAGE_EXTENSIONS: frozenset[str] = frozenset(
    {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
)

DEFAULT_MIN_WIDTH = 320
DEFAULT_MIN_HEIGHT = 240
DEFAULT_NEAR_DUPLICATE_HAMMING_THRESHOLD = 5

DEFAULT_SPLIT_RATIOS: tuple[float, float, float] = (0.70, 0.15, 0.15)
DEFAULT_RANDOM_SEED = 42

DATASET_SUBDIRS: tuple[str, ...] = (
    "raw",
    "staging",
    "processed",
    "annotations",
    "splits",
    "manifests",
    "reports",
    "exports",
)
