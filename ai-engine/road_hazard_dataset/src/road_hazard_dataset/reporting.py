"""Dataset balance, hard-negative, and data-hygiene quality reporting."""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from .annotations import AnnotationValidationResult
from .constants import HARD_NEGATIVE_CATEGORIES, HAZARD_CLASSES
from .ingestion import IngestedImageRecord
from .registry import DatasetSourceEntry
from .splitting import SplitBundle, summarize_split_distribution


def _bucket_bbox_area(norm_area: float) -> str:
    # Approximate relative area buckets against 416x416 (small < 32^2, medium < 96^2)
    if norm_area < (32 * 32) / (416 * 416):
        return "small"
    if norm_area < (96 * 96) / (416 * 416):
        return "medium"
    return "large"


def generate_dataset_quality_report(
    records: list[IngestedImageRecord],
    annotations_by_id: dict[str, AnnotationValidationResult],
    split_bundle: SplitBundle,
    registry_entries: list[DatasetSourceEntry],
) -> dict[str, Any]:
    """
    Build an honest, deterministic dataset balance and quality report.
    Reports exact zeros and next steps when no real images are present.
    """
    accepted = [r for r in records if r.quality_status == "accepted"]
    rejected = [r for r in records if r.quality_status == "rejected"]

    exact_dups = sum(
        1 for r in rejected if (r.rejection_reason or "").startswith("exact_duplicate_of:")
    )
    near_dups = sum(
        1 for r in rejected if (r.rejection_reason or "").startswith("near_duplicate_of:")
    )

    objects_per_class: dict[str, int] = {name: 0 for name in HAZARD_CLASSES}
    images_per_class: dict[str, int] = {name: 0 for name in HAZARD_CLASSES}
    bbox_size_dist: dict[str, int] = {"small": 0, "medium": 0, "large": 0}
    empty_label_images = 0

    for rec in accepted:
        ann = annotations_by_id.get(rec.image_id)
        if ann is None or not ann.valid:
            continue
        if ann.is_empty_negative:
            empty_label_images += 1
        seen_classes_in_image: set[str] = set()
        for box in ann.boxes:
            objects_per_class[box.class_name] += 1
            seen_classes_in_image.add(box.class_name)
            bbox_size_dist[_bucket_bbox_area(box.width * box.height)] += 1
        for cls_name in seen_classes_in_image:
            images_per_class[cls_name] += 1

    resolution_dist = dict(
        sorted(Counter(f"{r.width}x{r.height}" for r in accepted if r.width and r.height).items())
    )
    source_dist = dict(sorted(Counter(r.source_dataset for r in accepted).items()))
    scene_dist = dict(
        sorted(Counter(f"{r.source_dataset}::{r.scene_group_id}" for r in accepted).items())
    )
    rejection_dist = dict(
        sorted(Counter(r.rejection_reason or "unknown" for r in rejected).items())
    )

    hard_neg_records = [r for r in accepted if r.is_hard_negative]
    hard_neg_categories: dict[str, int] = {cat: 0 for cat in HARD_NEGATIVE_CATEGORIES}
    for r in hard_neg_records:
        if r.hard_negative_category in hard_neg_categories:
            hard_neg_categories[r.hard_negative_category] += 1

    orientation_dist = dict(sorted(Counter(r.capture_orientation for r in accepted).items()))
    session_dist = dict(sorted(Counter(r.collection_session for r in accepted).items()))
    lighting_dist = dict(sorted(Counter(r.lighting_condition for r in accepted).items()))
    weather_dist = dict(sorted(Counter(r.weather_condition for r in accepted).items()))
    privacy_dist = dict(sorted(Counter(r.privacy_review_status for r in accepted).items()))

    annotated_with_boxes = 0
    invalid_annotations = 0
    pending_annotations = 0
    for rec in accepted:
        ann = annotations_by_id.get(rec.image_id)
        if ann is None:
            pending_annotations += 1
        elif not ann.valid:
            invalid_annotations += 1
        elif not ann.is_empty_negative:
            annotated_with_boxes += 1

    completed_annotations = annotated_with_boxes + empty_label_images
    completion_pct = (
        round(100.0 * completed_annotations / len(accepted), 2) if accepted else 0.0
    )

    distinct_scenes = len(scene_dist)
    split_ready = (
        len(accepted) >= 3
        and distinct_scenes >= 3
        and split_bundle.leakage_report.passed
        and len(split_bundle.flagged_ungrouped) == 0
    )

    missing_classes = [name for name, cnt in objects_per_class.items() if cnt == 0]

    license_status = {
        entry.dataset_id: {
            "licenseVerificationStatus": entry.license_verification_status,
            "approvedForTraining": entry.approved_for_training,
            "imageLicense": entry.image_license,
            "shareAlikeRequired": entry.share_alike_required,
        }
        for entry in registry_entries
    }

    # Documented data-hygiene score (0..100): measures pipeline completeness & balance ONLY,
    # NEVER model accuracy or real-world safety.
    if len(accepted) == 0:
        hygiene_score = 0.0
    else:
        class_coverage = (len(HAZARD_CLASSES) - len(missing_classes)) / len(HAZARD_CLASSES)
        hard_neg_ratio = min(1.0, (len(hard_neg_records) / max(1, len(accepted))) / 0.20)
        leakage_ok = 1.0 if split_bundle.leakage_report.passed else 0.0
        ped_present = 1.0 if any(r.viewpoint == "pedestrian" for r in accepted) else 0.0
        hygiene_score = round(
            100.0 * (0.40 * class_coverage + 0.25 * hard_neg_ratio + 0.20 * leakage_ok + 0.15 * ped_present),
            2,
        )

    next_steps: list[str] = []
    if len(accepted) == 0:
        next_steps.append(
            "No accepted images present yet. Verify source licenses in source_registry.json and place consented/licensed images under data/road-hazards/raw/<dataset_id>/<scene_group_id>/."
        )
    if missing_classes:
        next_steps.append(
            f"Collect and annotate pedestrian-viewpoint examples for missing classes: {', '.join(missing_classes)}."
        )
    if len(hard_neg_records) == 0:
        next_steps.append(
            "Add hard-negative background scenes (shadows, flat puddles, intact manhole covers, normal paving) to reduce false positives."
        )

    return {
        "schemaVersion": "1.0.0",
        "counts": {
            "totalImages": len(records),
            "acceptedImages": len(accepted),
            "rejectedImages": len(rejected),
            "exactDuplicates": exact_dups,
            "nearDuplicates": near_dups,
            "emptyLabelImages": empty_label_images,
            "hardNegativeImages": len(hard_neg_records),
        },
        "annotatedObjectsPerClass": objects_per_class,
        "imagesPerClass": images_per_class,
        "missingClasses": missing_classes,
        "boundingBoxSizeDistribution": bbox_size_dist,
        "resolutionDistribution": resolution_dist,
        "sourceDatasetDistribution": source_dist,
        "sceneDistribution": scene_dist,
        "collectionSessionDistribution": session_dist,
        "captureOrientationDistribution": orientation_dist,
        "lightingDistribution": lighting_dist,
        "weatherDistribution": weather_dist,
        "annotationCompletion": {
            "totalAccepted": len(accepted),
            "annotatedWithBoxes": annotated_with_boxes,
            "emptyNegativeLabels": empty_label_images,
            "pendingOrMissing": pending_annotations,
            "invalidLabels": invalid_annotations,
            "completionPercent": completion_pct,
        },
        "privacyReviewSummary": privacy_dist,
        "splitReadiness": {
            "readyFor3WaySplit": split_ready,
            "distinctSceneGroups": distinct_scenes,
            "leakagePassed": split_bundle.leakage_report.passed,
            "flaggedUngroupedCount": len(split_bundle.flagged_ungrouped),
        },
        "rejectionReasonDistribution": rejection_dist,
        "hardNegativeCategoryDistribution": hard_neg_categories,
        "splitDistributions": {
            "train": summarize_split_distribution(split_bundle.train, annotations_by_id),
            "val": summarize_split_distribution(split_bundle.val, annotations_by_id),
            "test": summarize_split_distribution(split_bundle.test, annotations_by_id),
            "pedestrian_test": summarize_split_distribution(
                split_bundle.pedestrian_test, annotations_by_id
            ),
            "flaggedUngroupedCount": len(split_bundle.flagged_ungrouped),
            "leakagePassed": split_bundle.leakage_report.passed,
        },
        "licenseStatus": license_status,
        "datasetHygieneReadinessScore": {
            "scoreOutOf100": hygiene_score,
            "formula": "40% class_coverage + 25% hard_negative_ratio(target>=20%) + 20% split_leakage_passed + 15% pedestrian_viewpoint_present",
            "disclaimer": "Measures dataset pipeline completeness and balance ONLY. Does NOT represent model detection accuracy or real-world safety.",
        },
        "nextSteps": next_steps,
    }


def save_quality_report(report: dict[str, Any], json_path: Path, md_path: Path | None = None) -> None:
    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    if md_path is not None:
        counts = report["counts"]
        lines = [
            "# Road Hazard Dataset Quality & Balance Report",
            "",
            f"- **Total Images:** {counts['totalImages']}",
            f"- **Accepted Images:** {counts['acceptedImages']}",
            f"- **Rejected Images:** {counts['rejectedImages']}",
            f"- **Exact Duplicates:** {counts['exactDuplicates']}",
            f"- **Near Duplicates:** {counts['nearDuplicates']}",
            f"- **Empty-Label Negative Images:** {counts['emptyLabelImages']}",
            f"- **Hard-Negative Images:** {counts['hardNegativeImages']}",
            f"- **Missing Classes:** {', '.join(report['missingClasses']) or 'None'}",
            f"- **Data-Hygiene Readiness Score:** {report['datasetHygieneReadinessScore']['scoreOutOf100']} / 100 "
            f"*(NOT a model accuracy metric)*",
            "",
            "## Next Steps",
            "",
        ]
        for step in report["nextSteps"] or ["Dataset ready for Phase 5.4 YOLOX training experiments."]:
            lines.append(f"- {step}")
        md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
