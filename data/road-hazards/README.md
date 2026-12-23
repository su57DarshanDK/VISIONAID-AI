# Road Hazard Dataset Workspace (`data/road-hazards/`)

> **Privacy & Git Hygiene:** All raw photographs, processed images, annotations, splits, sensitive reports, and training exports in this directory are **Git-ignored** and remain **strictly local** on your workstation. Only this `README.md` and `manifests/source_registry.json` are tracked in Git.

## Directory Layout

```text
data/road-hazards/
├── raw/            # Untouched licensed source datasets & consented first-party captures (grouped by source_id/scene_id)
├── staging/        # Temporary working copies during privacy review / optional local anonymization
├── processed/      # Normalized, EXIF-oriented, deduplicated images ready for annotation/splitting
├── annotations/    # YOLO .txt label files (6 classes, 0..5) + ambiguous/ignore tracking metadata
├── splits/         # Deterministic scene/group-level train / val / test manifests (70 / 15 / 15)
├── manifests/      # source_registry.json (tracked) + generated ingestion/privacy/hard-negative manifests (Git-ignored)
├── reports/        # Generated quality, leakage, privacy, and balance reports (Git-ignored)
├── exports/        # YOLOX-compatible dataset configs, class lists, and split path files (Git-ignored)
└── README.md       # This guide
```

## Exact Class Order (Phase 5.1 Taxonomy)

| Class ID | YOLO Name               | Taxonomy Label          |
| -------- | ----------------------- | ----------------------- |
| `0`      | `pothole`               | `POTHOLE`               |
| `1`      | `open_drain`            | `OPEN_DRAIN`            |
| `2`      | `uncovered_manhole`     | `UNCOVERED_MANHOLE`     |
| `3`      | `broken_footpath`       | `BROKEN_FOOTPATH`       |
| `4`      | `road_debris`           | `ROAD_DEBRIS`           |
| `5`      | `construction_obstacle` | `CONSTRUCTION_OBSTACLE` |

## Placing Licensed Source Datasets

1. **Verify license first** in `manifests/source_registry.json`. Never place a dataset with `licenseVerificationStatus !== "verified"` or unapproved redistribution/usage terms into training.
2. Create a folder under `raw/<dataset_id>/<scene_or_sequence_id>/` (e.g., `raw/chennai_drainage_zenodo/seq_001/`).
3. For first-party consented pedestrian captures, group clips/bursts by walking route & session under `raw/first_party_pedestrian/<city_date_route_seq>/`.
4. For hard-negative background scenes (shadows, flat puddles, intact manhole covers, normal paver tiles), place under `raw/hard_negatives/<scene_id>/` or tag via the ingestion CLI.
5. Run the Python pipeline (`ai-engine/road_hazard_dataset/`) to ingest, check SHA-256 & perceptual duplicates, run local privacy review, annotate, split by scene, validate, and export for YOLOX.
