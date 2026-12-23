# Annotation & Hard-Negative Workflow — VISIONAID AI (Phase 5.2)

> **Status:** Annotation tooling, validation rules, and hard-negative workflow ready (Phase 5.2).
>
> **Ground-Truth Policy:** Labels must be human-authored or human-verified. Never auto-generate synthetic/model labels and label them as verified ground truth.

---

## 1. Exact 6-Class YOLO Format

Every accepted image `<image_id>.jpg` in `data/road-hazards/processed/` maps to `<image_id>.txt` in `data/road-hazards/annotations/`:

```text
<class_id> <cx> <cy> <width> <height>
```

| Class ID | YOLO Name               | Phase 5.1 Taxonomy      |
| -------- | ----------------------- | ----------------------- |
| `0`      | `pothole`               | `POTHOLE`               |
| `1`      | `open_drain`            | `OPEN_DRAIN`            |
| `2`      | `uncovered_manhole`     | `UNCOVERED_MANHOLE`     |
| `3`      | `broken_footpath`       | `BROKEN_FOOTPATH`       |
| `4`      | `road_debris`           | `ROAD_DEBRIS`           |
| `5`      | `construction_obstacle` | `CONSTRUCTION_OBSTACLE` |

- Coordinates are normalized to `[0, 1]` relative to the EXIF-oriented image dimensions.
- **Empty `.txt` files (0 lines)** represent valid **hard-negative / background** images.

---

## 2. Recommended Local Annotation Tooling (No Subscription / Offline)

1. **Primary Offline Desktop Tool — X-AnyLabeling or LabelImg (Local YOLO Export):**
   - Runs **100% locally on Windows 11** without cloud uploads, accounts, or paid subscriptions.
   - Load `data/road-hazards/exports/classes.txt` (or a local `classes.txt` with the 6 classes in exact order `0..5`) and point the output directory directly to `data/road-hazards/annotations/`.
   - **Important:** Do **not** use auto-labeling plugins to save unreviewed predictions as ground truth.
2. **Alternative Self-Hosted Option — CVAT (Local Docker):**
   - Suitable for multi-reviewer team QC in Phase 5.3; export in **YOLO 1.1** format and verify class IDs match `0..5`.

---

## 3. Manual Annotation & Hard-Negative Procedures

Follow [annotation-guidelines.md](./annotation-guidelines.md):

- Draw tight visible-extent boxes (`<= 2–5 px` margin); never guess occluded hidden extents.
- Track ambiguous flooded depressions separately rather than forcing noisy boxes.
- **Hard Negatives (`hard_negatives/<scene_id>/`):** Place verified hazard-free scenes containing road shadows, flat puddles, wet asphalt, oil stains, road markings, intact manhole covers, intact drain slabs/grates, normal paving blocks, tactile paving, repair patches, and ordinary street furniture, paired with **empty `.txt` label files**.

---

## 4. Automated Validation Gate

Run `validate-annotations` to verify:

- Every class ID is an integer in `0..5`.
- All coordinates are finite, within `[0, 1]`, positive width/height, and bounded inside the image.
- No orphaned `.txt` label files exist without a matching accepted image.
