"""Tests for Phase 5.2.1 collection session scaffolding, metadata sanitization, and reporting."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

from road_hazard_dataset.annotations import parse_and_validate_yolo_label
from road_hazard_dataset.cli import main as cli_main
from road_hazard_dataset.collection import (
    create_collection_session_scaffold,
    sanitize_session_metadata,
)
from road_hazard_dataset.ingestion import ingest_raw_directory
from road_hazard_dataset.registry import DatasetSourceEntry
from road_hazard_dataset.reporting import generate_dataset_quality_report
from road_hazard_dataset.splitting import build_scene_splits


def _approved_first_party() -> dict[str, DatasetSourceEntry]:
    return {
        "first_party_pedestrian_india": DatasetSourceEntry(
            dataset_id="first_party_pedestrian_india",
            name="First-Party Pedestrian",
            source_url="local://first-party",
            publisher="VISIONAID",
            code_license="Apache-2.0",
            image_license="Project-owned",
            license_verification_status="verified",
            approved_for_training=True,
            attribution_required=False,
            commercial_use_restriction="None",
            share_alike_required=False,
            download_status="local",
            included_classes=("pothole", "open_drain"),
            source_version="0.1.0",
        )
    }


def test_sanitize_session_metadata_strips_gps_keys() -> None:
    meta = sanitize_session_metadata(
        {
            "collection_session": "blr_2026_12_24_am",
            "hazard_category": "open_drain",
            "lighting_condition": "daylight_shadow",
            "weather_condition": "damp_post_rain",
            "consent_confirmed": True,
            "latitude": 12.9716,
            "longitude": 77.5946,
            "gps": {"lat": 12.97, "lon": 77.59},
        },
        fallback_session="fallback",
    )
    assert meta.collection_session == "blr_2026_12_24_am"
    assert meta.hazard_category == "open_drain"
    assert meta.lighting_condition == "daylight_shadow"
    assert meta.weather_condition == "damp_post_rain"
    assert meta.consent_confirmed is True
    assert not hasattr(meta, "latitude")
    assert not hasattr(meta, "gps")


def test_collection_scaffold_ingestion_and_extended_quality_report(tmp_path: Path) -> None:
    raw = tmp_path / "raw"
    proc = tmp_path / "processed"
    ann_dir = tmp_path / "annotations"
    ann_dir.mkdir()

    # Create 3 distinct scenes with portrait + landscape synthetic images
    for idx, (scene_id, size) in enumerate(
        [("scene_a", (480, 640)), ("scene_b", (640, 480)), ("scene_c", (480, 640))]
    ):
        session_dir = create_collection_session_scaffold(
            raw,
            session_id="session_01",
            scene_group_id=scene_id,
            hazard_category="pothole" if idx < 2 else "broken_footpath",
            lighting_condition="daylight_clear",
            weather_condition="dry",
            consent_confirmed=True,
        )
        img_path = session_dir / f"capture_{idx}.jpg"
        img = Image.new("RGB", size, (40 + idx * 50, 70, 90))
        draw = ImageDraw.Draw(img)
        if idx == 0:
            draw.rectangle([40, 50, 200, 220], fill=(220, 200, 40))
        elif idx == 1:
            draw.ellipse([260, 140, 560, 420], fill=(30, 210, 190))
        else:
            draw.polygon([(80, 520), (400, 500), (240, 120)], fill=(230, 80, 60))
        img.save(img_path, format="JPEG")

    approved = _approved_first_party()
    records = ingest_raw_directory(raw, proc, approved)
    accepted = [r for r in records if r.quality_status == "accepted"]
    assert len(accepted) == 3  # session_metadata.json files are NOT rejected as unsupported images
    assert {r.capture_orientation for r in accepted} == {"portrait", "landscape"}
    assert all(r.collection_session == "session_01" for r in accepted)
    assert all(r.license_status == "verified" for r in accepted)

    # Annotate 2 with boxes, 1 empty negative
    (ann_dir / f"{accepted[0].image_id}.txt").write_text("0 0.5 0.5 0.2 0.2\n", encoding="utf-8")
    (ann_dir / f"{accepted[1].image_id}.txt").write_text("3 0.5 0.5 0.3 0.2\n", encoding="utf-8")
    (ann_dir / f"{accepted[2].image_id}.txt").write_text("", encoding="utf-8")

    anns = {r.image_id: parse_and_validate_yolo_label(r.image_id, ann_dir / f"{r.image_id}.txt") for r in accepted}
    bundle = build_scene_splits(records, seed=42)
    report = generate_dataset_quality_report(records, anns, bundle, list(approved.values()))

    assert report["collectionSessionDistribution"] == {"session_01": 3}
    assert report["captureOrientationDistribution"] == {"landscape": 1, "portrait": 2}
    assert report["lightingDistribution"] == {"daylight_clear": 3}
    assert report["weatherDistribution"] == {"dry": 3}
    assert report["annotationCompletion"]["completionPercent"] == 100.0
    assert report["splitReadiness"]["readyFor3WaySplit"] is True


def test_cli_init_collection_session(tmp_path: Path) -> None:
    rc = cli_main(
        [
            "--data-root",
            str(tmp_path),
            "init-collection-session",
            "--session",
            "blr_walk_01",
            "--scene",
            "indiranagar_12th_main",
            "--category",
            "open_drain",
            "--consent-confirmed",
        ]
    )
    assert rc == 0
    meta = tmp_path / "raw" / "first_party_pedestrian_india" / "blr_walk_01" / "indiranagar_12th_main" / "session_metadata.json"
    assert meta.exists()
