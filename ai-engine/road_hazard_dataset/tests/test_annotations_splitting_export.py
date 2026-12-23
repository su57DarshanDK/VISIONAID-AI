"""Tests for 6-class YOLO annotation validation, scene-level splits, reporting, and YOLOX export."""

from __future__ import annotations

from pathlib import Path

from road_hazard_dataset.annotations import (
    find_orphaned_label_files,
    parse_and_validate_yolo_label,
)
from road_hazard_dataset.constants import HAZARD_CLASSES
from road_hazard_dataset.ingestion import IngestedImageRecord
from road_hazard_dataset.registry import load_source_registry, parse_registry_entries
from road_hazard_dataset.reporting import generate_dataset_quality_report
from road_hazard_dataset.splitting import build_scene_splits
from road_hazard_dataset.yolox_export import export_yolox_dataset


def _make_record(
    idx: int,
    scene: str,
    *,
    viewpoint: str = "pedestrian",
    is_hard_negative: bool = False,
) -> IngestedImageRecord:
    return IngestedImageRecord(
        image_id=f"src__{scene}__img{idx:03d}",
        source_dataset="first_party_pedestrian_india",
        scene_group_id=scene,
        original_filename=f"img{idx:03d}.jpg",
        relative_source_path=f"first_party_pedestrian_india/{scene}/img{idx:03d}.jpg",
        processed_path=f"first_party_pedestrian_india/{scene}/src__{scene}__img{idx:03d}.jpg",
        width=640,
        height=480,
        image_format="JPEG",
        exif_orientation_applied=False,
        sha256=f"{idx:064x}",
        perceptual_dhash=f"{idx:016x}",
        license_reference="Project-owned",
        quality_status="accepted",
        rejection_reason=None,
        viewpoint=viewpoint,
        is_hard_negative=is_hard_negative,
        hard_negative_category="road_shadow" if is_hard_negative else None,
    )


def test_yolo_annotation_validation_and_empty_negatives(tmp_path: Path) -> None:
    valid_txt = tmp_path / "valid.txt"
    valid_txt.write_text("0 0.5 0.5 0.2 0.2\n5 0.25 0.75 0.1 0.1\n", encoding="utf-8")
    res = parse_and_validate_yolo_label("valid", valid_txt)
    assert res.valid is True
    assert res.is_empty_negative is False
    assert [b.class_name for b in res.boxes] == ["pothole", "construction_obstacle"]

    empty_txt = tmp_path / "empty.txt"
    empty_txt.write_text("", encoding="utf-8")
    empty_res = parse_and_validate_yolo_label("empty", empty_txt)
    assert empty_res.valid is True
    assert empty_res.is_empty_negative is True

    bad_txt = tmp_path / "bad.txt"
    bad_txt.write_text("6 0.5 0.5 0.2 0.2\n0 1.2 0.5 0.2 0.2\n", encoding="utf-8")
    bad_res = parse_and_validate_yolo_label("bad", bad_txt)
    assert bad_res.valid is False
    assert len(bad_res.errors) == 2

    orphans = find_orphaned_label_files({"valid", "empty"}, tmp_path)
    assert orphans == ["bad.txt"]


def test_scene_split_reproducibility_leakage_and_ungrouped_flagging() -> None:
    records = [
        _make_record(i, f"scene_{i // 2}") for i in range(20)
    ] + [_make_record(99, "UNGROUPED")]

    split_a = build_scene_splits(records, seed=42)
    split_b = build_scene_splits(records, seed=42)

    assert [r.image_id for r in split_a.train] == [r.image_id for r in split_b.train]
    assert [r.image_id for r in split_a.val] == [r.image_id for r in split_b.val]
    assert [r.image_id for r in split_a.test] == [r.image_id for r in split_b.test]
    assert split_a.leakage_report.passed is True
    assert split_a.leakage_report.overlapping_scene_groups == ()
    assert len(split_a.flagged_ungrouped) == 1
    assert split_a.flagged_ungrouped[0].image_id == "src__UNGROUPED__img099"
    assert len(split_a.pedestrian_test) == len(split_a.test)


def test_empty_dataset_report_reports_zeros_honestly() -> None:
    reg_path = Path(__file__).resolve().parents[3] / "data" / "road-hazards" / "manifests" / "source_registry.json"
    entries = parse_registry_entries(load_source_registry(reg_path))
    empty_splits = build_scene_splits([], seed=42)
    report = generate_dataset_quality_report([], {}, empty_splits, entries)

    assert report["counts"]["totalImages"] == 0
    assert report["counts"]["acceptedImages"] == 0
    assert report["missingClasses"] == list(HAZARD_CLASSES)
    assert report["datasetHygieneReadinessScore"]["scoreOutOf100"] == 0.0
    assert len(report["nextSteps"]) >= 1


def test_yolox_export_integrity_and_class_order(tmp_path: Path) -> None:
    records = [_make_record(i, f"scene_{i}") for i in range(10)]
    bundle = build_scene_splits(records, seed=42)
    written = export_yolox_dataset(
        bundle,
        tmp_path / "processed",
        tmp_path / "annotations",
        tmp_path / "exports",
    )
    classes = written["classes"].read_text(encoding="utf-8").splitlines()
    assert tuple(classes) == HAZARD_CLASSES
    assert written["dataset_config"].exists()
    assert written["reproducibility_manifest"].exists()
