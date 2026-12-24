"""Command-line interface for the Phase 5.2 road hazard dataset pipeline."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .acquisition import download_file_resumable, safe_extract_zip
from .annotations import find_orphaned_label_files, parse_and_validate_yolo_label
from .annotator_server import start_annotator_server
from .audit import run_dataset_audit, save_dataset_audit_report
from .collection import create_collection_session_scaffold
from .constants import DATASET_SUBDIRS, DEFAULT_RANDOM_SEED
from .curation import build_review_inventory, compute_curation_dashboard
from .importers import stage_zeno_footpath_dataset
from .ingestion import IngestedImageRecord, ingest_raw_directory, save_ingestion_manifest
from .privacy import run_privacy_review, save_privacy_report
from .registry import (
    get_approved_source_map,
    load_source_registry,
    parse_registry_entries,
    validate_source_registry,
)
from .reporting import generate_dataset_quality_report, save_quality_report
from .splitting import build_scene_splits, save_split_manifests
from .yolox_export import export_yolox_dataset


def _load_records(manifest_path: Path) -> list[IngestedImageRecord]:
    if not manifest_path.exists():
        return []
    raw = json.loads(manifest_path.read_text(encoding="utf-8"))
    return [IngestedImageRecord(**item) for item in raw.get("records", [])]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="road-hazard-dataset",
        description="VISIONAID AI Phase 5.2 Indian Road Hazard Dataset Pipeline",
    )
    parser.add_argument(
        "--data-root",
        type=Path,
        default=Path("data/road-hazards"),
        help="Root directory of the local road-hazard dataset workspace",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("init-dirs", help="Ensure local dataset subdirectories exist")

    p_coll = sub.add_parser(
        "init-collection-session",
        help="Create a first-party collection session & scene folder with privacy-safe metadata",
    )
    p_coll.add_argument("--session", required=True, help="Collection session ID")
    p_coll.add_argument("--scene", required=True, help="Scene group ID")
    p_coll.add_argument("--category", default="pothole", help="Hazard or hard-negative category")
    p_coll.add_argument("--lighting", default="daylight_clear", help="Lighting condition")
    p_coll.add_argument("--weather", default="dry", help="Weather condition")
    p_coll.add_argument("--consent-confirmed", action="store_true", help="Confirm collection consent")

    sub.add_parser("validate-registry", help="Validate source_registry.json")
    sub.add_parser("ingest", help="Ingest raw images with SHA-256 & perceptual deduplication")

    p_priv = sub.add_parser("privacy-scan", help="Run local privacy face scan on accepted images")
    p_priv.add_argument("--anonymize", action="store_true", help="Write blurred copies to staging/anonymized")

    sub.add_parser("validate-annotations", help="Validate 6-class YOLO label files")

    p_split = sub.add_parser("split", help="Run deterministic scene-level 70/15/15 split")
    p_split.add_argument("--seed", type=int, default=DEFAULT_RANDOM_SEED)

    sub.add_parser("report", help="Generate dataset balance & quality report")
    sub.add_parser("audit", help="Run comprehensive non-destructive dataset audit")
    sub.add_parser("build-inventory", help="Build PII-free review_inventory.json for accepted images")
    sub.add_parser("curation-dashboard", help="Print live Phase 5.6 curation & review progress summary")
    p_ui = sub.add_parser("annotate-ui", help="Start local dev-only annotation & review UI")
    p_ui.add_argument("--port", type=int, default=8765)
    sub.add_parser("export-yolox", help="Export YOLOX training config and split lists")

    p_acq = sub.add_parser(
        "acquire-zenodo-footpath",
        help="Resumably download, verify, extract, and stage Zenodo 15414238 (CC BY 4.0)",
    )
    p_acq.add_argument("--skip-extract", action="store_true", help="Download and verify MD5 only")

    args = parser.parse_args(argv)
    root: Path = args.data_root
    registry_path = root / "manifests" / "source_registry.json"
    ingestion_manifest_path = root / "manifests" / "ingestion_manifest.json"

    if args.command == "init-dirs":
        for d in DATASET_SUBDIRS:
            (root / d).mkdir(parents=True, exist_ok=True)
        print(f"Initialized dataset directories under {root}")
        return 0

    if args.command == "init-collection-session":
        created = create_collection_session_scaffold(
            root / "raw",
            args.session,
            args.scene,
            hazard_category=args.category,
            lighting_condition=args.lighting,
            weather_condition=args.weather,
            consent_confirmed=bool(args.consent_confirmed),
        )
        print(f"Created collection session folder -> {created}")
        return 0

    if args.command == "validate-registry":
        if not registry_path.exists():
            print(f"Error: source registry not found at {registry_path}", file=sys.stderr)
            return 1
        res = validate_source_registry(load_source_registry(registry_path))
        print(json.dumps({"valid": res.valid, "errors": res.errors, "approved": res.approved_sources}, indent=2))
        return 0 if res.valid else 1

    if args.command == "ingest":
        if not registry_path.exists():
            print(f"Error: source registry not found at {registry_path}", file=sys.stderr)
            return 1
        if not (root / "raw").exists():
            print(f"Error: raw dataset directory not found at {root / 'raw'}", file=sys.stderr)
            return 1
        approved = get_approved_source_map(registry_path)
        records = ingest_raw_directory(root / "raw", root / "processed", approved)
        save_ingestion_manifest(records, ingestion_manifest_path)
        print(f"Ingested {len(records)} total file(s) -> {ingestion_manifest_path}")
        return 0

    if args.command == "privacy-scan":
        records = _load_records(ingestion_manifest_path)
        entries = [
            (r.image_id, root / "processed" / r.processed_path)
            for r in records
            if r.quality_status == "accepted" and r.processed_path
        ]
        results = run_privacy_review(
            entries,
            root / "staging" / "anonymized",
            create_anonymized_copies=bool(args.anonymize),
        )
        out = root / "reports" / "privacy_review_report.json"
        save_privacy_report(results, out)
        print(f"Scanned {len(results)} image(s) -> {out}")
        return 0

    if args.command == "validate-annotations":
        records = _load_records(ingestion_manifest_path)
        accepted = [r for r in records if r.quality_status == "accepted"]
        validations = [
            parse_and_validate_yolo_label(r.image_id, root / "annotations" / f"{r.image_id}.txt")
            for r in accepted
        ]
        orphans = find_orphaned_label_files({r.image_id for r in accepted}, root / "annotations")
        invalid_count = sum(1 for v in validations if not v.valid)
        print(json.dumps({"checked": len(validations), "invalid": invalid_count, "orphans": orphans}, indent=2))
        return 0 if invalid_count == 0 and not orphans else 1

    if args.command in ("split", "report", "export-yolox"):
        records = _load_records(ingestion_manifest_path)
        accepted = [r for r in records if r.quality_status == "accepted"]
        annotations_by_id = {
            r.image_id: parse_and_validate_yolo_label(r.image_id, root / "annotations" / f"{r.image_id}.txt")
            for r in accepted
        }
        seed = getattr(args, "seed", DEFAULT_RANDOM_SEED)
        bundle = build_scene_splits(records, seed=seed)

        if args.command == "split":
            save_split_manifests(bundle, annotations_by_id, root / "splits")
            print(f"Saved split manifests -> {root / 'splits'}")
            return 0

        if args.command == "report":
            entries = parse_registry_entries(load_source_registry(registry_path))
            report = generate_dataset_quality_report(records, annotations_by_id, bundle, entries)
            save_quality_report(
                report,
                root / "reports" / "dataset_quality_report.json",
                root / "reports" / "dataset_quality_report.md",
            )
            print(f"Saved quality report -> {root / 'reports' / 'dataset_quality_report.json'}")
            return 0

    if args.command == "audit":
        audit_rep = run_dataset_audit(root)
        save_dataset_audit_report(
            audit_rep,
            root / "reports" / "dataset_audit_report.json",
            root / "reports" / "dataset_audit_report.md",
        )
        print(json.dumps(audit_rep, indent=2))
        return 0

    if args.command == "build-inventory":
        inv = build_review_inventory(root, save=True)
        print(
            json.dumps(
                {
                    "inventoryCount": len(inv),
                    "inventoryPath": str(root / "manifests" / "review_inventory.json"),
                },
                indent=2,
            )
        )
        return 0

    if args.command == "curation-dashboard":
        print(json.dumps(compute_curation_dashboard(root), indent=2))
        return 0

    if args.command == "annotate-ui":
        srv = start_annotator_server(root, port=int(args.port))
        print(f"Local annotator running at http://127.0.0.1:{args.port}/ (Ctrl+C to stop)")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            srv.shutdown()
        return 0

        written = export_yolox_dataset(bundle, root / "processed", root / "annotations", root / "exports")
        print(f"Exported YOLOX config ({len(written)} files) -> {root / 'exports'}")
        return 0

    if args.command == "acquire-zenodo-footpath":
        dl_dir = root / "staging" / "downloads" / "zenodo_15414238"
        zip_path = dl_dir / "Indian_Footpath_Damage_Segmentation_Dataset.zip"
        res = download_file_resumable(
            "https://zenodo.org/records/15414238/files/Indian%20Footpath%20Damage%20Segmentation%20Dataset.zip?download=1",
            zip_path,
            expected_size_bytes=4504525071,
            expected_md5="edafaba9d33ba8d9c3e989a33e0affb4",
            timeout_sec=30,
        )
        if res.status == "failed":
            print(f"Error downloading Zenodo 15414238: {res.error}", file=sys.stderr)
            return 1
        if not args.skip_extract:
            extract_dir = root / "staging" / "extracted" / "zenodo_15414238"
            safe_extract_zip(zip_path, extract_dir)
            staged = stage_zeno_footpath_dataset(extract_dir, root / "raw" / "indian_footpath_zenodo_15414238")
            # Convert matched masks into YOLO broken_footpath labels after ingestion
            print(json.dumps({"download": res.status, "staged": {k: v for k, v in staged.items() if k != "pairs"}}, indent=2))
        else:
            print(json.dumps({"download": res.status, "sha256": res.sha256, "md5": res.md5}, indent=2))
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
