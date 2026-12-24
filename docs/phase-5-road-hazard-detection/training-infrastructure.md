# Road Hazard Model Training Infrastructure — VISIONAID AI (Phase 5.3)

> **Status:** Training configuration, readiness gating, GPU/CUDA probe, checkpointing, evaluation metrics, and ONNX export preparation implemented. **Zero model training has been executed yet.**

---

## 1. Current Dataset Readiness Gate (`readiness.py`)

Inspected directly against `data/road-hazards/`:

- **Approved training data (`indian_footpath_zenodo_15414238`, `CC BY 4.0`):** **`39` valid images**, **`48` `broken_footpath` boxes** (`38` annotated + `1` empty negative), `1` corrupt image rejected (`1000.jpg`), `0` duplicates, `2` scene groups (`Test`, `Train`).
- **Excluded unapproved data:** `rdd2022_india` (`50` staged images / `110` `D40` boxes) remains excluded (`approvedForTraining: false`) pending image-level `CC BY-SA 4.0` confirmation.
- **Gate Result:** `ready_for_six_class_training: false` (`5` missing classes: `pothole`, `open_drain`, `uncovered_manhole`, `road_debris`, `construction_obstacle`, and `< 3` scene groups for 3-way split). `ready_for_pipeline_smoke_test: true`.

---

## 2. Hardware & CUDA Probe (`hardware.py`)

- **Host GPU:** `NVIDIA GeForce RTX 4060 Laptop GPU` (`8188 MiB` VRAM, driver `616.56`).
- **Active `.venv` (Python 3.12.10):** `torch` is **not installed** yet; `probe_compute_environment()` safely falls back to `cpu` (`batch_size=4`) without assuming CUDA works. When CUDA-enabled PyTorch is installed, `probe_compute_environment()` verifies `torch.cuda.is_available()`, VRAM, and AMP `fp16` (`batch_size=16` on `8 GB`).

---

## 3. Modules (`ai-engine/road_hazard_training/`)

- `readiness.py` — Enforces `approvedForTraining` license gate, checks class/scene/privacy/duplicate readiness.
- `config.py` — Locked 6-class **YOLOX-Tiny** (`Apache-2.0`, `416×416`, `BGR [0,255]`, pad `114`, strides `[8,16,32]`, `3549` predictions) YAML/JSON config + SHA-256 config hash.
- `hardware.py` — Safe PyTorch/CUDA/VRAM/AMP probe with CPU fallback.
- `checkpoints.py` — `CheckpointManager`, `ExperimentLogger` (`metrics.jsonl`), and `reproducibility.json`.
- `evaluation.py` — `Precision`, `Recall`, `mAP50`, `mAP50-95`, per-class metrics, and `(num_classes + 1)` confusion matrix (refuses empty evaluation sets).
- `export_prep.py` — Generates `road_hazard_yolox_tiny.template.json` matching `models/manifests/` schema without modifying `yolox_nano.json`.

---

## 4. Browser Integration Contract (`apps/web/src/services/hazards/hazardTypes.ts`)

Defines strict TypeScript types (`HazardClassId`, `HazardLabel`, `HazardDetection`, `HazardDetectionResult`, `HazardModelConfiguration`, `HazardEngineStatus`) ready for Phase 5.5 without altering any existing Phase 1–4 runtime files.
