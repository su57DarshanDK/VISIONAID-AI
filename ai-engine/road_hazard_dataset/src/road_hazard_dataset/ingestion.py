"""Image ingestion, EXIF orientation normalization, SHA-256 & perceptual deduplication."""

from __future__ import annotations

import hashlib
import json
import shutil
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageOps, UnidentifiedImageError

from .collection import load_nearest_session_metadata
from .constants import (
    DEFAULT_MIN_HEIGHT,
    DEFAULT_MIN_WIDTH,
    DEFAULT_NEAR_DUPLICATE_HAMMING_THRESHOLD,
    HARD_NEGATIVE_CATEGORIES,
    HAZARD_CLASSES,
    SUPPORTED_IMAGE_EXTENSIONS,
)
from .registry import DatasetSourceEntry


@dataclass(frozen=True)
class IngestedImageRecord:
    image_id: str
    source_dataset: str
    scene_group_id: str
    original_filename: str
    relative_source_path: str
    processed_path: str | None
    width: int | None
    height: int | None
    image_format: str | None
    exif_orientation_applied: bool
    sha256: str | None
    perceptual_dhash: str | None
    license_reference: str
    quality_status: str  # "accepted" | "rejected"
    rejection_reason: str | None
    viewpoint: str
    is_hard_negative: bool
    hard_negative_category: str | None
    collection_session: str = "default_session"
    hazard_category: str = "unassigned"
    capture_orientation: str = "unknown"
    lighting_condition: str = "unknown"
    weather_condition: str = "unknown"
    annotation_status: str = "pending"
    privacy_review_status: str = "pending"
    license_status: str = "unverified"


def compute_sha256(file_path: Path) -> str:
    digest = hashlib.sha256()
    with file_path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def compute_dhash(image: Image.Image, hash_size: int = 8) -> str:
    """Compute a 64-bit difference hash (dHash) returned as 16-char hex."""
    grayscale = image.convert("L").resize(
        (hash_size + 1, hash_size), Image.Resampling.LANCZOS
    )
    pixels = list(grayscale.tobytes())
    bits = 0
    for row in range(hash_size):
        row_start = row * (hash_size + 1)
        for col in range(hash_size):
            left = pixels[row_start + col]
            right = pixels[row_start + col + 1]
            bits = (bits << 1) | (1 if left > right else 0)
    return f"{bits:0{(hash_size * hash_size) // 4}x}"


def hamming_distance_hex(hash_a: str, hash_b: str) -> int:
    if len(hash_a) != len(hash_b):
        raise ValueError("Hashes must have equal hex length")
    return (int(hash_a, 16) ^ int(hash_b, 16)).bit_count()


def _infer_session_and_scene(rel_parts: tuple[str, ...]) -> tuple[str, str | None]:
    """
    Support:
      - <dataset_id>/<session_id>/<scene_group_id>/<filename> (>= 4 parts)
      - <dataset_id>/<scene_group_id>/<filename> (3 parts; session defaults to scene_group_id)
    Returns (session_id, None) if no scene folder exists so ungrouped images are flagged.
    """
    if len(rel_parts) >= 4:
        return rel_parts[1], rel_parts[2]
    if len(rel_parts) == 3:
        return rel_parts[1], rel_parts[1]
    return "default_session", None


def _compute_orientation(width: int, height: int) -> str:
    if height > width:
        return "portrait"
    if width > height:
        return "landscape"
    return "square"


def ingest_raw_directory(
    raw_dir: Path,
    processed_dir: Path,
    approved_sources: dict[str, DatasetSourceEntry],
    *,
    min_width: int = DEFAULT_MIN_WIDTH,
    min_height: int = DEFAULT_MIN_HEIGHT,
    near_dup_threshold: int = DEFAULT_NEAR_DUPLICATE_HAMMING_THRESHOLD,
    copy_accepted: bool = True,
    pedestrian_sources: Iterable[str] = ("first_party_pedestrian_india",),
    hard_negative_dir_marker: str = "hard_negatives",
) -> list[IngestedImageRecord]:
    """
    Ingest images from raw_dir/<dataset_id>/<scene_group_id>/<file>.
    Never silently discards images; every file receives an accepted or rejected record.
    """
    pedestrian_set = set(pedestrian_sources)
    records: list[IngestedImageRecord] = []
    seen_sha256: dict[str, str] = {}
    accepted_dhashes: list[tuple[str, str]] = []  # (image_id, dhash)

    if not raw_dir.exists():
        return records

    candidate_files = sorted(
        (p for p in raw_dir.rglob("*") if p.is_file()),
        key=lambda p: p.as_posix(),
    )

    for file_path in candidate_files:
        rel_path = file_path.relative_to(raw_dir)
        parts = rel_path.parts
        if file_path.suffix.lower() == ".json" or any(part.startswith("_") for part in parts):
            continue
        dataset_id = parts[0] if len(parts) >= 1 else "unknown"
        inferred_session, scene_group = _infer_session_and_scene(parts)
        session_meta = load_nearest_session_metadata(file_path, raw_dir, inferred_session)
        is_hard_neg = hard_negative_dir_marker in parts
        hard_neg_cat: str | None = None
        if is_hard_neg:
            marker_idx = parts.index(hard_negative_dir_marker)
            if marker_idx + 1 < len(parts) - 1 and parts[marker_idx + 1] in HARD_NEGATIVE_CATEGORIES:
                hard_neg_cat = parts[marker_idx + 1]

        inferred_hazard_cat = session_meta.hazard_category
        if inferred_hazard_cat == "unassigned":
            if is_hard_neg:
                inferred_hazard_cat = hard_neg_cat or "hard_negative"
            else:
                for part in parts:
                    if part in HAZARD_CLASSES:
                        inferred_hazard_cat = part
                        break

        viewpoint = "pedestrian" if dataset_id in pedestrian_set else "vehicle_or_mixed"

        source_entry = approved_sources.get(dataset_id)
        license_ref = source_entry.image_license if source_entry else "UNAPPROVED_OR_UNKNOWN"
        license_status = source_entry.license_verification_status if source_entry else "unverified"

        def make_rejected(
            reason: str,
            *,
            width: int | None = None,
            height: int | None = None,
            fmt: str | None = None,
            exif_applied: bool = False,
            sha: str | None = None,
            dhash: str | None = None,
        ) -> IngestedImageRecord:
            return IngestedImageRecord(
                image_id=f"{dataset_id}__{scene_group or 'ungrouped'}__{file_path.stem}",
                source_dataset=dataset_id,
                scene_group_id=scene_group or "UNGROUPED",
                original_filename=file_path.name,
                relative_source_path=rel_path.as_posix(),
                processed_path=None,
                width=width,
                height=height,
                image_format=fmt,
                exif_orientation_applied=exif_applied,
                sha256=sha,
                perceptual_dhash=dhash,
                license_reference=license_ref,
                quality_status="rejected",
                rejection_reason=reason,
                viewpoint=viewpoint,
                is_hard_negative=is_hard_neg,
                hard_negative_category=hard_neg_cat,
                collection_session=session_meta.collection_session,
                hazard_category=inferred_hazard_cat,
                capture_orientation=(
                    _compute_orientation(width, height) if width and height else "unknown"
                ),
                lighting_condition=session_meta.lighting_condition,
                weather_condition=session_meta.weather_condition,
                annotation_status="pending",
                privacy_review_status="pending",
                license_status=license_status,
            )

        if source_entry is None:
            records.append(make_rejected("unapproved_or_unregistered_source_license"))
            continue

        if scene_group is None:
            records.append(make_rejected("missing_scene_group_folder"))
            continue

        if file_path.suffix.lower() not in SUPPORTED_IMAGE_EXTENSIONS:
            records.append(make_rejected("unsupported_image_format"))
            continue

        sha256 = compute_sha256(file_path)
        if sha256 in seen_sha256:
            records.append(
                make_rejected(
                    f"exact_duplicate_of:{seen_sha256[sha256]}",
                    sha=sha256,
                )
            )
            continue

        try:
            with Image.open(file_path) as verify_img:
                verify_img.verify()
            with Image.open(file_path) as img:
                img.load()
                exif_before = img.getexif().get(274, 1)  # 274 = Orientation tag
                oriented = ImageOps.exif_transpose(img)
                exif_applied = exif_before not in (None, 1)
                width, height = oriented.size
                fmt = img.format
                dhash = compute_dhash(oriented)
        except (UnidentifiedImageError, OSError, ValueError):
            records.append(make_rejected("corrupt_or_unreadable_image", sha=sha256))
            continue

        if width < min_width or height < min_height:
            records.append(
                make_rejected(
                    f"below_min_resolution:{width}x{height}",
                    width=width,
                    height=height,
                    fmt=fmt,
                    exif_applied=exif_applied,
                    sha=sha256,
                    dhash=dhash,
                )
            )
            continue

        near_dup_match: str | None = None
        for prev_id, prev_hash in accepted_dhashes:
            if hamming_distance_hex(dhash, prev_hash) <= near_dup_threshold:
                near_dup_match = prev_id
                break

        if near_dup_match is not None:
            records.append(
                make_rejected(
                    f"near_duplicate_of:{near_dup_match}",
                    width=width,
                    height=height,
                    fmt=fmt,
                    exif_applied=exif_applied,
                    sha=sha256,
                    dhash=dhash,
                )
            )
            continue

        image_id = f"{dataset_id}__{scene_group}__{sha256[:12]}"
        dest_rel = f"{dataset_id}/{scene_group}/{image_id}.jpg"
        dest_path = processed_dir / dest_rel
        if copy_accepted:
            dest_path.parent.mkdir(parents=True, exist_ok=True)
            if exif_applied or (fmt or "").upper() != "JPEG":
                oriented.convert("RGB").save(dest_path, format="JPEG", quality=95)
            else:
                # Save clean copy without raw EXIF GPS/device PII metadata.
                rgb_copy = oriented.convert("RGB")
                clean_copy = Image.frombytes("RGB", rgb_copy.size, rgb_copy.tobytes())
                clean_copy.save(dest_path, format="JPEG", quality=95)
                shutil.copystat(file_path, dest_path)

        seen_sha256[sha256] = image_id
        accepted_dhashes.append((image_id, dhash))
        records.append(
            IngestedImageRecord(
                image_id=image_id,
                source_dataset=dataset_id,
                scene_group_id=scene_group,
                original_filename=file_path.name,
                relative_source_path=rel_path.as_posix(),
                processed_path=dest_rel if copy_accepted else None,
                width=width,
                height=height,
                image_format=fmt,
                exif_orientation_applied=exif_applied,
                sha256=sha256,
                perceptual_dhash=dhash,
                license_reference=license_ref,
                quality_status="accepted",
                rejection_reason=None,
                viewpoint=viewpoint,
                is_hard_negative=is_hard_neg,
                hard_negative_category=hard_neg_cat,
                collection_session=session_meta.collection_session,
                hazard_category=inferred_hazard_cat,
                capture_orientation=_compute_orientation(width, height),
                lighting_condition=session_meta.lighting_condition,
                weather_condition=session_meta.weather_condition,
                annotation_status="pending",
                privacy_review_status="pending",
                license_status=license_status,
            )
        )

    return records


def save_ingestion_manifest(records: list[IngestedImageRecord], output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "schemaVersion": "1.0.0",
        "totalImages": len(records),
        "acceptedCount": sum(1 for r in records if r.quality_status == "accepted"),
        "rejectedCount": sum(1 for r in records if r.quality_status == "rejected"),
        "records": [asdict(r) for r in records],
    }
    output_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
