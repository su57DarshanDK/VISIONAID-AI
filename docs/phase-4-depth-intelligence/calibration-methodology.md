# Metric Distance Calibration Methodology — VISIONAID AI (Phase 4.4)

**Status:** Software Framework Implemented — **NO Physical iPhone 14 Calibration Data Collected Yet**

**Baseline Commit:** `0f4be691e124f3cc06073dd5d0eafa38d4230b57`

---

## 1. Audited Depth Output Semantics

Inspection of the Phase 4.2/4.3 source code confirmed:

- `DepthMap` (`apps/web/src/services/depth/depthTypes.ts`) stores raw `Float32Array` values from `Depth Anything V2 Small Q8` (`predicted_depth`, `[1, 252, 252]`), tagged strictly as `kind: 'relative-inverse'`.
- `depthPostprocessor.ts` preserves raw finite outputs verbatim without min/max normalization; non-finite values (`NaN`, `Infinity`, `-Infinity`) are masked (`validMask[i] = 0`).
- Min/max `[0, 1]` normalization exists **only** inside `depthMapUtils.ts` for developer heatmap visualization.
- `objectDepthAssociation.ts` maps normalized raw-frame bounding boxes back into the unpadded depth-map region, crops to the central 60% ROI, excludes invalid pixels, and computes `median` (`p50`), `p25`, `p75`, and `iqr`.
- **Consequence:** Larger raw `relativeDepthMedian` values correspond to relatively closer surfaces within a frame (affine-invariant inverse depth). Raw values are **not** proportional to metric distance `d` in meters.

---

## 2. Candidate Calibration Equations

### 2.1 Inverse-Linear Model (`dav2-inv-linear-v1`) — Primary Candidate

Because Depth Anything V2 outputs affine-invariant inverse depth `r ≈ a' * (1 / d) + b'`, inverting yields:

```text
1 / d = slope * r + intercept
d     = 1 / (slope * r + intercept)
```

Fitted via closed-form Ordinary Least Squares (OLS) over `(r_i, 1 / d_i)` from the `'calibration'` split only.

**Safety Constraints:**

- `slope > 0` required (monotonic inverse-depth consistency: larger `r` implies smaller `d`).
- `slope * r + intercept > 1e-4` across the entire fitted domain `[minRelativeDepth, maxRelativeDepth]`.
- Strictly finite predictions within `[0.05 m, 50 m]`.

### 2.2 Monotonic Piecewise-Linear Model (`dav2-monotonic-pwl-v1`) — Nonparametric Alternative

Groups calibration samples by rounded ground-truth distance, averages relative depth per bin, applies Pool Adjacent Violators (PAV) isotonic regression so distances are strictly non-increasing with increasing `r`, and interpolates linearly between adjacent anchor points. Useful if real-world camera lens/exposure effects introduce non-affine curvature.

---

## 3. Rejection & Extrapolation Policy

`metricDistanceEstimator.ts` refuses to emit a numeric distance (`estimatedDistanceMeters: null`) whenever **any** of the following hold:

- Missing, invalid, or unvalidated calibration profile.
- Camera/model mismatch (`facingMode`, `videoWidth×videoHeight`, `zoomLevel` delta > `0.05`, `depthModelId`, or `preprocessingVersion`) → marks profile `RECALIBRATION_REQUIRED`.
- Stale depth map (`freshnessMs > 2500 ms`) or timestamp mismatch (`|t_det - t_depth| > 1500 ms`).
- Low spatial quality (`LOW_CONFIDENCE`, `INSUFFICIENT_SAMPLES`, `UNAVAILABLE`, or non-finite median).
- Out-of-range relative depth outside `[minRelativeDepth, maxRelativeDepth]` (no extrapolation).
- Non-finite or implausible predicted distance.

Uncertainty intervals `[max(0, d - margin), d + margin]` use the held-out validation `RMSE` (falling back to `MAE`) when present.

---

## 4. Train / Validation Separation & Leakage Control

- Samples are explicitly tagged `split: 'calibration'` or `split: 'validation'`.
- `fitCalibrationModel()` reads **only** `split === 'calibration' && accepted`.
- `validateCalibrationModel()` evaluates **only** `split === 'validation' && accepted` and flags data leakage if any `sampleId` or `(depthTimestampMs, classId)` overlaps with the calibration set.
- Validation results with `< 10` accepted held-out samples or failed leakage checks are automatically marked `isPreliminary: true` (`PRELIMINARY` profile status).
- No raw camera images are stored in calibration samples or `localStorage`.

---

## 5. Limitations & Safety Boundaries

- **No physical iPhone 14 calibration has been executed yet.** Synthetic unit tests validate software logic only, **not** real-world distance accuracy.
- Metric distances are **not** connected to spoken warnings in Phase 4.4.
- Glass, mirrors, shiny floors, darkness, motion blur, digital zoom, and camera movement can invalidate relative depth.
- User-agent strings are never trusted as proof of a specific physical camera.
