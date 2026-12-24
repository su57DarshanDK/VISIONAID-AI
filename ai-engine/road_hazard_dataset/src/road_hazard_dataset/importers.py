"""Dataset-specific importers for RDD2022 India and Zenodo Indian Footpath Damage."""

from __future__ import annotations

import json
import shutil
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from .constants import CLASS_TO_ID, SUPPORTED_IMAGE_EXTENSIONS

# Strictly map ONLY D40 (pothole) from RDD2022; never map cracks (D00, D10, D20) to pothole.
RDD2022_CLASS_MAP: dict[str, int] = {"D40": CLASS_TO_ID["pothole"]}


@dataclass(frozen=True)
class ImportedAnnotationAudit:
    image_rel_path: str
    original_classes: tuple[str, ...]
    mapped_yolo_lines: tuple[str, ...]
    note: str | None = None


def parse_rdd2022_voc_xml(xml_path: Path) -> ImportedAnnotationAudit:
    """
    Parse a Pascal VOC XML annotation from RDD2022 India.
    Preserves all original class names; maps ONLY D40 -> 0 (pothole).
    """
    tree = ET.parse(xml_path)
    root = tree.getroot()
    size_el = root.find("size")
    if size_el is None:
        raise ValueError(f"Missing <size> in {xml_path}")
    img_w = float(size_el.findtext("width", default="0"))
    img_h = float(size_el.findtext("height", default="0"))
    if img_w <= 0 or img_h <= 0:
        raise ValueError(f"Invalid image dimensions in {xml_path}")

    original_classes: list[str] = []
    yolo_lines: list[str] = []

    for obj in root.findall("object"):
        cls_name = (obj.findtext("name") or "").strip()
        if cls_name:
            original_classes.append(cls_name)
        mapped_id = RDD2022_CLASS_MAP.get(cls_name)
        if mapped_id is None:
            continue

        bnd = obj.find("bndbox")
        if bnd is None:
            continue
        xmin = max(0.0, float(bnd.findtext("xmin", default="0")))
        ymin = max(0.0, float(bnd.findtext("ymin", default="0")))
        xmax = min(img_w, float(bnd.findtext("xmax", default="0")))
        ymax = min(img_h, float(bnd.findtext("ymax", default="0")))
        bw = xmax - xmin
        bh = ymax - ymin
        if bw <= 1.0 or bh <= 1.0:
            continue

        cx = ((xmin + xmax) / 2.0) / img_w
        cy = ((ymin + ymax) / 2.0) / img_h
        nw = bw / img_w
        nh = bh / img_h
        yolo_lines.append(f"{mapped_id} {cx:.6f} {cy:.6f} {nw:.6f} {nh:.6f}")

    return ImportedAnnotationAudit(
        image_rel_path=xml_path.stem,
        original_classes=tuple(original_classes),
        mapped_yolo_lines=tuple(yolo_lines),
    )


def convert_footpath_mask_to_yolo_boxes(
    mask_path: Path,
    *,
    min_component_area_ratio: float = 0.002,
    max_single_box_coverage: float = 0.96,
) -> tuple[list[str], str]:
    """
    Convert a segmentation mask into normalized YOLO bounding boxes for class `3` (broken_footpath).
    Returns `(yolo_lines, audit_status)`.
    """
    mask = cv2.imread(str(mask_path), cv2.IMREAD_UNCHANGED)
    if mask is None:
        return [], "unreadable_mask"

    if mask.ndim == 3:
        # Treat any non-black pixel as foreground damage mask
        binary = (np.max(mask, axis=2) > 0).astype(np.uint8)
    else:
        binary = (mask > 0).astype(np.uint8)

    img_h, img_w = binary.shape[:2]
    total_pixels = float(img_w * img_h)
    if total_pixels <= 0:
        return [], "empty_mask_dimensions"

    fg_pixels = int(np.count_nonzero(binary))
    if fg_pixels == 0:
        return [], "empty_negative_mask"

    num_labels, _labels, stats, _centroids = cv2.connectedComponentsWithStats(binary, connectivity=8)
    cls_id = CLASS_TO_ID["broken_footpath"]
    yolo_lines: list[str] = []

    for label_idx in range(1, num_labels):
        x = int(stats[label_idx, cv2.CC_STAT_LEFT])
        y = int(stats[label_idx, cv2.CC_STAT_TOP])
        w = int(stats[label_idx, cv2.CC_STAT_WIDTH])
        h = int(stats[label_idx, cv2.CC_STAT_HEIGHT])
        area = int(stats[label_idx, cv2.CC_STAT_AREA])
        if (area / total_pixels) < min_component_area_ratio:
            continue
        if ((w * h) / total_pixels) > max_single_box_coverage:
            # Avoid turning an entire-frame mask into an uninformative 1.0x1.0 box
            continue
        cx = (x + w / 2.0) / img_w
        cy = (y + h / 2.0) / img_h
        nw = w / img_w
        nh = h / img_h
        yolo_lines.append(f"{cls_id} {cx:.6f} {cy:.6f} {nw:.6f} {nh:.6f}")

    if not yolo_lines:
        return [], "mask_filtered_no_valid_boxes"
    return yolo_lines, "converted_to_bbox"


def stage_zeno_footpath_dataset(
    extracted_dir: Path,
    raw_dataset_dir: Path,
) -> dict[str, object]:
    """
    Organize extracted Zenodo Indian Footpath Damage images and masks into
    raw_dataset_dir/<scene_group_id>/ while preserving original masks untouched.
    """
    raw_dataset_dir.mkdir(parents=True, exist_ok=True)
    masks_archive_dir = raw_dataset_dir / "_original_masks"
    masks_archive_dir.mkdir(parents=True, exist_ok=True)

    all_images = sorted(
        (
            p
            for p in extracted_dir.rglob("*")
            if p.is_file() and p.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS
        ),
        key=lambda p: p.as_posix(),
    )

    image_files: list[Path] = []
    mask_by_stem: dict[str, Path] = {}
    jpg_stems = {p.stem for p in all_images if p.suffix.lower() in (".jpg", ".jpeg")}

    for p in all_images:
        rel_lower_parts = [part.lower() for part in p.relative_to(extracted_dir).parts[:-1]]
        is_mask_dir = any(
            part in ("mask", "masks", "label", "labels", "groundtruth", "ground_truth", "gt")
            for part in rel_lower_parts
        )
        is_paired_png_mask = p.suffix.lower() == ".png" and p.stem in jpg_stems
        if is_mask_dir or is_paired_png_mask:
            mask_by_stem[p.stem] = p
            shutil.copy2(p, masks_archive_dir / f"{p.stem}{p.suffix.lower()}")
        else:
            image_files.append(p)

    copied_images = 0
    matched_masks = 0
    staged_pairs: list[dict[str, str | None]] = []

    for img_path in image_files:
        # Group by parent directory name (preserved scene/severity folder)
        scene_name = img_path.parent.name or "footpath_scene"
        dest_dir = raw_dataset_dir / scene_name
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest_img = dest_dir / img_path.name
        if not dest_img.exists():
            shutil.copy2(img_path, dest_img)
        copied_images += 1

        mask_path = mask_by_stem.get(img_path.stem)
        if mask_path is None:
            # Also try common suffixes like _mask
            mask_path = mask_by_stem.get(f"{img_path.stem}_mask")
        if mask_path is not None:
            matched_masks += 1

        staged_pairs.append(
            {
                "sceneGroup": scene_name,
                "imageFilename": img_path.name,
                "imageStem": img_path.stem,
                "maskPath": mask_path.as_posix() if mask_path else None,
            }
        )

    audit_path = raw_dataset_dir / "_staging_audit.json"
    audit_path.write_text(
        json.dumps(
            {
                "totalExtractedImageFiles": len(all_images),
                "candidatePhotos": copied_images,
                "candidateMasks": len(mask_by_stem),
                "matchedPhotoMaskPairs": matched_masks,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    return {
        "totalExtractedImageFiles": len(all_images),
        "candidatePhotos": copied_images,
        "candidateMasks": len(mask_by_stem),
        "matchedPhotoMaskPairs": matched_masks,
        "pairs": staged_pairs,
    }
