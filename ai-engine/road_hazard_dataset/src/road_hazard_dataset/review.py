"""Manual annotation review, hard-negative curation, privacy decisions, and resumable progress."""

from __future__ import annotations

import json
import shutil
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .annotations import parse_and_validate_yolo_label
from .constants import HARD_NEGATIVE_CATEGORIES, HAZARD_CLASSES

ALLOWED_ANNOTATION_REVIEW_STATUSES: frozenset[str] = frozenset(
    {"pending", "reviewed", "approved", "ambiguous_ignore", "rejected"}
)

ALLOWED_PRIVACY_REVIEW_STATUSES: frozenset[str] = frozenset(
    {
        "pending",
        "cleared",
        "requires_redaction",
        "rejected",
        "cleared_no_pii",
        "cleared_anonymized",
        "pii_flagged_hold",
    }
)

PRIVACY_CLEARED_STATUSES: frozenset[str] = frozenset(
    {"cleared", "cleared_no_pii", "cleared_anonymized"}
)


@dataclass(frozen=True)
class ImageReviewDecision:
    image_id: str
    annotation_review_status: str = "pending"
    privacy_review_status: str = "pending"
    is_hard_negative: bool = False
    hard_negative_category: str | None = None
    hard_negative_reason: str = ""
    redacted_copy_path: str | None = None
    reviewer_note: str = ""
    updated_at_utc: str = ""


def load_review_decisions(decisions_path: Path) -> dict[str, ImageReviewDecision]:
    if not decisions_path.exists():
        return {}
    raw = json.loads(decisions_path.read_text(encoding="utf-8"))
    out: dict[str, ImageReviewDecision] = {}
    for item in raw.get("decisions", []):
        dec = ImageReviewDecision(**item)
        out[dec.image_id] = dec
    return out


def save_review_decision(
    decisions_path: Path,
    *,
    image_id: str,
    annotation_review_status: str,
    privacy_review_status: str,
    is_hard_negative: bool = False,
    hard_negative_category: str | None = None,
    hard_negative_reason: str = "",
    redacted_copy_path: str | None = None,
    reviewer_note: str = "",
    progress_path: Path | None = None,
) -> ImageReviewDecision:
    if annotation_review_status not in ALLOWED_ANNOTATION_REVIEW_STATUSES:
        raise ValueError(f"Invalid annotation_review_status: {annotation_review_status}")
    if privacy_review_status not in ALLOWED_PRIVACY_REVIEW_STATUSES:
        raise ValueError(f"Invalid privacy_review_status: {privacy_review_status}")
    if privacy_review_status == "requires_redaction" and annotation_review_status == "approved":
        if not redacted_copy_path:
            raise ValueError(
                "Cannot approve an image requiring redaction before a redacted copy is created."
            )

    if is_hard_negative:
        if hard_negative_category not in HARD_NEGATIVE_CATEGORIES:
            raise ValueError(
                f"Hard negative requires a valid category from {HARD_NEGATIVE_CATEGORIES}"
            )
    else:
        hard_negative_category = None
        hard_negative_reason = ""

    decisions = load_review_decisions(decisions_path)
    now_utc = datetime.now(timezone.utc).isoformat()
    updated = ImageReviewDecision(
        image_id=image_id,
        annotation_review_status=annotation_review_status,
        privacy_review_status=privacy_review_status,
        is_hard_negative=is_hard_negative,
        hard_negative_category=hard_negative_category,
        hard_negative_reason=hard_negative_reason.strip(),
        redacted_copy_path=redacted_copy_path,
        reviewer_note=reviewer_note.strip(),
        updated_at_utc=now_utc,
    )
    decisions[image_id] = updated

    decisions_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "schemaVersion": "1.1.0",
        "totalReviewed": sum(
            1 for d in decisions.values() if d.annotation_review_status != "pending"
        ),
        "decisions": [asdict(decisions[k]) for k in sorted(decisions.keys())],
    }
    decisions_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    if progress_path is not None and annotation_review_status != "pending":
        record_review_progress(
            progress_path,
            last_reviewed_image_id=image_id,
            last_opened_image_id=image_id,
        )

    return updated


def load_review_progress(progress_path: Path) -> dict[str, Any]:
    if not progress_path.exists():
        return {
            "schemaVersion": "1.0.0",
            "lastReviewedImageId": None,
            "lastOpenedImageId": None,
            "updatedAtUtc": None,
        }
    return json.loads(progress_path.read_text(encoding="utf-8"))


def record_review_progress(
    progress_path: Path,
    *,
    last_opened_image_id: str | None = None,
    last_reviewed_image_id: str | None = None,
) -> dict[str, Any]:
    """
    Persist resume cursor without marking an image reviewed merely because it was opened.
    """
    current = load_review_progress(progress_path)
    if last_opened_image_id is not None:
        current["lastOpenedImageId"] = last_opened_image_id
    if last_reviewed_image_id is not None:
        current["lastReviewedImageId"] = last_reviewed_image_id
    current["updatedAtUtc"] = datetime.now(timezone.utc).isoformat()
    progress_path.parent.mkdir(parents=True, exist_ok=True)
    progress_path.write_text(json.dumps(current, indent=2) + "\n", encoding="utf-8")
    return current


def save_yolo_annotations_safe(
    image_id: str,
    boxes: list[dict[str, Any]],
    annotations_dir: Path,
    *,
    actor: str = "manual_reviewer",
    note: str = "",
) -> tuple[bool, list[str]]:
    """
    Validate YOLO boxes BEFORE saving, back up any pre-existing annotation file
    to `annotations/_backups/`, and append an immutable entry to `_audit_log.jsonl`.
    """
    annotations_dir.mkdir(parents=True, exist_ok=True)
    lines: list[str] = []
    for box in boxes:
        try:
            cid = int(box["class_id"])
            cx = float(box["cx"])
            cy = float(box["cy"])
            w = float(box["width"])
            h = float(box["height"])
        except (KeyError, TypeError, ValueError):
            return False, ["Invalid box payload fields."]
        if cid < 0 or cid >= len(HAZARD_CLASSES):
            return False, [f"Unknown class_id: {cid}"]
        lines.append(f"{cid} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}")

    tmp_path = annotations_dir / f".{image_id}.tmp.txt"
    tmp_path.write_text(("\n".join(lines) + "\n") if lines else "", encoding="utf-8")
    validation = parse_and_validate_yolo_label(image_id, tmp_path)
    if not validation.valid:
        tmp_path.unlink(missing_ok=True)
        return False, list(validation.errors)

    target_path = annotations_dir / f"{image_id}.txt"
    backup_path_str: str | None = None
    if target_path.exists():
        backup_dir = annotations_dir / "_backups"
        backup_dir.mkdir(parents=True, exist_ok=True)
        ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        backup_path = backup_dir / f"{image_id}.{ts}.txt"
        shutil.copy2(target_path, backup_path)
        backup_path_str = backup_path.as_posix()

    tmp_path.replace(target_path)

    audit_log_path = annotations_dir / "_audit_log.jsonl"
    log_entry = {
        "timestampUtc": datetime.now(timezone.utc).isoformat(),
        "imageId": image_id,
        "actor": actor,
        "boxCount": len(lines),
        "isEmptyNegative": len(lines) == 0,
        "backupPath": backup_path_str,
        "note": note,
    }
    with audit_log_path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(log_entry) + "\n")

    return True, []
