"""Local-only privacy inspection and optional Gaussian-blur anonymization for research copies."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path

import cv2


@dataclass(frozen=True)
class PrivacyBox:
    kind: str  # "face_candidate" | "manual_pii_box"
    x: int
    y: int
    width: int
    height: int


@dataclass(frozen=True)
class PrivacyReviewRecord:
    image_id: str
    source_path: str
    face_detector_available: bool
    face_candidates_found: int
    boxes: tuple[PrivacyBox, ...]
    privacy_status: str
    anonymized_copy_path: str | None


def default_face_cascade_path() -> Path:
    return Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml"


def is_face_detector_available(cascade_path: Path | None = None) -> bool:
    path = cascade_path if cascade_path is not None else default_face_cascade_path()
    return path.exists()


def detect_local_face_candidates(
    image_path: Path,
    *,
    cascade_path: Path | None = None,
) -> tuple[bool, list[PrivacyBox]]:
    """
    Run local OpenCV Haar-cascade face detection without any external network API.
    Returns `(detector_available, detected_boxes)`.
    """
    resolved_cascade = cascade_path if cascade_path is not None else default_face_cascade_path()
    if not resolved_cascade.exists():
        return False, []

    img = cv2.imread(str(image_path))
    if img is None:
        return True, []

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    classifier = cv2.CascadeClassifier(str(resolved_cascade))
    detections = classifier.detectMultiScale(
        gray, scaleFactor=1.1, minNeighbors=5, minSize=(24, 24)
    )
    boxes = [
        PrivacyBox(kind="face_candidate", x=int(x), y=int(y), width=int(w), height=int(h))
        for (x, y, w, h) in detections
    ]
    return True, boxes


def anonymize_regions_to_copy(
    source_image_path: Path,
    destination_copy_path: Path,
    boxes: list[PrivacyBox],
) -> bool:
    """
    Blur specified regions into a separate research copy.
    Original raw source files are never overwritten.
    """
    if source_image_path.resolve() == destination_copy_path.resolve():
        raise ValueError("Refusing to overwrite original source image during anonymization")

    img = cv2.imread(str(source_image_path))
    if img is None:
        return False

    img_h, img_w = img.shape[:2]
    for box in boxes:
        x1 = max(0, box.x)
        y1 = max(0, box.y)
        x2 = min(img_w, box.x + box.width)
        y2 = min(img_h, box.y + box.height)
        if x2 > x1 and y2 > y1:
            roi = img[y1:y2, x1:x2]
            ksize = max(15, (min(x2 - x1, y2 - y1) // 3) | 1)
            img[y1:y2, x1:x2] = cv2.GaussianBlur(roi, (ksize, ksize), 0)

    destination_copy_path.parent.mkdir(parents=True, exist_ok=True)
    return bool(cv2.imwrite(str(destination_copy_path), img))


def run_privacy_review(
    image_entries: list[tuple[str, Path]],
    staging_anonymized_dir: Path | None = None,
    *,
    create_anonymized_copies: bool = False,
    cascade_path: Path | None = None,
) -> list[PrivacyReviewRecord]:
    """Scan local images for face candidates and optionally generate blurred research copies."""
    results: list[PrivacyReviewRecord] = []
    for image_id, img_path in image_entries:
        detector_available, boxes = detect_local_face_candidates(
            img_path, cascade_path=cascade_path
        )
        anon_path_str: str | None = None
        if not detector_available:
            status = "face_detector_unavailable_manual_review_required"
        elif boxes and create_anonymized_copies and staging_anonymized_dir is not None:
            dest = staging_anonymized_dir / f"{image_id}_anon.jpg"
            if anonymize_regions_to_copy(img_path, dest, boxes):
                anon_path_str = dest.as_posix()
                status = "anonymized_copy_written"
            else:
                status = "pii_flagged"
        elif boxes:
            status = "pii_flagged"
        else:
            # Note: plate detection & side-profile faces still require human spot-check.
            status = "no_auto_hits_manual_review_pending"

        results.append(
            PrivacyReviewRecord(
                image_id=image_id,
                source_path=img_path.as_posix(),
                face_detector_available=detector_available,
                face_candidates_found=len(boxes),
                boxes=tuple(boxes),
                privacy_status=status,
                anonymized_copy_path=anon_path_str,
            )
        )
    return results


def save_privacy_report(records: list[PrivacyReviewRecord], output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "schemaVersion": "1.0.0",
        "totalScanned": len(records),
        "faceDetectorAvailable": all(r.face_detector_available for r in records) if records else is_face_detector_available(),
        "piiFlaggedCount": sum(1 for r in records if r.face_candidates_found > 0),
        "anonymizedCopiesWritten": sum(1 for r in records if r.anonymized_copy_path is not None),
        "records": [asdict(r) for r in records],
    }
    output_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
