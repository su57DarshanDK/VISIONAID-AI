# Annotation Quality Checklist — VISIONAID AI (Phase 5.2.1)

> **Ground-Truth Policy:** Only human-authored or human-verified labels count as ground truth. Never export unreviewed auto-labels as verified annotations.

---

## 1. Six-Class Order (Locked to Phase 5.1 / YOLOX Export)

`0 pothole` · `1 open_drain` · `2 uncovered_manhole` · `3 broken_footpath` · `4 road_debris` · `5 construction_obstacle`

---

## 2. Per-Batch Quality Checklist

- [ ] **Tight visible boxes:** Every box hugs the visible hazard rim (`<= 2–5 px` margin) without guessing hidden occluded regions.
- [ ] **No shadow/puddle false labels:** Cast shadows, flat puddles, bitumen patches, intact manhole lids, and intact drain grates have **zero** hazard boxes (paired with empty `.txt` files).
- [ ] **Empty-label negatives verified:** Every hard-negative image has an existing, **0-byte empty `.txt`** file in `data/road-hazards/annotations/` so `validate-annotations` does not flag missing labels.
- [ ] **Ambiguous frames tracked:** Unreadable flooded depressions are tagged `ambiguous_ignore` and excluded from training loss rather than guessed.
- [ ] **Automated validation passes:** Run `validate-annotations` and confirm:
  - `invalid: 0` (all class IDs in `0..5`, finite `[0,1]` coordinates, positive width/height, within bounds)
  - `orphans: []` (every `.txt` matches an accepted image ID)
- [ ] **Scene-level split & quality report reviewed:** Run `split --seed 42` and `report`; confirm `leakagePassed: true`, `flaggedUngroupedCount: 0`, and check `missingClasses` + `datasetHygieneReadinessScore` _(pipeline readiness only, NOT model accuracy)_.
