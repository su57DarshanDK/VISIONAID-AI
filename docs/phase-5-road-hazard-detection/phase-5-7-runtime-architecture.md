# Phase 5.7 — Road Hazard Detection Runtime Architecture & Integration Preparation

## 1. Objective

Phase 5.7 prepares the modular TypeScript runtime architecture in `apps/web/src/services/hazards/` to host a future trained **YOLOX-Tiny** six-class Indian road-hazard model alongside the existing **YOLOX-Nano** general object detector, **Depth Anything V2 Small Q8** relative-depth estimator, spatial association, metric calibration, and Phase 3 multilingual voice system.

**No six-class hazard model is trained or deployed in this phase.** All runtime paths default conservatively to `MODEL_NOT_TRAINED` (`NOT_TRAINED_TEMPLATE`) and never emit fabricated detections or unvalidated metric distance claims.

## 2. Runtime Architecture

```mermaid
flowchart LR
  Cam["Shared Camera Frame (RGBA)"] --> Nano["YOLOX-Nano (Existing COCO-80)"]
  Cam --> Orch["HazardOrchestrator (Async, Non-blocking)"]
  Cam --> Depth["Depth Anything V2 Small Q8"]
  Orch --> Pre["hazardPreprocess (416x416 BGR, pad 114)"]
  Pre --> Svc["HazardModelService (ORT WASM + SHA-256)"]
  Svc --> Post["hazardPostprocess ([1,3549,11] + Class NMS)"]
  Post --> Assoc["hazardDepthAssociation"]
  Depth --> Assoc
  Cal["Metric Calibration (Optional, Validated Only)"] -.-> Assoc
  Assoc --> Risk["hazardRiskAssessment (UNKNOWN..CRITICAL)"]
  Risk --> Voice["hazardWarningAdapter (en-IN/kn-IN/hi-IN)"]
  Orch --> UI["HazardDebugPanel (Expandable Dev View)"]
```

## 3. Module Responsibilities (`apps/web/src/services/hazards/`)

| Module                      | Responsibility                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hazardTypes.ts`            | Locked 6-class taxonomy (`0: POTHOLE` .. `5: CONSTRUCTION_OBSTACLE`), availability states, risk levels, and detection contracts.                                                                    |
| `hazardManifest.ts`         | Validates `HazardModelManifest` schema and computes/verifies `SHA-256` digests via `crypto.subtle`.                                                                                                 |
| `hazardPreprocess.ts`       | Independent `416x416` BGR `[0, 255]` letterbox (`114`) preprocessor with reusable buffer support and `HazardLetterboxMetadata`.                                                                     |
| `hazardPostprocess.ts`      | Decodes `[1, 3549, 11]` tensors (`strides [8, 16, 32]`), applies class-aware NMS, clips boxes, and maps back to normalized `[0, 1]` frame coordinates.                                              |
| `hazardModelService.ts`     | Optional ONNX Runtime Web loader (`/ort/`, `numThreads=1`, Safari-safe `window.fetch`), manifest + checksum + tensor validation, and session/tensor disposal.                                       |
| `hazardOrchestrator.ts`     | Consumes shared camera frames asynchronously without opening a second stream; enforces `minIntervalMs` and `maxFrameAgeMs` staleness rejection.                                                     |
| `hazardDepthAssociation.ts` | Reuses `mapNormalizedBoxToDepthRoi`, `sampleDepthRegion`, `evaluateSpatialConfidence`, and `estimateMetricDistance` (only when a validated calibration profile exists).                             |
| `hazardRiskAssessment.ts`   | Deterministic risk scoring (`UNKNOWN`, `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`); returns `UNKNOWN` whenever detection or depth evidence is stale or insufficient.                                       |
| `hazardWarningAdapter.ts`   | Gated voice warning adapter (`validationStatus === 'VALIDATED'` required), per-class cooldowns, priority mapping, and `en-IN` / `kn-IN` / `hi-IN` templates marked `PENDING_NATIVE_SPEAKER_REVIEW`. |

## 4. Tensor, Coordinate & Manifest Contracts

- **Template Manifest:** `models/manifests/yolox_tiny_road_hazard_template.json` (`validationStatus: "NOT_TRAINED_TEMPLATE"`, `sha256: null`).
- **Input Tensor:** `[1, 3, 416, 416]`, `float32`, `BGR`, `[0, 255]`, letterbox padding `114`.
- **Output Tensor:** `[1, 3549, 11]` (`4` box + `1` objectness + `6` class scores) across strides `[8, 16, 32]` (`52x52 + 26x26 + 13x13 = 3549`).
- **Coordinate Restoration:** Predictions are decoded in `416x416` input space, shifted by `(-padLeft, -padTop)`, divided by `scale`, normalized by `(originalWidth, originalHeight)`, and clipped to `[0, 1]`.

## 5. Risk Scoring & Safety Limitations

When `validity === 'VALID'` and depth quality is `'GOOD'` or `'LOW_CONFIDENCE'`:

$$\text{score} = 0.40 \cdot w_{\text{class}} + 0.25 \cdot c_{\text{det}} + 0.20 \cdot c_{\text{depth}} + 0.15 \cdot \min\left(1, \frac{\text{hits}}{3}\right) + b_{\text{prox}}$$

where $b_{\text{prox}} = 0.10$ **only** when `isMetricCalibrated === true` and `calibratedDistanceMeters <= 2.5`. Otherwise $b_{\text{prox}} = 0$.

- Any `STALE`, `LOW_CONFIDENCE_CANDIDATE`, `UNAVAILABLE`, or `INSUFFICIENT_SAMPLES` state yields `UNKNOWN` with `isActionableForVoice = false`.
- The engine does **not** predict collision probability or walking-path safety.

## 6. iPhone 14 Safari Considerations

- Shares the single active camera stream; never requests a second `getUserMedia` stream.
- Uses single-threaded WASM (`numThreads = 1`, `proxy = false`) and Safari-bound `window.fetch`.
- Reuses input `Float32Array` buffers and disposes ORT input/output tensors in `finally`.
- Bounded by `minIntervalMs` and `maxFrameAgeMs` so slow devices drop excess frames gracefully.
- **Physical iPhone 14 hazard-model inference has not been tested** because no trained 6-class model exists yet.

## 7. Remaining Dependencies Before Deployment

1. Complete human review of the `39` footpath images and acquire/verify multi-class Indian hazard data for the remaining `5` classes (`POTHOLE`, `OPEN_DRAIN`, `UNCOVERED_MANHOLE`, `ROAD_DEBRIS`, `CONSTRUCTION_OBSTACLE`).
2. Train and validate a 6-class YOLOX-Tiny ONNX model and publish a checksummed manifest with `validationStatus: "VALIDATED"`.
3. Physically benchmark and validate on iPhone 14 Safari.
