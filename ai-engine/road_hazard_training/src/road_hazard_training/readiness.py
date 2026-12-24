"""Dataset readiness audit and training gate validator for Phase 5.3."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

HAZARD_CLASSES: tuple[str, ...] = (
    "pothole",
    "open_drain",
    "uncovered_manhole",
    "broken_footpath",
    "road_debris",
    "construction_obstacle",
)


@dataclass(frozen=True)
class DatasetReadinessReport:
    schema_version: str
    images_acquired: int
    images_approved_by_licence: int
    total_accepted_images: int
    total_rejected_images: int
    images_passing_privacy_review: int
    images_actually_reviewed: int
    images_pending_review: int
    images_requiring_redaction: int
    images_with_corrected_annotations: int
    images_with_valid_annotations: int
    images_with_approved_empty_negatives: int
    hard_negative_count: int
    exact_duplicates: int
    near_duplicates: int
    approved_sources: tuple[str, ...]
    excluded_unapproved_sources: tuple[str, ...]
    objects_per_class: dict[str, int]
    per_class_readiness: dict[str, dict[str, Any]]
    missing_classes: tuple[str, ...]
    distinct_scene_groups: int
    ready_for_3way_split: bool
    leakage_passed: bool
    face_detector_available: bool
    manual_privacy_review_required: bool
    ready_for_six_class_training: bool
    ready_for_pipeline_smoke_test: bool
    blockers: tuple[str, ...]
    limitations: tuple[str, ...]


def evaluate_dataset_readiness(data_root: Path) -> DatasetReadinessReport:
    """
    Audit the prepared dataset under `data_root` and enforce strict training gates.
    Excludes any source not marked `approvedForTraining: true` in `source_registry.json`.
    """
    registry_path = data_root / "manifests" / "source_registry.json"
    ingestion_path = data_root / "manifests" / "ingestion_manifest.json"
    quality_path = data_root / "reports" / "dataset_quality_report.json"
    privacy_path = data_root / "reports" / "privacy_review_report.json"
    reviews_path = data_root / "manifests" / "review_decisions.json"

    blockers: list[str] = []
    limitations: list[str] = []

    approved_sources: list[str] = []
    excluded_sources: list[str] = []
    if registry_path.exists():
        reg = json.loads(registry_path.read_text(encoding="utf-8"))
        for src in reg.get("sources", []):
            ds_id = str(src.get("datasetId", "unknown"))
            if bool(src.get("approvedForTraining")) and src.get("licenseVerificationStatus") == "verified":
                approved_sources.append(ds_id)
            else:
                excluded_sources.append(ds_id)
    else:
        blockers.append(f"Missing source registry: {registry_path.as_posix()}")

    if not quality_path.exists() or not ingestion_path.exists():
        blockers.append("Missing ingestion_manifest.json or dataset_quality_report.json.")
        return DatasetReadinessReport(
            schema_version="1.0.0",
            images_acquired=0,
            images_approved_by_licence=0,
            total_accepted_images=0,
            total_rejected_images=0,
            images_passing_privacy_review=0,
            images_actually_reviewed=0,
            images_pending_review=0,
            images_requiring_redaction=0,
            images_with_corrected_annotations=0,
            images_with_valid_annotations=0,
            images_with_approved_empty_negatives=0,
            hard_negative_count=0,
            exact_duplicates=0,
            near_duplicates=0,
            approved_sources=tuple(approved_sources),
            excluded_unapproved_sources=tuple(excluded_sources),
            objects_per_class={c: 0 for c in HAZARD_CLASSES},
            per_class_readiness={
                c: {"boxCount": 0, "ready": False, "reason": "Dataset not ingested yet."}
                for c in HAZARD_CLASSES
            },
            missing_classes=HAZARD_CLASSES,
            distinct_scene_groups=0,
            ready_for_3way_split=False,
            leakage_passed=False,
            face_detector_available=False,
            manual_privacy_review_required=True,
            ready_for_six_class_training=False,
            ready_for_pipeline_smoke_test=False,
            blockers=tuple(blockers),
            limitations=("Dataset has not been ingested/reported yet.",),
        )

    quality: dict[str, Any] = json.loads(quality_path.read_text(encoding="utf-8"))
    ingestion: dict[str, Any] = json.loads(ingestion_path.read_text(encoding="utf-8"))
    counts = quality.get("counts", {})
    total_acquired = int(counts.get("totalImages", 0))
    accepted_images = int(counts.get("acceptedImages", 0))
    rejected_images = int(counts.get("rejectedImages", 0))
    exact_dups = int(counts.get("exactDuplicates", 0))
    near_dups = int(counts.get("nearDuplicates", 0))
    hard_negatives = int(counts.get("hardNegativeImages", 0))

    approved_set = set(approved_sources)
    images_approved_by_licence = sum(
        1
        for r in ingestion.get("records", [])
        if r.get("quality_status") == "accepted" and r.get("source_dataset") in approved_set
    )

    ann_comp = quality.get("annotationCompletion", {})
    valid_annotated_imgs = int(ann_comp.get("annotatedWithBoxes", 0))

    privacy_cleared_count = 0
    actually_reviewed_count = 0
    requiring_redaction_count = 0
    approved_empty_negs = 0
    approved_hard_negs = hard_negatives
    if reviews_path.exists():
        rev_data = json.loads(reviews_path.read_text(encoding="utf-8"))
        for dec in rev_data.get("decisions", []):
            priv_status = dec.get("privacy_review_status")
            ann_status = dec.get("annotation_review_status")
            if priv_status in ("cleared", "cleared_no_pii", "cleared_anonymized"):
                privacy_cleared_count += 1
            if priv_status == "requires_redaction":
                requiring_redaction_count += 1
            if ann_status in ("reviewed", "approved", "ambiguous_ignore", "rejected"):
                actually_reviewed_count += 1
            if dec.get("is_hard_negative") and ann_status == "approved":
                approved_hard_negs += 1
                approved_empty_negs += 1

    pending_review_count = max(0, accepted_images - actually_reviewed_count)
    corrected_ids: set[str] = set()
    audit_log_path = data_root / "annotations" / "_audit_log.jsonl"
    if audit_log_path.exists():
        for line in audit_log_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
                img_key = entry.get("imageId") or entry.get("image_id")
                if img_key:
                    corrected_ids.add(str(img_key))
            except json.JSONDecodeError:
                continue
    corrected_annotations_count = len(corrected_ids)

    objects_per_class = {
        cls: int(quality.get("annotatedObjectsPerClass", {}).get(cls, 0))
        for cls in HAZARD_CLASSES
    }
    missing_classes = tuple(cls for cls, cnt in objects_per_class.items() if cnt == 0)

    split_info = quality.get("splitReadiness", {})
    distinct_scenes = int(split_info.get("distinctSceneGroups", 0))
    ready_3way = bool(split_info.get("readyFor3WaySplit", False))
    leakage_passed = bool(split_info.get("leakagePassed", False))

    face_det_available = False
    if privacy_path.exists():
        priv = json.loads(privacy_path.read_text(encoding="utf-8"))
        face_det_available = bool(priv.get("faceDetectorAvailable", False))

    if missing_classes:
        blockers.append(
            f"Missing annotations for {len(missing_classes)}/6 classes: {', '.join(missing_classes)}."
        )
    if not ready_3way:
        blockers.append(
            f"Insufficient distinct scene groups ({distinct_scenes} < 3) for a 3-way train/val/test split."
        )
    if not leakage_passed:
        blockers.append("Split leakage check did not pass.")
    if hard_negatives == 0:
        limitations.append("Zero hard-negative background images (shadows, puddles, intact covers).")
    if not face_det_available:
        limitations.append(
            "Automated face detector unavailable; manual face and license-plate privacy review required."
        )
    if "rdd2022_india" in excluded_sources:
        limitations.append(
            "RDD2022 staged pilot (50 images / 110 D40 boxes) is excluded because approvedForTraining=false."
        )

    if privacy_cleared_count == 0 and accepted_images > 0:
        blockers.append("Zero images have completed manual privacy review.")

    per_class_readiness: dict[str, dict[str, Any]] = {}
    for cls in HAZARD_CLASSES:
        cnt = objects_per_class[cls]
        if cnt == 0:
            per_class_readiness[cls] = {
                "boxCount": 0,
                "ready": False,
                "reason": "Zero training-approved annotations available.",
            }
        elif not ready_3way:
            per_class_readiness[cls] = {
                "boxCount": cnt,
                "ready": False,
                "reason": "Insufficient distinct scene groups (< 3) for independent train/val/test split.",
            }
        elif cnt < 100:
            per_class_readiness[cls] = {
                "boxCount": cnt,
                "ready": False,
                "reason": f"Below initial 100-box acquisition target ({cnt} boxes).",
            }
        else:
            per_class_readiness[cls] = {
                "boxCount": cnt,
                "ready": True,
                "reason": "Meets initial acquisition & split criteria.",
            }

    ready_six_class = (
        accepted_images >= 600
        and len(missing_classes) == 0
        and ready_3way
        and leakage_passed
        and privacy_cleared_count > 0
    )
    ready_smoke = accepted_images >= 10 and leakage_passed

    return DatasetReadinessReport(
        schema_version="1.0.0",
        images_acquired=total_acquired,
        images_approved_by_licence=images_approved_by_licence,
        total_accepted_images=accepted_images,
        total_rejected_images=rejected_images,
        images_passing_privacy_review=privacy_cleared_count,
        images_actually_reviewed=actually_reviewed_count,
        images_pending_review=pending_review_count,
        images_requiring_redaction=requiring_redaction_count,
        images_with_corrected_annotations=corrected_annotations_count,
        images_with_valid_annotations=valid_annotated_imgs,
        images_with_approved_empty_negatives=approved_empty_negs,
        hard_negative_count=approved_hard_negs,
        exact_duplicates=exact_dups,
        near_duplicates=near_dups,
        approved_sources=tuple(approved_sources),
        excluded_unapproved_sources=tuple(excluded_sources),
        objects_per_class=objects_per_class,
        per_class_readiness=per_class_readiness,
        missing_classes=missing_classes,
        distinct_scene_groups=distinct_scenes,
        ready_for_3way_split=ready_3way,
        leakage_passed=leakage_passed,
        face_detector_available=face_det_available,
        manual_privacy_review_required=not face_det_available,
        ready_for_six_class_training=ready_six_class,
        ready_for_pipeline_smoke_test=ready_smoke,
        blockers=tuple(blockers),
        limitations=tuple(limitations),
    )


def save_readiness_report(report: DatasetReadinessReport, output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(asdict(report), indent=2) + "\n", encoding="utf-8")
