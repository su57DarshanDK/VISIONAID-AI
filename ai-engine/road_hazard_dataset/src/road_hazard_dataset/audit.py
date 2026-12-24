"""Comprehensive non-destructive dataset audit engine (JSON + Markdown reports)."""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from PIL import Image, UnidentifiedImageError

from .annotations import find_orphaned_label_files, parse_and_validate_yolo_label
from .constants import HAZARD_CLASSES
from .ingestion import IngestedImageRecord
from .registry import load_source_registry, validate_source_registry
from .review import load_review_decisions
from .splitting import build_scene_splits


def run_dataset_audit(data_root: Path) -> dict[str, Any]:
    """
    Audit images, annotations, licenses, duplicates, scene groups, and privacy
    without modifying or deleting any source images.
    """
    reg_path = data_root / "manifests" / "source_registry.json"
    ing_path = data_root / "manifests" / "ingestion_manifest.json"
    priv_path = data_root / "reports" / "privacy_review_report.json"
    ann_dir = data_root / "annotations"
    proc_dir = data_root / "processed"

    reg_data = load_source_registry(reg_path) if reg_path.exists() else {"sources": []}
    reg_val = validate_source_registry(reg_data) if reg_path.exists() else None
    approved_sources = set(reg_val.approved_sources) if reg_val else set()

    records: list[IngestedImageRecord] = []
    if ing_path.exists():
        raw_ing = json.loads(ing_path.read_text(encoding="utf-8"))
        records = [IngestedImageRecord(**item) for item in raw_ing.get("records", [])]

    reviews = load_review_decisions(data_root / "manifests" / "review_decisions.json")

    accepted = [r for r in records if r.quality_status == "accepted"]
    rejected = [r for r in records if r.quality_status == "rejected"]
    licensed_accepted = [r for r in accepted if r.source_dataset in approved_sources]

    decode_ok = 0
    decode_errors: list[str] = []
    missing_scene_ids: list[str] = []
    missing_attribution: list[str] = []

    for rec in accepted:
        if not rec.scene_group_id or rec.scene_group_id == "UNGROUPED":
            missing_scene_ids.append(rec.image_id)
        if not rec.license_reference or rec.license_reference == "UNAPPROVED_OR_UNKNOWN":
            missing_attribution.append(rec.image_id)
        if not rec.processed_path:
            decode_errors.append(f"{rec.image_id}: missing processed_path")
            continue
        img_p = proc_dir / rec.processed_path
        try:
            with Image.open(img_p) as img:
                img.verify()
            decode_ok += 1
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            decode_errors.append(f"{rec.image_id}: {exc}")

    accepted_ids = {r.image_id for r in accepted}
    orphans = find_orphaned_label_files(accepted_ids, ann_dir)

    missing_annotations: list[str] = []
    invalid_annotations: dict[str, list[str]] = {}
    valid_annotated_images = 0
    empty_negative_files = 0
    approved_empty_negatives = 0
    ambiguous_ignored = 0
    boxes_by_class: dict[str, int] = {c: 0 for c in HAZARD_CLASSES}
    anns_by_id = {}

    for rec in accepted:
        rev = reviews.get(rec.image_id)
        is_ambig = bool(rev and rev.annotation_review_status == "ambiguous_ignore")
        if is_ambig:
            ambiguous_ignored += 1
        lbl_p = ann_dir / f"{rec.image_id}.txt"
        res = parse_and_validate_yolo_label(rec.image_id, lbl_p, is_ambiguous_ignored=is_ambig)
        anns_by_id[rec.image_id] = res
        if not lbl_p.exists():
            missing_annotations.append(rec.image_id)
            continue
        if not res.valid:
            invalid_annotations[rec.image_id] = list(res.errors)
            continue
        if res.is_empty_negative:
            empty_negative_files += 1
            if rev and rev.annotation_review_status == "approved":
                approved_empty_negatives += 1
        else:
            valid_annotated_images += 1
            for b in res.boxes:
                boxes_by_class[b.class_name] += 1

    # Privacy summary
    face_det_available = False
    if priv_path.exists():
        priv_json = json.loads(priv_path.read_text(encoding="utf-8"))
        face_det_available = bool(priv_json.get("faceDetectorAvailable", False))

    privacy_cleared = sum(
        1
        for r in accepted
        if (rev := reviews.get(r.image_id))
        and rev.privacy_review_status in ("cleared_no_pii", "cleared_anonymized")
    )
    hard_neg_approved = sum(
        1
        for r in accepted
        if (rev := reviews.get(r.image_id))
        and rev.is_hard_negative
        and rev.annotation_review_status == "approved"
    )

    bundle = build_scene_splits(records, seed=42)
    distinct_scenes = len({f"{r.source_dataset}::{r.scene_group_id}" for r in accepted})

    exact_dups = sum(1 for r in rejected if (r.rejection_reason or "").startswith("exact_duplicate_of:"))
    near_dups = sum(1 for r in rejected if (r.rejection_reason or "").startswith("near_duplicate_of:"))
    rejection_counts = dict(sorted(Counter(r.rejection_reason or "unknown" for r in rejected).items()))

    return {
        "schemaVersion": "1.0.0",
        "images": {
            "totalIngestedRecords": len(records),
            "accepted": len(accepted),
            "rejected": len(rejected),
            "approvedByLicence": len(licensed_accepted),
            "decodedSuccessfully": decode_ok,
            "decodeErrors": decode_errors,
            "exactDuplicates": exact_dups,
            "nearDuplicates": near_dups,
            "rejectionReasonDistribution": rejection_counts,
        },
        "annotations": {
            "validWithBoxes": valid_annotated_images,
            "emptyNegativeFiles": empty_negative_files,
            "approvedEmptyNegatives": approved_empty_negatives,
            "ambiguousIgnored": ambiguous_ignored,
            "missingAnnotations": missing_annotations,
            "orphanAnnotationFiles": orphans,
            "invalidAnnotations": invalid_annotations,
            "boxesByClass": boxes_by_class,
        },
        "provenanceAndScenes": {
            "registryValid": bool(reg_val.valid) if reg_val else False,
            "approvedSources": sorted(approved_sources),
            "distinctSceneGroups": distinct_scenes,
            "missingSceneGroupIds": missing_scene_ids,
            "missingAttributionIds": missing_attribution,
            "splitLeakagePassed": bundle.leakage_report.passed,
            "readyFor3WaySplit": distinct_scenes >= 3 and bundle.leakage_report.passed,
        },
        "privacyAndReview": {
            "faceDetectorAvailable": face_det_available,
            "manuallyClearedPrivacyCount": privacy_cleared,
            "pendingPrivacyReviewCount": len(accepted) - privacy_cleared,
            "approvedHardNegativeCount": hard_neg_approved,
        },
    }


def save_dataset_audit_report(audit: dict[str, Any], json_path: Path, md_path: Path) -> None:
    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(audit, indent=2) + "\n", encoding="utf-8")

    imgs = audit["images"]
    anns = audit["annotations"]
    prov = audit["provenanceAndScenes"]
    priv = audit["privacyAndReview"]
    lines = [
        "# Road Hazard Dataset Audit Report",
        "",
        "## Image & Duplicate Checks",
        f"- Accepted: **{imgs['accepted']}** / Total records: **{imgs['totalIngestedRecords']}** (Rejected: {imgs['rejected']})",
        f"- Approved by Licence: **{imgs['approvedByLicence']}** | Decoded OK: **{imgs['decodedSuccessfully']}**",
        f"- Exact Duplicates: **{imgs['exactDuplicates']}** | Near Duplicates: **{imgs['nearDuplicates']}**",
        "",
        "## Annotation Checks",
        f"- Valid with Boxes: **{anns['validWithBoxes']}** | Empty Negative Files: **{anns['emptyNegativeFiles']}** (Approved: {anns['approvedEmptyNegatives']})",
        f"- Ambiguous Ignored: **{anns['ambiguousIgnored']}** | Missing: **{len(anns['missingAnnotations'])}** | Orphans: **{len(anns['orphanAnnotationFiles'])}** | Invalid: **{len(anns['invalidAnnotations'])}**",
        "",
        "## Boxes by Class",
    ]
    for cls, cnt in anns["boxesByClass"].items():
        lines.append(f"- `{cls}`: **{cnt}**")
    lines.extend(
        [
            "",
            "## Provenance, Scenes & Privacy",
            f"- Distinct Scene Groups: **{prov['distinctSceneGroups']}** | Ready for 3-Way Split: **{prov['readyFor3WaySplit']}** | Leakage Passed: **{prov['splitLeakagePassed']}**",
            f"- Face Detector Available: **{priv['faceDetectorAvailable']}** | Privacy Cleared: **{priv['manuallyClearedPrivacyCount']}** | Pending Privacy Review: **{priv['pendingPrivacyReviewCount']}**",
            f"- Approved Hard Negatives: **{priv['approvedHardNegativeCount']}**",
        ]
    )
    md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
