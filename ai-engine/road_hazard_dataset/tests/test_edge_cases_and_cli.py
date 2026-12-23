"""Comprehensive edge-case, privacy, EXIF-stripping, and CLI audit tests."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

from road_hazard_dataset.annotations import parse_and_validate_yolo_label
from road_hazard_dataset.cli import main as cli_main
from road_hazard_dataset.ingestion import ingest_raw_directory
from road_hazard_dataset.privacy import PrivacyBox, anonymize_regions_to_copy, run_privacy_review
from road_hazard_dataset.registry import DatasetSourceEntry
from road_hazard_dataset.splitting import build_scene_splits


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


def _save_sample(path: Path, color: tuple[int, int, int], *, add_gps_exif: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGB", (640, 480), color)
    draw = ImageDraw.Draw(img)
    draw.rectangle([40, 60, 260, 220], fill=(240, 200, 30))
    if add_gps_exif:
        exif = img.getexif()
        exif[274] = 6  # Orientation
        exif[34853] = {1: "N", 2: (12.0, 58.0, 0.0)}  # GPSInfo tag
        img.save(path, format="JPEG", exif=exif)
    else:
        img.save(path, format="JPEG")


def test_duplicate_filenames_unsupported_types_and_hard_negative_category(tmp_path: Path) -> None:
    raw = tmp_path / "raw"
    proc = tmp_path / "processed"
    approved = _approved_sources()

    # Same filename in two subfolders of the same scene with different visual content
    f1 = raw / "first_party_pedestrian_india" / "scene_01" / "sub_a" / "frame.jpg"
    f2 = raw / "first_party_pedestrian_india" / "scene_01" / "hard_negatives" / "road_shadow" / "frame.jpg"
    _save_sample(f1, (20, 40, 180))
    img2 = Image.new("RGB", (640, 480), (200, 50, 50))
    ImageDraw.Draw(img2).line([0, 0, 640, 480], fill=(255, 255, 255), width=16)
    f2.parent.mkdir(parents=True, exist_ok=True)
    img2.save(f2, format="JPEG")

    # Unsupported file type
    txt_file = raw / "first_party_pedestrian_india" / "scene_01" / "notes.txt"
    txt_file.write_text("hello", encoding="utf-8")

    # Ungrouped file directly under dataset_id/
    ungrouped = raw / "first_party_pedestrian_india" / "loose.jpg"
    _save_sample(ungrouped, (90, 90, 90))

    records = ingest_raw_directory(raw, proc, approved)
    accepted = [r for r in records if r.quality_status == "accepted"]
    rejected = [r for r in records if r.quality_status == "rejected"]

    assert len(accepted) == 2
    assert len({r.image_id for r in accepted}) == 2
    hn = [r for r in accepted if r.is_hard_negative]
    assert len(hn) == 1
    assert hn[0].hard_negative_category == "road_shadow"

    reasons = {r.original_filename: r.rejection_reason for r in rejected}
    assert reasons["notes.txt"] == "unsupported_image_format"
    assert reasons["loose.jpg"] == "missing_scene_group_folder"


def test_gps_and_exif_metadata_stripped_from_processed_copy(tmp_path: Path) -> None:
    raw = tmp_path / "raw"
    proc = tmp_path / "processed"
    approved = _approved_sources()

    src = raw / "first_party_pedestrian_india" / "scene_gps" / "gps_photo.jpg"
    _save_sample(src, (70, 120, 160), add_gps_exif=True)
    raw_bytes_before = src.read_bytes()

    records = ingest_raw_directory(raw, proc, approved)
    assert len(records) == 1
    rec = records[0]
    assert rec.quality_status == "accepted"
    assert rec.processed_path is not None

    out_path = proc / rec.processed_path
    with Image.open(out_path) as out_img:
        out_exif = out_img.getexif()
        assert 34853 not in out_exif
        assert len(out_exif) == 0

    # Raw image remains completely untouched
    assert src.read_bytes() == raw_bytes_before


def test_annotation_edge_cases_nan_inf_negative_and_missing(tmp_path: Path) -> None:
    missing = parse_and_validate_yolo_label("missing", tmp_path / "missing.txt")
    assert missing.valid is False

    edge_txt = tmp_path / "edges.txt"
    edge_txt.write_text(
        "\n".join(
            [
                "-1 0.5 0.5 0.2 0.2",
                "0 -0.1 0.5 0.2 0.2",
                "0 0.95 0.5 0.2 0.2",
                "0 nan 0.5 0.2 0.2",
                "0 inf 0.5 0.2 0.2",
                "0 0.5 0.5 0.0 0.2",
            ]
        ),
        encoding="utf-8",
    )
    res = parse_and_validate_yolo_label("edges", edge_txt)
    assert res.valid is False
    assert len(res.errors) == 6


def test_insufficient_scene_groups_warns_explicitly(tmp_path: Path) -> None:
    raw = tmp_path / "raw"
    proc = tmp_path / "processed"
    approved = _approved_sources()
    _save_sample(raw / "first_party_pedestrian_india" / "only_scene" / "a.jpg", (50, 80, 110))
    records = ingest_raw_directory(raw, proc, approved)
    bundle = build_scene_splits(records, seed=42)
    assert len(bundle.train) == 1
    assert len(bundle.val) == 0
    assert len(bundle.test) == 0
    assert any("at least 3 distinct scene groups" in note for note in bundle.leakage_report.notes)


def test_privacy_reports_unavailable_cascade_honestly_and_cli_handles_bad_paths(
    tmp_path: Path, capsys
) -> None:
    img_path = tmp_path / "street.jpg"
    _save_sample(img_path, (80, 100, 120))
    missing_cascade = tmp_path / "does_not_exist.xml"

    records = run_privacy_review(
        [("img_1", img_path)],
        tmp_path / "staging",
        create_anonymized_copies=True,
        cascade_path=missing_cascade,
    )
    assert len(records) == 1
    assert records[0].face_detector_available is False
    assert records[0].privacy_status == "face_detector_unavailable_manual_review_required"

    # Separate anonymized copy test
    anon_dest = tmp_path / "staging" / "anon.jpg"
    assert anonymize_regions_to_copy(img_path, anon_dest, [PrivacyBox("manual_pii_box", 10, 10, 40, 40)])
    assert anon_dest.exists()

    # Invalid CLI paths return exit 1 with understandable error message
    bad_root = tmp_path / "nonexistent_root"
    assert cli_main(["--data-root", str(bad_root), "validate-registry"]) == 1
    assert cli_main(["--data-root", str(bad_root), "ingest"]) == 1
    captured = capsys.readouterr()
    assert "not found" in captured.err
