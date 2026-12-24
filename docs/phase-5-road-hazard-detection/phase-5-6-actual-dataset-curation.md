# Phase 5.6 — Actual Dataset Curation & Annotation Review

## 1. Objective

Phase 5.6 upgrades the VISIONAID AI road-hazard dataset workflow from passive ingestion and schema validation to **actual image-by-image human curation, annotation review, privacy verification, and hard-negative identification** over the existing approved dataset (`data/road-hazards/`).

No new datasets were downloaded and no six-class training was started in this phase.

## 2. Verified Dataset Baseline

Audited directly against `data/road-hazards/` before human review:

- **Accepted approved images:** 39 (`indian_footpath_zenodo_15414238`, CC BY 4.0)
- **Rejected images:** 1 (`corrupt_or_unreadable_image`)
- **Annotated images with boxes:** 38 (`broken_footpath`: 48 boxes)
- **Empty negative label files:** 1
- **Distinct scene groups:** 2
- **Pending human annotation review:** 39 / 39 (`images_actually_reviewed = 0`)
- **Pending manual privacy review:** 39 / 39 (`faceDetectorAvailable = false`)
- **Approved hard negatives:** 0 / 39
- **Excluded unapproved pilot:** `rdd2022_india` (50 staged images, `approvedForTraining = false`)

All 39 accepted images remain at `pending` until a human reviewer inspects them in the local UI. Opening an image in the UI never marks it as reviewed.

## 3. Implemented Curation Components

### 3.1 Review Inventory & Progress (`curation.py`, `review.py`)

- `build_review_inventory(data_root, save=True)` writes a PII-free `manifests/review_inventory.json` containing `image_id`, `original_filename`, `source_dataset`, `scene_group_id`, `width`, `height`, `annotation_status`, `existing_box_count`, `privacy_review_status`, `hard_negative_review_status`, `human_review_status`, `reviewer_notes`, and `last_review_timestamp`.
- `review_progress.json` tracks `last_opened_image_id`, `last_reviewed_image_id`, and `reviewed_image_ids` separately so resuming a session never conflates viewing with completing review.
- `save_review_decision(...)` enforces a safety gate: an image with `privacy_review_status = "requires_redaction"` cannot be marked `annotation_review_status = "approved"` unless `redacted_copy_path` is recorded.

### 3.2 Local-Only Review & Annotation UI (`annotator_server.py`)

Bound strictly to `127.0.0.1` with zero external network calls:

- **Navigation & Resume:** `Prev`, `Next`, `Next Pending`, `Resume Last`, and image selector dropdown.
- **Zoom & Pan Canvas:** `Zoom +`, `Zoom -`, mouse wheel zoom, `Reset View`, `Pan` mode (or `Shift` + drag).
- **Box Editing:** Draw new boxes with active class, select existing boxes, reassign class ID, delete box, and save via `save_yolo_annotations_safe(...)` (automatic backup in `annotations/_backups/` and append-only `annotations/_audit_log.jsonl`).
- **Privacy & Redaction:** `Redact Region` canvas mode calls `POST /api/redact/<image_id>` using `privacy.anonymize_regions_to_copy(...)` to write Gaussian-blurred copies into `staging/anonymized/<image_id>.jpg` without altering `raw/` or `processed/`.
- **Hard-Negative Tagging:** Checkbox, category selector (`road_shadow`, `flat_puddle`, `wet_asphalt`, `oil_stain`, `road_marking`, `intact_manhole`, `intact_drain`, `normal_paving`, `tactile_paving`, `repair_patch`), and `hard_negative_reason` text field.
- **Live Dashboard:** `GET /api/dashboard` displays total, reviewed, pending, privacy-cleared, requires-redaction, and hard-negative counts.

### 3.3 CLI & Readiness Reporting (`cli.py`, `readiness.py`)

- `python -m road_hazard_dataset.cli build-inventory` generates `manifests/review_inventory.json`.
- `python -m road_hazard_dataset.cli curation-dashboard` prints live curation counts.
- `evaluate_dataset_readiness(...)` now reports `images_actually_reviewed`, `images_pending_review`, `images_requiring_redaction`, and `images_with_corrected_annotations`, keeping `ready_for_six_class_training = false`.

## 4. Launching Human Review Locally

Run from `C:\VISIONAID-AI` with the dataset virtual environment:

```powershell
$env:PYTHONPATH = "ai-engine/road_hazard_dataset/src"
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli build-inventory
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli annotate-ui --port 8765
```

Then open `http://127.0.0.1:8765/` in a local browser to review all 39 images, verify bounding boxes, tag hard negatives, and complete manual privacy checks.
