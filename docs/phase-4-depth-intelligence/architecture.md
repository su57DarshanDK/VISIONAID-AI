# Depth Intelligence Architecture — VISIONAID AI (Phase 4.1)

**Status:** Phase 4.4 Metric Distance Calibration Framework Implemented (`apps/web/src/services/calibration/` + `CalibrationDebugPanel` — **UNVALIDATED**, No Spoken Distance Warnings)

**Selected Model:** `Depth Anything V2 Small (Q8 Quantized)` (`Apache-2.0`), manifest at [depth_anything_v2_small_q8.json](../../models/manifests/depth_anything_v2_small_q8.json)

**Design Goal:** Add monocular depth estimation alongside the existing Phase 2 YOLOX-Nano object detector and Phase 3 speech pipeline **without** blocking frame detection, camera preview, or voice commands.

---

## 1. Asynchronous Decoupled Pipeline

```text
Existing Camera <video> (single stream, unchanged)
   │
   ├──> [Phase 2 Loop] YOLOX-Nano Detection (high priority, independent cadence)
   │         └─> DetectionResult (bounding boxes, labels, confidence)
   │
   └──> [Phase 4 Async Loop] DepthModelService (throttled, e.g., 1–3 Hz target in web prototype)
             ├─> DepthPreprocessor (letterbox/resize, RGB normalization, tensor reuse)
             ├─> Local ONNX Runtime Web WASM (or future Core ML / ORT Mobile)
             ├─> DepthPostprocessor (invalid-value guard, min/max normalization, DepthMap)
             └─> DepthMap (timestamped, discarded if stale vs. latest DetectionResult)
                         │
                         v
              ObjectDepthAssociation (robust region sampling inside YOLOX bboxes)
                         │
                         ├──> DepthConfidenceEstimator (variance, edge-cut, staleness score)
                         └──> DistanceCalibrationService (optional calibrated bands only)
                                     │
                                     v
                              SpatialResult ──> Future Phase 4+/5 Consumer (UI / Voice)
```

---

## 2. Core Modules (8 Components)

### 2.1 `DepthModelService`

- Manages lifecycle: `IDLE`, `LOADING_MODEL`, `READY`, `RUNNING`, `PAUSED`, `ERROR`, `UNSUPPORTED_DEVICE`.
- Loads local model bytes once (via `window.fetch` preserving WebIDL receiver on iOS Safari — learned from Phase 2!) and initializes single-threaded WASM (`numThreads = 1`, `proxy = false`, `/ort/`).
- Uses an `inFlight` lock and `lifecycleToken` to prevent overlapping inference and ensure clean disposal during active loading/inference.

### 2.2 `DepthPreprocessor`

- Resizes source frame into the model's exact input shape (`[1, 3, H, W]` `float32`, RGB `[0, 1]` with ImageNet mean/std normalization for Depth Anything V2 / MiDaS, or model-specific range declared in the manifest).
- Records `DepthTransformMetadata` (`sourceWidth`, `sourceHeight`, `inputWidth`, `inputHeight`, `resizeMode`, `padX`, `padY`, `scale`) so predicted depth pixels map accurately back to source frame coordinates.
- Reuses a single `Float32Array` input buffer and scratch canvas to minimize GC pressure on iPhone Safari.

### 2.3 `DepthPostprocessor`

- Validates output tensor type (`Float32Array`), expected shape, and rejects `NaN`/`Infinity` pixels.
- Preserves raw model units (`rawValues`) separately from normalized visualization values (`normalized01`).
- Explicitly tags `kind: 'relative-inverse' | 'relative-depth' | 'metric-meters'` so downstream code **cannot** confuse arbitrary inverse-depth values with meters!

### 2.4 `DepthMap` Representation

```ts
export type DepthValueKind = 'relative-inverse' | 'relative-depth' | 'metric-meters';

export interface DepthMap {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly width: number;
  readonly height: number;
  readonly kind: DepthValueKind;
  readonly values: Float32Array; // length = width * height
  readonly validMask: Uint8Array; // 1 = finite valid depth, 0 = invalid
  readonly minValue: number;
  readonly maxValue: number;
  readonly modelId: string;
  readonly inferenceTimeMs: number;
}
```

### 2.5 `ObjectDepthAssociation` (Robust Region Sampling)

Never rely on the single center pixel of a bounding box (prone to holes, background bleed on limbs/chairs, glass reflections, or box jitter).

Recommended sampling strategy for each YOLOX `Detection.box`:

1. **Inner ROI crop:** Shrink bounding box by a configurable margin (e.g., central `50%–60%` of width and height) to reduce background spillover near box edges.
2. **Valid-pixel filtering:** Exclude pixels where `validMask[idx] === 0` or values are non-finite.
3. **Robust estimator:** Compute **trimmed median / interquartile range (IQR)** (`p25`, `p50` median, `p75`) over the inner ROI. For tall/thin objects (e.g., `person`, `bottle`), report the median plus the `p25–p75` spread to surface occlusion/depth ambiguity.
4. **Timestamp check:** Reject association (mark stale) if `|detection.timestampMs - depthMap.timestampMs| > maxStalenessMs` (e.g., `1000 ms`).

### 2.6 `DistanceCalibrationService`

- Decouples relative depth outputs from approximate metric estimates.
- Stores an optional calibration profile (camera model, FOV/intrinsics if known, linear/affine scale+shift parameters fitted against measured ground-truth reference distances, valid distance range, and calibration date).
- Returns `calibratedDistanceMeters: null` and `distanceBand: 'unknown'` when no verified calibration profile exists.

### 2.7 `DepthConfidenceEstimator`

Produces a bounded `[0, 1]` reliability indicator combining:

- **Valid pixel ratio** inside the sampled ROI.
- **IQR dispersion** (high spread indicates mixed foreground/background or thin/occluded objects).
- **Temporal staleness** (`detection.timestampMs - depthMap.timestampMs`).
- **Model domain flag** (e.g., indoor-only checkpoint used in outdoor conditions).

### 2.8 `SpatialResult` Contract

```ts
export interface ObjectSpatialEstimate {
  readonly detectionId: string;
  readonly classId: number;
  readonly label: string;
  readonly detectionConfidence: number;
  readonly depthKind: DepthValueKind;
  readonly relativeDepthMedian: number | null;
  readonly relativeDepthIqr: readonly [number, number] | null;
  readonly calibratedDistanceMeters: number | null;
  readonly distanceConfidence: number; // [0, 1]
  readonly stale: boolean;
}

export interface SpatialResult {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly depthTimestampMs: number;
  readonly depthModelId: string;
  readonly calibrationProfileId: string | null;
  readonly estimates: readonly ObjectSpatialEstimate[];
}
```

---

## 3. Stale-Result, Throttling & Lifecycle Rules

- **Detection independence:** `YOLOX-Nano` continues running even if depth is paused, loading, slow, or in `ERROR`.
- **Throttling:** Schedule depth on a slower interval than detection; skip frames while `inFlight === true`.
- **Stale drop:** Discard any depth result whose `lifecycleToken` changed (stopped, paused, switched camera, or tab backgrounded).
- **Resource disposal:** Release ONNX session, zero references to `Float32Array` buffers and offscreen canvases on unmount or camera stop.
- **Offline readiness:** Serve model and WASM assets locally from `/models/` and `/ort/`; offline execution is claimed **only** after disconnected iPhone testing verifies it.
