# Dataset Quality Control & Leakage Prevention — VISIONAID AI (Phase 5.2)

> **Purpose:** Prevent corrupt images, near-duplicate video frames, unverified licenses, and train/test leakage from silently inflating evaluation metrics.

---

## 1. Ingestion Quality Gates (`ingestion.py`)

Every file placed under `data/road-hazards/raw/<dataset_id>/<scene_group_id>/` is audited and recorded in `manifests/ingestion_manifest.json` as either `accepted` or `rejected` (nothing is silently dropped):

1. **License Gate:** Rejects any `dataset_id` not marked `approvedForTraining: true` and `licenseVerificationStatus: "verified"` in `source_registry.json`.
2. **Scene Grouping Gate:** Requires a `<scene_group_id>` folder (`missing_scene_group_folder` otherwise).
3. **Format & Integrity Gate:** Validates `.jpg/.jpeg/.png/.webp/.bmp`, runs `Image.verify()` + full decode (`corrupt_or_unreadable_image`), and applies EXIF orientation (`ImageOps.exif_transpose`) while stripping EXIF metadata from processed copies.
4. **Resolution Gate:** Rejects images below `320×240` (`below_min_resolution`).
5. **Exact Duplicate Gate:** Computes `SHA-256`; rejects exact duplicates (`exact_duplicate_of:<id>`).
6. **Near-Duplicate Gate:** Computes 64-bit `dHash`; rejects frames within Hamming distance `<= 5` (`near_duplicate_of:<id>`).

---

## 2. Scene-Level Splitting & Leakage Checks (`splitting.py`)

- **70% train / 15% val / 15% test** using deterministic `random.Random(seed)` (`DEFAULT_RANDOM_SEED = 42`).
- Groups strictly by `(source_dataset, scene_group_id)` so frames from the same video clip, burst, or walking route never cross splits.
- **Ungrouped Flagging:** Images without a valid `scene_group_id` are withheld and flagged in `split_leakage_report.json` rather than silently randomly split.
- **Pedestrian Subset:** Tracks `pedestrian_test_manifest.json` separately for real-world iPhone viewpoint evaluation.
- **Leakage Verification:** Confirms `0` overlapping `scene_group_id`s and `0` overlapping `SHA-256` hashes across splits.

---

## 3. Quality & Balance Report (`reporting.py`)

Generates `reports/dataset_quality_report.json` and `.md` covering all counts, per-class object/image totals, bounding-box size buckets (`small`/`medium`/`large`), resolution/source/scene distributions, hard-negative breakdown, missing classes, and license status.

### Data-Hygiene Readiness Score (`0–100`)

```text
score = 100 * (
  0.40 * (present_classes / 6)
  + 0.25 * min(1.0, hard_negative_ratio / 0.20)
  + 0.20 * (1.0 if leakage_passed else 0.0)
  + 0.15 * (1.0 if pedestrian_viewpoint_present else 0.0)
)
```

> **Disclaimer:** This score measures **dataset pipeline completeness and balance only**. It does **NOT** predict or represent model accuracy or real-world safety.
