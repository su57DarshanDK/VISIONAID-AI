# Phase 5.5 — Dataset Quality, Annotation Workflow & Training Readiness

> **Scope:** Dataset auditing, local annotation & review tooling, privacy/licence gating, and honest six-class readiness reporting. **Zero new datasets downloaded; zero six-class model training performed.**

---

## 1. Dataset Audit Architecture (`audit.py`)

Run a non-destructive audit across `data/road-hazards/`:

```powershell
$env:PYTHONPATH = "ai-engine/road_hazard_dataset/src"
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli audit
```

Generates `data/road-hazards/reports/dataset_audit_report.json` and `.md` verifying:

- Image readability & decoding (`processed/`) without modifying source images.
- Exact & near-duplicate counts, missing scene groups, and missing attribution.
- YOLO annotation checks (`annotations.py`): missing/orphan `.txt`, invalid or out-of-bounds coordinates, **degenerate/extremely small boxes**, unknown class IDs (`0..5`), **duplicate annotation records**, empty negatives, and `ambiguous_ignore` counts.

---

## 2. Local Development Annotation & Review Workflow

Start the local-only (`127.0.0.1`) browser annotator tool (never exposed in the end-user iPhone 14 app):

```powershell
$env:PYTHONPATH = "ai-engine/road_hazard_dataset/src"
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli annotate-ui --port 8765
```

1. **Draw / Edit / Delete Boxes** for classes `0..5` (`0 pothole`, `1 open_drain`, `2 uncovered_manhole`, `3 broken_footpath`, `4 road_debris`, `5 construction_obstacle`).
2. **Safe Save (`review.py`):** Coordinates are validated **before** writing; existing `.txt` files are backed up to `annotations/_backups/`, and every change is logged to `annotations/_audit_log.jsonl`.
3. **Review & Hard Negatives:** Mark `annotation_review_status` (`approved`, `ambiguous_ignore`, `rejected`), `privacy_review_status` (`cleared_no_pii`, `cleared_anonymized`, `pii_flagged_hold`), and explicit hard-negative category (`road_shadow`, `flat_puddle`, etc.) in `manifests/review_decisions.json`.

---

## 3. Current Dataset & Readiness Status

- **Approved images (`indian_footpath_zenodo_15414238`, `CC BY 4.0`):** `39` accepted (`1` corrupt `1000.jpg` rejected, `0` duplicates).
- **Approved bounding boxes:** `48` `broken_footpath` boxes (`38` boxed + `1` empty negative; `0` orphans).
- **Excluded unverified source:** `rdd2022_india` (`50` staged images / `110` `D40` boxes) remains excluded (`approvedForTraining: false`).
- **Privacy:** `faceDetectorAvailable: false` (`0` images manually cleared in `review_decisions.json` yet).
- **Scenes & Training Readiness:** `2` scene groups (`< 3` for 3-way split), `5` missing classes (`pothole`, `open_drain`, `uncovered_manhole`, `road_debris`, `construction_obstacle`) → **`ready_for_six_class_training: false`**, `ready_for_pipeline_smoke_test: true`.
