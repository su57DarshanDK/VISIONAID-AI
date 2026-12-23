# Road Hazard Dataset Preparation Pipeline — VISIONAID AI (Phase 5.2)

> **Status:** Pipeline tooling, registry, validation, and tests implemented (Phase 5.2).
>
> **Data Status:** **Zero real street photographs or trained models are committed to Git.** No model training or mobile inference is performed in this phase.

---

## 1. Windows 11 + Python 3.12 Setup

The Windows development host has Python 3.12.10 alongside the `py` launcher. Create an isolated local virtual environment (Git-ignored under `.venv/`):

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r ai-engine/road_hazard_dataset/requirements.txt
```

### Dependencies (`ai-engine/road_hazard_dataset/requirements.txt`)

- `pillow>=10.4.0` — image verification, EXIF orientation transposition, EXIF stripping, perceptual `dHash`
- `pyyaml>=6.0.2` — YOLOX `dataset_config.yaml` export
- `opencv-python-headless>=4.10.0.84` — local Haar-cascade face candidate scanning and Gaussian-blur anonymization copies
- `pytest>=8.3.0` — automated unit & synthetic end-to-end tests

---

## 2. Local Dataset Workspace (`data/road-hazards/`)

All image data, annotations, splits, generated reports, and exports are **Git-ignored** (`.gitignore`). Only `data/road-hazards/README.md` and `data/road-hazards/manifests/source_registry.json` are tracked in Git.

```text
data/road-hazards/
├── raw/<dataset_id>/<scene_group_id>/   # Untouched licensed sources & consented captures
├── staging/anonymized/                  # Optional blurred research copies
├── processed/                           # EXIF-oriented, deduplicated JPEG copies
├── annotations/                         # YOLO .txt files (6 classes, 0..5)
├── splits/                              # Deterministic scene-level train/val/test manifests
├── manifests/                           # source_registry.json (tracked) + generated manifests (ignored)
├── reports/                             # Quality, leakage, and privacy reports (ignored)
└── exports/                             # YOLOX dataset_config.yaml, classes.txt, split lists (ignored)
```

---

## 3. Source & License Registry (`source_registry.json`)

Every external or first-party source must be registered in `data/road-hazards/manifests/source_registry.json` with:

- `datasetId`, `sourceUrl`, `publisher`, `sourceVersion`
- Separate `codeLicense` vs. `imageLicense`
- `licenseVerificationStatus` (`verified` vs. `needs_direct_portal_verification`)
- `approvedForTraining` (`false` unless `licenseVerificationStatus === "verified"`)
- `attributionRequired`, `commercialUseRestriction`, `shareAlikeRequired`, `downloadStatus`, `includedClasses`

`ingestion.py` refuses any directory whose `datasetId` is missing or not marked `approvedForTraining: true` with `licenseVerificationStatus: "verified"`.

---

## 4. Pipeline CLI Commands

Run from `C:\VISIONAID-AI` with `PYTHONPATH=ai-engine/road_hazard_dataset/src`:

```powershell
$env:PYTHONPATH = "ai-engine/road_hazard_dataset/src"
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli init-dirs
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli validate-registry
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli ingest
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli privacy-scan --anonymize
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli validate-annotations
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli split --seed 42
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli report
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli export-yolox
```
