"""Phase 5.6 tests for actual dataset curation, review inventory, progress, redaction, and annotator UI."""

from __future__ import annotations

import json
import threading
import urllib.error
import urllib.request
from pathlib import Path

import cv2
import numpy as np
import pytest

from road_hazard_dataset.annotator_server import start_annotator_server
from road_hazard_dataset.curation import build_review_inventory, compute_curation_dashboard
from road_hazard_dataset.review import (
    load_review_decisions,
    load_review_progress,
    record_review_progress,
    save_review_decision,
    save_yolo_annotations_safe,
)


def _setup_synthetic_dataset(tmp_path: Path) -> Path:
    root = tmp_path / "road-hazards"
    for sub in ("manifests", "processed", "annotations", "reports", "staging/anonymized"):
        (root / sub).mkdir(parents=True, exist_ok=True)

    img = np.zeros((120, 160, 3), dtype=np.uint8)
    img[:, :] = (40, 80, 120)
    img_path = root / "processed" / "img_001.jpg"
    cv2.imwrite(str(img_path), img)

    (root / "annotations" / "img_001.txt").write_text("3 0.5 0.5 0.4 0.3\n", encoding="utf-8")
    (root / "manifests" / "source_registry.json").write_text(
        json.dumps(
            {
                "schemaVersion": "1.0.0",
                "sources": [
                    {
                        "datasetId": "indian_footpath_zenodo_15414238",
                        "name": "Indian Footpath Damage Segmentation Dataset",
                        "sourceUrl": "https://zenodo.org/records/15414238",
                        "publisher": "Priti Chakurkar (Zenodo, 2025)",
                        "codeLicense": "N/A",
                        "imageLicense": "CC BY 4.0",
                        "licenseVerificationStatus": "verified",
                        "approvedForTraining": True,
                        "attributionRequired": True,
                        "attributionText": "Chakurkar, Priti (2025)",
                        "commercialUseRestriction": "None under CC BY 4.0",
                        "shareAlikeRequired": False,
                        "downloadStatus": "pilot_40_pairs_imported_39_valid",
                        "includedClasses": ["broken_footpath"],
                        "sourceVersion": "2025",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    (root / "manifests" / "ingestion_manifest.json").write_text(
        json.dumps(
            {
                "records": [
                    {
                        "image_id": "img_001",
                        "original_filename": "sample_001.jpg",
                        "source_dataset": "indian_footpath_zenodo_15414238",
                        "relative_source_path": "raw/indian_footpath_zenodo_15414238/sample_001.jpg",
                        "scene_group_id": "scene_a",
                        "quality_status": "accepted",
                        "processed_path": "img_001.jpg",
                        "width": 160,
                        "height": 120,
                        "image_format": "JPEG",
                        "exif_orientation_applied": True,
                        "sha256": "abc123",
                        "perceptual_dhash": "0000000000000000",
                        "license_reference": "CC BY 4.0",
                        "rejection_reason": None,
                        "viewpoint": "pedestrian_eye_level",
                        "is_hard_negative": False,
                        "hard_negative_category": None,
                    }
                ]
            }
        ),
        encoding="utf-8",
    )
    return root


def test_review_inventory_creation_and_pii_exclusion(tmp_path: Path) -> None:
    root = _setup_synthetic_dataset(tmp_path)
    records = build_review_inventory(root, save=True)
    assert len(records) == 1
    rec = records[0]
    assert rec.image_id == "img_001"
    assert rec.image_filename == "sample_001.jpg"
    assert rec.width == 160
    assert rec.height == 120
    assert rec.annotation_status == "valid_boxes"
    assert rec.existing_box_count == 1
    assert rec.privacy_review_status == "pending"
    assert rec.human_review_status == "pending"

    inv_file = root / "manifests" / "review_inventory.json"
    assert inv_file.exists()
    raw = json.loads(inv_file.read_text(encoding="utf-8"))
    assert raw["totalImages"] == 1
    serialized = json.dumps(raw)
    assert "gps" not in serialized.lower()


def test_progress_distinguishes_opened_from_reviewed(tmp_path: Path) -> None:
    root = _setup_synthetic_dataset(tmp_path)
    progress_path = root / "manifests" / "review_progress.json"
    decisions_path = root / "manifests" / "review_decisions.json"

    state = record_review_progress(progress_path, last_opened_image_id="img_001")
    assert state["lastOpenedImageId"] == "img_001"
    assert state["lastReviewedImageId"] is None

    save_review_decision(
        decisions_path,
        image_id="img_001",
        annotation_review_status="reviewed",
        privacy_review_status="cleared",
        is_hard_negative=True,
        hard_negative_category="wet_asphalt",
        hard_negative_reason="Glossy puddle reflection on intact pavement",
        reviewer_note="Verified in local UI",
        progress_path=progress_path,
    )
    loaded = load_review_progress(progress_path)
    assert loaded["lastReviewedImageId"] == "img_001"

    decisions = load_review_decisions(decisions_path)
    assert decisions["img_001"].hard_negative_reason == "Glossy puddle reflection on intact pavement"


def test_redaction_required_blocks_approval_until_redacted_copy_exists(tmp_path: Path) -> None:
    root = _setup_synthetic_dataset(tmp_path)
    decisions_path = root / "manifests" / "review_decisions.json"

    with pytest.raises(ValueError, match="requiring redaction"):
        save_review_decision(
            decisions_path,
            image_id="img_001",
            annotation_review_status="approved",
            privacy_review_status="requires_redaction",
        )

    dec = save_review_decision(
        decisions_path,
        image_id="img_001",
        annotation_review_status="approved",
        privacy_review_status="requires_redaction",
        redacted_copy_path="staging/anonymized/img_001.jpg",
    )
    assert dec.annotation_review_status == "approved"
    assert dec.redacted_copy_path == "staging/anonymized/img_001.jpg"


def test_box_edit_writes_backup_and_audit_log(tmp_path: Path) -> None:
    root = _setup_synthetic_dataset(tmp_path)
    ann_dir = root / "annotations"
    ok, errors = save_yolo_annotations_safe(
        "img_001",
        [{"class_id": 0, "cx": 0.4, "cy": 0.6, "width": 0.2, "height": 0.25}],
        ann_dir,
        note="Reclassified after visual review",
    )
    assert ok is True
    assert errors == []
    backups = list((ann_dir / "_backups").glob("img_001.*.txt"))
    assert len(backups) == 1
    audit_lines = (ann_dir / "_audit_log.jsonl").read_text(encoding="utf-8").strip().splitlines()
    assert len(audit_lines) == 1
    entry = json.loads(audit_lines[0])
    assert entry["imageId"] == "img_001"
    assert entry["boxCount"] == 1


def test_annotator_server_endpoints_and_ui_features(tmp_path: Path) -> None:
    root = _setup_synthetic_dataset(tmp_path)
    srv = start_annotator_server(root, host="127.0.0.1", port=0)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{port}"
        html = urllib.request.urlopen(f"{base}/").read().decode("utf-8")
        for token in ("zoomInBtn", "modePanBtn", "modeRedactBtn", "resumeBtn", "dashboardGrid", "hardNegReason"):
            assert token in html

        dash = json.loads(urllib.request.urlopen(f"{base}/api/dashboard").read().decode("utf-8"))
        assert dash["totalImages"] == 1
        assert dash["pendingImages"] == 1
        assert dash["reviewedImages"] == 0

        # Opening an image records lastOpenedImageId without marking it reviewed
        req_prog = urllib.request.Request(
            f"{base}/api/progress",
            data=json.dumps({"last_opened_image_id": "img_001"}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        prog = json.loads(urllib.request.urlopen(req_prog).read().decode("utf-8"))
        assert prog["lastOpenedImageId"] == "img_001"
        assert prog["lastReviewedImageId"] is None

        # Approving while requires_redaction without redacted_copy_path fails with 400
        bad_rev = urllib.request.Request(
            f"{base}/api/review/img_001",
            data=json.dumps(
                {
                    "annotation_review_status": "approved",
                    "privacy_review_status": "requires_redaction",
                }
            ).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with pytest.raises(urllib.error.HTTPError) as exc_info:
            urllib.request.urlopen(bad_rev)
        assert exc_info.value.code == 400

        # Redact a region into staging/anonymized/img_001.jpg
        req_red = urllib.request.Request(
            f"{base}/api/redact/img_001",
            data=json.dumps({"regions": [{"x": 0.1, "y": 0.1, "width": 0.2, "height": 0.2, "normalized": True}]}).encode(
                "utf-8"
            ),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        red_resp = json.loads(urllib.request.urlopen(req_red).read().decode("utf-8"))
        assert red_resp["ok"] is True
        assert (root / red_resp["redacted_copy_path"]).exists()

        # Now approving with redacted_copy_path succeeds and updates dashboard
        ok_rev = urllib.request.Request(
            f"{base}/api/review/img_001",
            data=json.dumps(
                {
                    "annotation_review_status": "approved",
                    "privacy_review_status": "requires_redaction",
                    "redacted_copy_path": red_resp["redacted_copy_path"],
                    "reviewer_note": "Face blurred in staging copy",
                }
            ).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        rev_resp = json.loads(urllib.request.urlopen(ok_rev).read().decode("utf-8"))
        assert rev_resp["ok"] is True

        dash_after = compute_curation_dashboard(root)
        assert dash_after["reviewedImages"] == 1
        assert dash_after["pendingImages"] == 0
        assert dash_after["requiresRedaction"] == 1
    finally:
        srv.shutdown()
        srv.server_close()
