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

## Placing Licensed Source Datasets & First-Party Captures

1. **Verify license first** in `manifests/source_registry.json`. Never place a dataset with `licenseVerificationStatus !== "verified"` or unapproved redistribution/usage terms into training.
2. Create a folder under `raw/<dataset_id>/<scene_or_sequence_id>/` (e.g., `raw/chennai_drainage_zenodo/seq_001/`).
3. For first-party consented pedestrian captures (Phase 5.2.1), use the CLI helper to create `raw/first_party_pedestrian_india/<session_id>/<scene_group_id>/` with a privacy-safe `session_metadata.json` (see [Collection Protocol](../../docs/road-hazards/collection-protocol.md) and [iPhone 14 Collection Guide](../../docs/road-hazards/iphone-collection-guide.md)).
4. For hard-negative background scenes (shadows, flat puddles, intact manhole covers, normal paver tiles), place under `raw/<dataset_id>/<session_or_scene>/hard_negatives/<category>/`.
5. Run the Python pipeline (`ai-engine/road_hazard_dataset/`) to ingest, strip EXIF/GPS metadata, check SHA-256 & perceptual duplicates, run local privacy review ([Privacy Checklist](../../docs/road-hazards/privacy-review-checklist.md)), validate annotations ([Annotation Checklist](../../docs/road-hazards/annotation-quality-checklist.md)), split by scene, report, and export for YOLOX.
