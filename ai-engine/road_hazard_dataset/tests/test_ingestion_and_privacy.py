"""Tests for image ingestion, corrupt/duplicate rejection, orientation, and local privacy tools."""

from __future__ import annotations

from pathlib import Path

import pytest
from PIL import Image, ImageDraw

from road_hazard_dataset.ingestion import (
    hamming_distance_hex,
    ingest_raw_directory,
)
from road_hazard_dataset.privacy import (
    PrivacyBox,
    anonymize_regions_to_copy,
    run_privacy_review,
)
from road_hazard_dataset.registry import DatasetSourceEntry


def _approved_sources() -> dict[str, DatasetSourceEntry]:
    return {
        "first_party_pedestrian_india": DatasetSourceEntry(
            dataset_id="first_party_pedestrian_india",
            name="Test Pedestrian",
            source_url="local://test",
            publisher="VISIONAID",
            code_license="Apache-2.0",
            image_license="Project-owned",
            license_verification_status="verified",
            approved_for_training=True,
            attribution_required=False,
            commercial_use_restriction="None",
            share_alike_required=False,
            download_status="local",
            included_classes=("pothole",),
            source_version="0.1.0",
        )
    }


def _make_textured_image(path: Path, size: tuple[int, int] = (640, 480), seed_offset: int = 0) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGB", size, (40 + seed_offset, 50, 60))
    draw = ImageDraw.Draw(img)
    draw.rectangle([40 + seed_offset, 60, 220 + seed_offset, 200], fill=(200, 180, 30))
    draw.line([0, size[1] // 2, size[0], size[1] // 2], fill=(240, 240, 240), width=6)
    img.save(path, format="JPEG", quality=95)


def test_ingest_accepts_valid_rejects_corrupt_exact_and_near_duplicates(tmp_path: Path) -> None:
    raw = tmp_path / "raw"
    processed = tmp_path / "processed"
    approved = _approved_sources()

    # 1. Valid image
    img1 = raw / "first_party_pedestrian_india" / "scene_a" / "frame_001.jpg"
    _make_textured_image(img1, (640, 480), seed_offset=0)

    # 2. Exact byte-for-byte duplicate in same/another scene
    img_dup = raw / "first_party_pedestrian_india" / "scene_b" / "frame_001_copy.jpg"
    img_dup.parent.mkdir(parents=True, exist_ok=True)
    img_dup.write_bytes(img1.read_bytes())

    # 3. Near-duplicate (re-saved with minor 1px tweak, identical structure -> low dHash distance)
    img_near = raw / "first_party_pedestrian_india" / "scene_b" / "frame_002_near.jpg"
    _make_textured_image(img_near, (640, 480), seed_offset=1)

    # 4. Corrupt image
    corrupt = raw / "first_party_pedestrian_india" / "scene_a" / "broken.jpg"
    corrupt.write_bytes(b"not-a-valid-jpeg")

    # 5. Below minimum resolution
    tiny = raw / "first_party_pedestrian_india" / "scene_a" / "tiny.jpg"
    _make_textured_image(tiny, (100, 80))

    # 6. Unapproved source
    unapproved = raw / "unapproved_source" / "scene_x" / "img.jpg"
    _make_textured_image(unapproved, (640, 480))

    records = ingest_raw_directory(raw, processed, approved)
    by_name = {r.original_filename: r for r in records}

    assert by_name["frame_001.jpg"].quality_status == "accepted"
    assert by_name["frame_001_copy.jpg"].quality_status == "rejected"
    assert (by_name["frame_001_copy.jpg"].rejection_reason or "").startswith("exact_duplicate_of:")

    assert by_name["frame_002_near.jpg"].quality_status == "rejected"
    assert (by_name["frame_002_near.jpg"].rejection_reason or "").startswith("near_duplicate_of:")
    assert hamming_distance_hex(
        by_name["frame_001.jpg"].perceptual_dhash or "",
        by_name["frame_002_near.jpg"].perceptual_dhash or "",
    ) <= 5

    assert by_name["broken.jpg"].rejection_reason == "corrupt_or_unreadable_image"
    assert (by_name["tiny.jpg"].rejection_reason or "").startswith("below_min_resolution:")
    assert by_name["img.jpg"].rejection_reason == "unapproved_or_unregistered_source_license"


def test_exif_orientation_is_applied_and_transposed(tmp_path: Path) -> None:
    raw = tmp_path / "raw"
    processed = tmp_path / "processed"
    approved = _approved_sources()

    src = raw / "first_party_pedestrian_india" / "scene_exif" / "rotated.jpg"
    src.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGB", (480, 640), (90, 90, 90))
    exif = img.getexif()
    exif[274] = 6  # Rotate 90 CW -> transposed becomes 640x480
    img.save(src, format="JPEG", exif=exif)

    records = ingest_raw_directory(raw, processed, approved)
    assert len(records) == 1
    rec = records[0]
    assert rec.quality_status == "accepted"
    assert rec.exif_orientation_applied is True
    assert (rec.width, rec.height) == (640, 480)


def test_privacy_anonymization_never_overwrites_source(tmp_path: Path) -> None:
    src = tmp_path / "src.jpg"
    _make_textured_image(src, (640, 480))
    original_bytes = src.read_bytes()

    with pytest.raises(ValueError, match="Refusing to overwrite"):
        anonymize_regions_to_copy(src, src, [PrivacyBox("manual_pii_box", 10, 10, 50, 50)])

    dest = tmp_path / "staging" / "src_anon.jpg"
    ok = anonymize_regions_to_copy(src, dest, [PrivacyBox("manual_pii_box", 40, 60, 100, 100)])
    assert ok is True
    assert dest.exists()
    assert src.read_bytes() == original_bytes

    review = run_privacy_review([("img_1", src)], tmp_path / "staging", create_anonymized_copies=False)
    assert len(review) == 1
    assert review[0].privacy_status in (
        "no_auto_hits_manual_review_pending",
        "pii_flagged",
        "face_detector_unavailable_manual_review_required",
    )
