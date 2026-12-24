"""Six-class YOLO annotation parser, validator, and image/label consistency checker."""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

from .constants import HAZARD_CLASSES


@dataclass(frozen=True)
class YoloBoundingBox:
    class_id: int
    class_name: str
    cx: float
    cy: float
    width: float
    height: float


@dataclass(frozen=True)
class AnnotationValidationResult:
    image_id: str
    label_path: str
    valid: bool
    is_empty_negative: bool
    is_ambiguous_ignored: bool
    boxes: tuple[YoloBoundingBox, ...]
    errors: tuple[str, ...]


def parse_and_validate_yolo_label(
    image_id: str,
    label_path: Path,
    *,
    is_ambiguous_ignored: bool = False,
    min_box_side: float = 0.005,
    min_box_area: float = 0.00005,
) -> AnnotationValidationResult:
    """
    Validate a YOLO normalized bounding-box file:
      <class_id> <cx> <cy> <width> <height>
    Empty files (0 non-blank lines) are valid hard-negative / background images.
    """
    if not label_path.exists():
        return AnnotationValidationResult(
            image_id=image_id,
            label_path=label_path.as_posix(),
            valid=False,
            is_empty_negative=False,
            is_ambiguous_ignored=is_ambiguous_ignored,
            boxes=(),
            errors=(f"Missing label file: {label_path.as_posix()}",),
        )

    errors: list[str] = []
    boxes: list[YoloBoundingBox] = []
    raw_lines = label_path.read_text(encoding="utf-8").splitlines()

    for line_no, raw_line in enumerate(raw_lines, start=1):
        stripped = raw_line.strip()
        if not stripped:
            continue
        tokens = stripped.split()
        if len(tokens) != 5:
            errors.append(f"Line {line_no}: expected 5 fields, got {len(tokens)}")
            continue

        try:
            class_id = int(tokens[0])
            cx, cy, w, h = (float(tokens[1]), float(tokens[2]), float(tokens[3]), float(tokens[4]))
        except ValueError:
            errors.append(f"Line {line_no}: non-numeric token")
            continue

        if class_id < 0 or class_id >= len(HAZARD_CLASSES):
            errors.append(
                f"Line {line_no}: class_id {class_id} out of range [0, {len(HAZARD_CLASSES) - 1}]"
            )
            continue

        coords = (cx, cy, w, h)
        if not all(math.isfinite(val) for val in coords):
            errors.append(f"Line {line_no}: non-finite coordinate")
            continue

        if not (0.0 <= cx <= 1.0 and 0.0 <= cy <= 1.0):
            errors.append(f"Line {line_no}: center ({cx}, {cy}) outside [0, 1]")
            continue

        if not (0.0 < w <= 1.0 and 0.0 < h <= 1.0):
            errors.append(f"Line {line_no}: width/height ({w}, {h}) must be in (0, 1]")
            continue

        eps = 1e-4
        if (cx - w / 2.0) < -eps or (cx + w / 2.0) > 1.0 + eps or (cy - h / 2.0) < -eps or (cy + h / 2.0) > 1.0 + eps:
            errors.append(f"Line {line_no}: box extends outside [0, 1] image bounds")
            continue

        if w < min_box_side or h < min_box_side or (w * h) < min_box_area:
            errors.append(f"Line {line_no}: degenerate or extremely small box ({w:.5f}x{h:.5f})")
            continue

        dup_found = any(
            b.class_id == class_id
            and abs(b.cx - cx) < 1e-4
            and abs(b.cy - cy) < 1e-4
            and abs(b.width - w) < 1e-4
            and abs(b.height - h) < 1e-4
            for b in boxes
        )
        if dup_found:
            errors.append(f"Line {line_no}: duplicate annotation record")
            continue

        boxes.append(
            YoloBoundingBox(
                class_id=class_id,
                class_name=HAZARD_CLASSES[class_id],
                cx=cx,
                cy=cy,
                width=w,
                height=h,
            )
        )

    return AnnotationValidationResult(
        image_id=image_id,
        label_path=label_path.as_posix(),
        valid=len(errors) == 0,
        is_empty_negative=(len(errors) == 0 and len(boxes) == 0),
        is_ambiguous_ignored=is_ambiguous_ignored,
        boxes=tuple(boxes),
        errors=tuple(errors),
    )


def find_orphaned_label_files(
    expected_image_ids: set[str],
    annotations_dir: Path,
) -> list[str]:
    """Detect .txt label files that have no matching accepted image."""
    if not annotations_dir.exists():
        return []
    orphans: list[str] = []
    for txt_path in sorted(annotations_dir.glob("*.txt")):
        if txt_path.stem not in expected_image_ids:
            orphans.append(txt_path.name)
    return orphans
