"""Review inventory generation and live curation dashboard statistics (Phase 5.6)."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from .annotations import parse_and_validate_yolo_label
from .constants import HARD_NEGATIVE_CATEGORIES, HAZARD_CLASSES
from .ingestion import IngestedImageRecord
from .registry import load_source_registry, validate_source_registry
from .review import PRIVACY_CLEARED_STATUSES, load_review_decisions


@dataclass(frozen=True)
class ReviewInventoryRecord:
    image_id: str
    image_filename: str
    source_dataset: str
    scene_group_id: str
    width: int | None
    height: int | None
    annotation_status: str
    existing_box_count: int
    privacy_review_status: str
    hard_negative_review_status: str
    human_review_status: str
    reviewer_notes: str
    last_review_timestamp: str | None


def build_review_inventory(data_root: Path, *, save: bool = True) -> list[ReviewInventoryRecord]:
    """
    Build a PII-free review inventory across all accepted, licence-approved images.
    Never marks unreviewed images as reviewed.
    """
    reg_path = data_root / "manifests" / "source_registry.json"
    ing_path = data_root / "manifests" / "ingestion_manifest.json"
    dec_path = data_root / "manifests" / "review_decisions.json"
    ann_dir = data_root / "annotations"

    approved_sources: set[str] = set()
    if reg_path.exists():
        reg_val = validate_source_registry(load_source_registry(reg_path))
        approved_sources = set(reg_val.approved_sources)

    records: list[IngestedImageRecord] = []
    if ing_path.exists():
        raw_ing = json.loads(ing_path.read_text(encoding="utf-8"))
        records = [
            IngestedImageRecord(**r)
            for r in raw_ing.get("records", [])
            if r.get("quality_status") == "accepted" and r.get("source_dataset") in approved_sources
        ]

    reviews = load_review_decisions(dec_path)
    inventory: list[ReviewInventoryRecord] = []

    for rec in records:
        lbl_path = ann_dir / f"{rec.image_id}.txt"
        ann = parse_and_validate_yolo_label(rec.image_id, lbl_path)
        if not lbl_path.exists():
            ann_status = "missing"
        elif not ann.valid:
            ann_status = "invalid"
        elif ann.is_empty_negative:
            ann_status = "empty_negative"
        else:
            ann_status = "valid_boxes"

        rev = reviews.get(rec.image_id)
        if rev:
            hn_status = (
                f"approved:{rev.hard_negative_category}"
                if (rev.is_hard_negative and rev.annotation_review_status == "approved")
                else ("flagged" if rev.is_hard_negative else "not_hard_negative")
            )
        else:
            hn_status = "pending"

        inventory.append(
            ReviewInventoryRecord(
                image_id=rec.image_id,
                image_filename=rec.original_filename,
                source_dataset=rec.source_dataset,
                scene_group_id=rec.scene_group_id,
                width=rec.width,
                height=rec.height,
                annotation_status=ann_status,
                existing_box_count=len(ann.boxes),
                privacy_review_status=rev.privacy_review_status if rev else "pending",
                hard_negative_review_status=hn_status,
                human_review_status=rev.annotation_review_status if rev else "pending",
                reviewer_notes=rev.reviewer_note if rev else "",
                last_review_timestamp=(rev.updated_at_utc or None) if rev else None,
            )
        )

    if save:
        out_path = data_root / "manifests" / "review_inventory.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "schemaVersion": "1.0.0",
            "totalImages": len(inventory),
            "records": [asdict(item) for item in inventory],
        }
        out_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    return inventory


def compute_curation_dashboard(data_root: Path) -> dict[str, Any]:
    inventory = build_review_inventory(data_root, save=False)
    reviews = load_review_decisions(data_root / "manifests" / "review_decisions.json")
    ann_dir = data_root / "annotations"

    class_dist: dict[str, int] = {c: 0 for c in HAZARD_CLASSES}
    hn_by_cat: dict[str, int] = {c: 0 for c in HARD_NEGATIVE_CATEGORIES}

    for item in inventory:
        ann = parse_and_validate_yolo_label(item.image_id, ann_dir / f"{item.image_id}.txt")
        for b in ann.boxes:
            class_dist[b.class_name] += 1
        rev = reviews.get(item.image_id)
        if rev and rev.is_hard_negative and rev.hard_negative_category in hn_by_cat:
            if rev.annotation_review_status == "approved":
                hn_by_cat[rev.hard_negative_category] += 1

    audit_log = ann_dir / "_audit_log.jsonl"
    corrected_images = 0
    if audit_log.exists():
        corrected_ids = {
            json.loads(line).get("imageId")
            for line in audit_log.read_text(encoding="utf-8").splitlines()
            if line.strip() and json.loads(line).get("backupPath")
        }
        corrected_images = len(corrected_ids)

    reviewed_count = sum(1 for i in inventory if i.human_review_status != "pending")
    approved_count = sum(1 for i in inventory if i.human_review_status == "approved")
    pending_count = sum(1 for i in inventory if i.human_review_status == "pending")
    ann_problems = sum(1 for i in inventory if i.annotation_status in ("missing", "invalid"))
    priv_pending = sum(1 for i in inventory if i.privacy_review_status == "pending")
    priv_cleared = sum(1 for i in inventory if i.privacy_review_status in PRIVACY_CLEARED_STATUSES)
    requires_redaction = sum(1 for i in inventory if i.privacy_review_status == "requires_redaction")
    hn_pending = sum(1 for i in inventory if i.hard_negative_review_status == "pending")

    return {
        "totalImages": len(inventory),
        "reviewedImages": reviewed_count,
        "approvedImages": approved_count,
        "pendingImages": pending_count,
        "imagesWithAnnotationProblems": ann_problems,
        "imagesWithCorrectedAnnotations": corrected_images,
        "privacyReviewPending": priv_pending,
        "privacyCleared": priv_cleared,
        "requiresRedaction": requires_redaction,
        "hardNegativeReviewPending": hn_pending,
        "hardNegativesByCategory": hn_by_cat,
        "classDistribution": class_dist,
    }
