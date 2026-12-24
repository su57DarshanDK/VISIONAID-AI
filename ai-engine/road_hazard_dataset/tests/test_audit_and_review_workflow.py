"""Tests for Phase 5.5 dataset audit, annotation review workflow, and local annotator server."""

from __future__ import annotations

import json
import threading
import urllib.request
from pathlib import Path

import pytest
from PIL import Image

from road_hazard_dataset.annotations import parse_and_validate_yolo_label
from road_hazard_dataset.annotator_server import start_annotator_server
from road_hazard_dataset.audit import run_dataset_audit, save_dataset_audit_report
from road_hazard_dataset.ingestion import ingest_raw_directory, save_ingestion_manifest
from road_hazard_dataset.registry import DatasetSourceEntry
from road_hazard_dataset.review import (
    load_review_decisions,
    save_review_decision,
    save_yolo_annotations_safe,
)


def _approved() -> dict[str, DatasetSourceEntry]:
    return {
        "indian_footpath_zenodo_15414238": DatasetSourceEntry(
            dataset_id="indian_footpath_zenodo_15414238",
            name="Footpath",
            source_url="https://zenodo.org/records/15414238",
            publisher="Zenodo",
            code_license="N/A",
            image_license="CC BY 4.0",
            license_verification_status="verified",
            approved_for_training=True,
            attribution_required=True,
            commercial_use_restriction="None",
            share_alike_required=False,
            download_status="local",
            included_classes=("broken_footpath",),
            source_version="1.0",
        )
    }


def test_degenerate_small_box_and_duplicate_annotation_rejected(tmp_path: Path) -> None:
    lbl = tmp_path / "lbl.txt"
    lbl.write_text(
        "3 0.5 0.5 0.001 0.001\n"
        "3 0.5 0.5 0.2 0.2\n"
        "3 0.5 0.5 0.2 0.2\n",
        encoding="utf-8",
    )
    res = parse_and_validate_yolo_label("img1", lbl)
    assert res.valid is False
    assert any("degenerate" in e for e in res.errors)
    assert any("duplicate annotation record" in e for e in res.errors)


def test_safe_annotation_save_creates_backup_and_audit_log(tmp_path: Path) -> None:
    ann_dir = tmp_path / "annotations"
    ok1, errs1 = save_yolo_annotations_safe(
        "img_01",
        [{"class_id": 3, "cx": 0.5, "cy": 0.5, "width": 0.2, "height": 0.2}],
        ann_dir,
    )
    assert ok1 is True and errs1 == []

    # Invalid edit must be rejected BEFORE overwriting existing valid file
    ok_bad, errs_bad = save_yolo_annotations_safe(
        "img_01",
        [{"class_id": 9, "cx": 0.5, "cy": 0.5, "width": 0.2, "height": 0.2}],
        ann_dir,
    )
    assert ok_bad is False
    assert "Unknown class_id" in errs_bad[0]
    assert "3 0.500000" in (ann_dir / "img_01.txt").read_text(encoding="utf-8")

    # Valid overwrite backs up previous file and appends audit log
    ok2, errs2 = save_yolo_annotations_safe("img_01", [], ann_dir, note="cleared empty negative")
    assert ok2 is True and errs2 == []
    assert len(list((ann_dir / "_backups").glob("img_01.*.txt"))) == 1
    log_lines = (ann_dir / "_audit_log.jsonl").read_text(encoding="utf-8").splitlines()
    assert len(log_lines) == 2


def test_review_decisions_hard_negative_and_privacy_validation(tmp_path: Path) -> None:
    dec_path = tmp_path / "manifests" / "review_decisions.json"
    with pytest.raises(ValueError, match="Hard negative requires"):
        save_review_decision(
            dec_path,
            image_id="img_1",
            annotation_review_status="approved",
            privacy_review_status="cleared_no_pii",
            is_hard_negative=True,
            hard_negative_category="invalid_cat",
        )

    save_review_decision(
        dec_path,
        image_id="img_1",
        annotation_review_status="ambiguous_ignore",
        privacy_review_status="pii_flagged_hold",
        is_hard_negative=False,
        reviewer_note="Needs blur",
    )
    loaded = load_review_decisions(dec_path)
    assert loaded["img_1"].annotation_review_status == "ambiguous_ignore"
    assert loaded["img_1"].privacy_review_status == "pii_flagged_hold"


def test_dataset_audit_and_local_annotator_http_server(tmp_path: Path) -> None:
    raw = tmp_path / "raw" / "indian_footpath_zenodo_15414238" / "scene_1"
    raw.mkdir(parents=True)
    img_p = raw / "photo.jpg"
    Image.new("RGB", (640, 480), (40, 80, 120)).save(img_p, "JPEG")

    reg_path = tmp_path / "manifests" / "source_registry.json"
    reg_path.parent.mkdir(parents=True, exist_ok=True)
    reg_path.write_text(
        json.dumps(
            {
                "schemaVersion": "1.0.0",
                "sources": [
                    {
                        "datasetId": "indian_footpath_zenodo_15414238",
                        "name": "Footpath",
                        "sourceUrl": "https://zenodo.org/records/15414238",
                        "publisher": "Zenodo",
                        "codeLicense": "N/A",
                        "imageLicense": "CC BY 4.0",
                        "licenseVerificationStatus": "verified",
                        "approvedForTraining": True,
                        "attributionRequired": True,
                        "commercialUseRestriction": "None",
                        "shareAlikeRequired": False,
                        "downloadStatus": "local",
                        "includedClasses": ["broken_footpath"],
                        "sourceVersion": "1.0",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )

    records = ingest_raw_directory(tmp_path / "raw", tmp_path / "processed", _approved())
    save_ingestion_manifest(records, tmp_path / "manifests" / "ingestion_manifest.json")
    img_id = records[0].image_id

    srv = start_annotator_server(tmp_path, host="127.0.0.1", port=0)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/images", timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        assert len(data["images"]) == 1
        assert data["images"][0]["image_id"] == img_id

        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/api/annotations/{img_id}",
            data=json.dumps({"boxes": [{"class_id": 3, "cx": 0.5, "cy": 0.5, "width": 0.3, "height": 0.2}]}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            assert json.loads(resp.read().decode("utf-8"))["ok"] is True

        req_rev = urllib.request.Request(
            f"http://127.0.0.1:{port}/api/review/{img_id}",
            data=json.dumps(
                {
                    "annotation_review_status": "approved",
                    "privacy_review_status": "cleared_no_pii",
                    "is_hard_negative": False,
                    "reviewer_note": "Verified box",
                }
            ).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req_rev, timeout=5) as resp:
            assert json.loads(resp.read().decode("utf-8"))["ok"] is True
    finally:
        srv.shutdown()
        srv.server_close()

    audit = run_dataset_audit(tmp_path)
    assert audit["images"]["accepted"] == 1
    assert audit["annotations"]["boxesByClass"]["broken_footpath"] == 1
    assert audit["privacyAndReview"]["manuallyClearedPrivacyCount"] == 1
    save_dataset_audit_report(
        audit,
        tmp_path / "reports" / "dataset_audit_report.json",
        tmp_path / "reports" / "dataset_audit_report.md",
    )
    assert (tmp_path / "reports" / "dataset_audit_report.md").exists()
