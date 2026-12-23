"""Deterministic scene/group-level dataset splitting and leakage verification."""

from __future__ import annotations

import json
import random
from collections import defaultdict
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from .annotations import AnnotationValidationResult
from .constants import DEFAULT_RANDOM_SEED, DEFAULT_SPLIT_RATIOS, HAZARD_CLASSES
from .ingestion import IngestedImageRecord


@dataclass(frozen=True)
class SplitLeakageReport:
    passed: bool
    overlapping_scene_groups: tuple[str, ...]
    overlapping_sha256: tuple[str, ...]
    flagged_ungrouped_image_ids: tuple[str, ...]
    notes: tuple[str, ...]


@dataclass(frozen=True)
class SplitBundle:
    seed: int
    ratios: tuple[float, float, float]
    train: tuple[IngestedImageRecord, ...]
    val: tuple[IngestedImageRecord, ...]
    test: tuple[IngestedImageRecord, ...]
    pedestrian_test: tuple[IngestedImageRecord, ...]
    flagged_ungrouped: tuple[IngestedImageRecord, ...]
    leakage_report: SplitLeakageReport


def _assign_group_splits(
    group_keys: list[str],
    ratios: tuple[float, float, float],
    seed: int,
) -> dict[str, str]:
    """Deterministically assign each scene group key to train, val, or test."""
    if not group_keys:
        return {}

    ordered = sorted(group_keys)
    rng = random.Random(seed)
    rng.shuffle(ordered)

    n = len(ordered)
    if n == 1:
        return {ordered[0]: "train"}
    if n == 2:
        return {ordered[0]: "train", ordered[1]: "test"}

    train_ratio, val_ratio, _test_ratio = ratios
    n_val = max(1, round(n * val_ratio))
    n_test = max(1, round(n * (1.0 - train_ratio - val_ratio)))
    n_train = max(1, n - n_val - n_test)
    while n_train + n_val + n_test > n:
        if n_train > 1:
            n_train -= 1
        elif n_val > 1:
            n_val -= 1
        else:
            n_test -= 1

    assignments: dict[str, str] = {}
    for idx, key in enumerate(ordered):
        if idx < n_train:
            assignments[key] = "train"
        elif idx < n_train + n_val:
            assignments[key] = "val"
        else:
            assignments[key] = "test"
    return assignments


def build_scene_splits(
    records: list[IngestedImageRecord],
    *,
    seed: int = DEFAULT_RANDOM_SEED,
    ratios: tuple[float, float, float] = DEFAULT_SPLIT_RATIOS,
) -> SplitBundle:
    """
    Split accepted images strictly by (source_dataset, scene_group_id).
    Images without a valid scene_group_id are flagged rather than silently randomly split.
    """
    if abs(sum(ratios) - 1.0) > 1e-6:
        raise ValueError(f"Split ratios must sum to 1.0, got {ratios}")

    accepted = [r for r in records if r.quality_status == "accepted"]
    flagged_ungrouped: list[IngestedImageRecord] = []
    grouped: dict[str, list[IngestedImageRecord]] = defaultdict(list)

    for rec in accepted:
        if not rec.scene_group_id or rec.scene_group_id == "UNGROUPED":
            flagged_ungrouped.append(rec)
        else:
            group_key = f"{rec.source_dataset}::{rec.scene_group_id}"
            grouped[group_key].append(rec)

    assignments = _assign_group_splits(list(grouped.keys()), ratios, seed)

    train: list[IngestedImageRecord] = []
    val: list[IngestedImageRecord] = []
    test: list[IngestedImageRecord] = []

    for group_key, items in sorted(grouped.items()):
        split_name = assignments[group_key]
        if split_name == "train":
            train.extend(items)
        elif split_name == "val":
            val.extend(items)
        else:
            test.extend(items)

    pedestrian_test = [r for r in test if r.viewpoint == "pedestrian"]
    leakage = verify_split_leakage(train, val, test, flagged_ungrouped)

    return SplitBundle(
        seed=seed,
        ratios=ratios,
        train=tuple(train),
        val=tuple(val),
        test=tuple(test),
        pedestrian_test=tuple(pedestrian_test),
        flagged_ungrouped=tuple(flagged_ungrouped),
        leakage_report=leakage,
    )


def verify_split_leakage(
    train: list[IngestedImageRecord],
    val: list[IngestedImageRecord],
    test: list[IngestedImageRecord],
    flagged_ungrouped: list[IngestedImageRecord],
) -> SplitLeakageReport:
    def scene_set(items: list[IngestedImageRecord]) -> set[str]:
        return {f"{r.source_dataset}::{r.scene_group_id}" for r in items}

    def sha_set(items: list[IngestedImageRecord]) -> set[str]:
        return {r.sha256 for r in items if r.sha256}

    s_train, s_val, s_test = scene_set(train), scene_set(val), scene_set(test)
    h_train, h_val, h_test = sha_set(train), sha_set(val), sha_set(test)

    scene_overlap = sorted((s_train & s_val) | (s_train & s_test) | (s_val & s_test))
    sha_overlap = sorted((h_train & h_val) | (h_train & h_test) | (h_val & h_test))
    flagged_ids = tuple(r.image_id for r in flagged_ungrouped)

    notes: list[str] = []
    distinct_scenes = s_train | s_val | s_test
    if 0 < len(distinct_scenes) < 3:
        notes.append(
            f"Only {len(distinct_scenes)} scene group(s) available; at least 3 distinct scene groups are required for a 3-way train/val/test split."
        )
    if flagged_ids:
        notes.append(
            f"{len(flagged_ids)} accepted image(s) lacked a valid scene_group_id and were withheld from splits."
        )
    if not scene_overlap and not sha_overlap and not flagged_ids:
        notes.append("Zero cross-split scene group or SHA-256 leakage detected.")

    passed = len(scene_overlap) == 0 and len(sha_overlap) == 0
    return SplitLeakageReport(
        passed=passed,
        overlapping_scene_groups=tuple(scene_overlap),
        overlapping_sha256=tuple(sha_overlap),
        flagged_ungrouped_image_ids=flagged_ids,
        notes=tuple(notes),
    )


def summarize_split_distribution(
    items: tuple[IngestedImageRecord, ...],
    annotations_by_id: dict[str, AnnotationValidationResult],
) -> dict[str, Any]:
    class_object_counts = {name: 0 for name in HAZARD_CLASSES}
    empty_label_count = 0
    scenes = {f"{r.source_dataset}::{r.scene_group_id}" for r in items}

    for rec in items:
        ann = annotations_by_id.get(rec.image_id)
        if ann is None or not ann.valid:
            continue
        if ann.is_empty_negative:
            empty_label_count += 1
        for box in ann.boxes:
            class_object_counts[box.class_name] += 1

    return {
        "imageCount": len(items),
        "sceneCount": len(scenes),
        "emptyLabelCount": empty_label_count,
        "pedestrianViewpointCount": sum(1 for r in items if r.viewpoint == "pedestrian"),
        "hardNegativeCount": sum(1 for r in items if r.is_hard_negative),
        "classObjectCounts": class_object_counts,
    }


def save_split_manifests(
    bundle: SplitBundle,
    annotations_by_id: dict[str, AnnotationValidationResult],
    splits_dir: Path,
) -> dict[str, Path]:
    splits_dir.mkdir(parents=True, exist_ok=True)
    written: dict[str, Path] = {}

    for name, records in (
        ("train", bundle.train),
        ("val", bundle.val),
        ("test", bundle.test),
        ("pedestrian_test", bundle.pedestrian_test),
    ):
        out_path = splits_dir / f"{name}_manifest.json"
        payload = {
            "schemaVersion": "1.0.0",
            "split": name,
            "seed": bundle.seed,
            "summary": summarize_split_distribution(records, annotations_by_id),
            "records": [asdict(r) for r in records],
        }
        out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        written[name] = out_path

    leakage_path = splits_dir / "split_leakage_report.json"
    leakage_payload = {
        "schemaVersion": "1.0.0",
        "seed": bundle.seed,
        "ratios": list(bundle.ratios),
        "leakageReport": asdict(bundle.leakage_report),
    }
    leakage_path.write_text(json.dumps(leakage_payload, indent=2), encoding="utf-8")
    written["leakage_report"] = leakage_path
    return written
