# Road Hazard Detection Architecture — VISIONAID AI (Phase 5.1)

> **Status:** Research & Architecture Specification Only (Phase 5.1).
>
> **Code Boundary:** **No files in `apps/web/src/services/hazards/` have been created yet.** Every TypeScript interface below is a **proposed Phase 5.2+ contract**, strictly separated from implemented Phase 2–4.4 runtime code.

---

## 1. Phase 1 — Existing Codebase Audit (Verified Against Current `main`)

Baseline commit inspected: `d226b501243a99df977970e880117df4e7ee1243`.

### 1.1 Existing Modules & Verified Contracts

| Subsystem                           | Implemented Location                                                                                                                                                                             | Verified Model / Runtime Contract                                                                                                                                                                                                                                                                   | Constraints Relevant to Phase 5                                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Object Detection (Phase 2)**      | `apps/web/src/services/detection/` (`detectionTypes.ts`, `cocoLabels.ts`, `preprocess.ts`, `postprocess.ts`, `objectDetectionService.ts`, `overlayMapping.ts`)                                   | **YOLOX-Nano** (`models/manifests/yolox_nano.json`, Apache-2.0, `3,659,407` B). Input `'images'` `[1,3,416,416]` `float32` `BGR` `[0,255]` pad `114`; output `'output'` `[1,3549,85]` strides `[8,16,32]`, already-activated scores. Single-threaded WASM (`numThreads=1`, `proxy=false`, `/ort/`). | Detects **COCO-80 only** (`0–79`). Zero hazard classes (`pothole`, `open drain`, `manhole`, `broken footpath`, `road debris`, `construction obstacle`, or `door`). `defaultFetch` fix preserves iOS Safari `window.fetch` receiver. |
| **Depth Estimation (Phase 4.2)**    | `apps/web/src/services/depth/` (`depthTypes.ts`, `depthPreprocessor.ts`, `depthPostprocessor.ts`, `depthMapUtils.ts`, `depthConfidenceEstimator.ts`, `depthModelService.ts`)                     | **Depth Anything V2 Small Q8** (`models/manifests/depth_anything_v2_small_q8.json`, Apache-2.0, `27,258,801` B). Input `'pixel_values'` `[1,3,252,252]` RGB ImageNet normalized; output `'predicted_depth'` `[1,252,252]` tagged `kind: 'relative-inverse'` (higher = closer, **NOT meters**).      | `DEPTH_INTERVAL_MS = 1000` in `App.tsx`. Non-finite pixels masked via `validMask`.                                                                                                                                                  |
| **Spatial Association (Phase 4.3)** | `apps/web/src/services/spatial/` (`spatialTypes.ts`, `objectDepthAssociation.ts`, `spatialConfidenceEstimator.ts`, `spatialResultProcessor.ts`)                                                  | Consumes `BoundingBox` (`[0,1]` unmirrored) + `DepthMap`. Maps into unpadded depth ROI, central `60%` crop (`innerCropFraction: 0.6`), robust median/`p25`/`p75`/`iqr`, max `1024` samples/object.                                                                                                  | Separates `detectionConfidence` from `depthConfidence`. Rejects stale (`>2500 ms`) or timestamp-mismatched (`>1500 ms`) pairs. Directly reusable for hazard bounding boxes!                                                         |
| **Metric Calibration (Phase 4.4)**  | `apps/web/src/services/calibration/` (8 modules including `calibrationTypes.ts`, `metricDistanceEstimator.ts`, `calibrationStorage.ts`)                                                          | `CalibrationProfile` with `CameraConfiguration` (`deviceLabel`, `facingMode`, `videoWidth`, `videoHeight`, `zoomLevel`, `depthModelId`, `preprocessingVersion`). Rejects `UNVALIDATED`, `CAMERA_MISMATCH`, `MODEL_MISMATCH`, `OUT_OF_RANGE_EXTRAPOLATION`.                                          | **Currently `UNVALIDATED` (0 physical samples collected).** Not wired to speech. Metric distance claims remain strictly blocked until validated.                                                                                    |
| **Speech & Voice (Phase 3)**        | `apps/web/src/services/speech/` (`speechTypes.ts`, `announcementScheduler.ts`, `detectionEventAdapter.ts`, `speechService.ts`, `commandParser.ts`, `commandExecutor.ts`, `voiceInputService.ts`) | `SpeechPriority = 'low' \| 'normal' \| 'high'`, `PRIORITY_RANK = { low: 1, normal: 2, high: 3 }`. `SpeechLocale = 'en-IN' \| 'kn-IN' \| 'hi-IN'`. Queue, cooldown, duplicate suppression, non-overlapping playback.                                                                                 | Physical iPhone audio playback & native-speaker review of draft `kn`/`hi` phrases still pending.                                                                                                                                    |
| **Camera & App Lifecycle**          | `apps/web/src/App.tsx`, `apps/web/src/services/camera/`                                                                                                                                          | **Single shared `<video>` element** (`videoElRef`). `INFERENCE_INTERVAL_MS = 120`, `DEPTH_INTERVAL_MS = 1000`. Pauses loops and cancels speech/voice on stop, interruption, or `visibilitychange === 'hidden'`. Disposes on unmount.                                                                | Hazard service **must** reuse `videoElRef` — never open a second `getUserMedia()` stream.                                                                                                                                           |

### 1.2 Verified Key Reuse Opportunity

Because `ObjectSpatialEstimate` and `SpatialAssociationConfig` in `apps/web/src/services/spatial/spatialTypes.ts` operate solely on normalized `BoundingBox` (`[0, 1]`) and `DepthMap`, **hazard detections can reuse the existing spatial association engine directly** without duplicating coordinate-mapping math.

---

## 2. Proposed Runtime Architecture (`apps/web/src/services/hazards/`)

```mermaid
flowchart LR
  Video["Shared Camera Stream (videoElRef)"]
  COCO["YOLOX-Nano COCO (Phase 2)"]
  Depth["Depth Anything V2 Q8 (Phase 4.2)"]
  Hazard["HazardDetector (Proposed Phase 5.5)"]
  Spatial["SpatialResultProcessor (Phase 4.3, Reused)"]
  Calib["MetricDistanceEstimator (Phase 4.4, Gated)"]
  Adapter["HazardEventAdapter (Proposed, Disabled by default)"]
  Speech["SpeechService + Priority Scheduler (Phase 3)"]

  Video -->|"Throttled frame (e.g. 120ms)"| COCO
  Video -->|"Throttled frame (e.g. 1000ms)"| Depth
  Video -->|"Throttled frame (e.g. 300-600ms, serialized)"| Hazard
  COCO --> Spatial
  Hazard -->|"Normalized BoundingBox + hazard label"| Spatial
  Depth -->|"DepthMap (relative-inverse)"| Spatial
  Spatial --> Calib
  Hazard --> Adapter
  Spatial -->|"Quality + relative depth only"| Adapter
  Adapter -->|"Designed only — NOT active"| Speech
```

### Proposed Module Decomposition (5 Files)

1. **`hazardTypes.ts`** — Immutable TypeScript contracts (proposed below), 6-class taxonomy IDs (`0–5`), lifecycle states, per-class threshold tables, and schema version tags.
2. **`hazardDetectionService.ts`** — On-device ONNX Runtime Web session wrapper mirroring `objectDetectionService.ts`:
   - Loads local manifest-verified `.onnx` model from `/models/` (never cloud downloads, never committed to Git).
   - Uses local `/ort/` assets, `numThreads = 1`, `proxy = false`.
   - **MUST call `window.fetch` directly** (preserving the Phase 2 iOS Safari WebIDL receiver fix — never store a detached `this.fetchImpl`).
   - Supports `initialize()`, `detectFrame()`, `pause()`, `resume()`, `dispose()`.
   - Strictly rejects overlapping inference calls and stale async results after pause/stop/dispose.
3. **`hazardPostprocessor.ts`** — Reuses YOLOX decoding conventions (configurable strides, anchor-free grid decode, probability clamping, class-aware NMS) **plus** per-class confidence thresholds (`thresholdsByClass`) and optional minimum box area / edge-crop sanity filters.
4. **`hazardConfidence.ts`** — Multi-frame temporal consistency stabilizer (distinct from single-frame model confidence!). Tracks consecutive hits/misses across recent frames (`temporalPersistence`) so single-frame shadow flickers do not instantly trigger announcements.
5. **`hazardEventAdapter.ts`** — Converts stabilized `HazardDetectionResult` (and optional `SpatialResult`) into `AnnouncementRequest` items for the existing Phase 3 `speechService`. Respects language settings, cooldowns, pause/stop, and camera interruption.

---

## 3. Proposed TypeScript Contracts (Specification Only)

```ts
// Proposed contract — apps/web/src/services/hazards/hazardTypes.ts (NOT YET CREATED)
import type { BoundingBox, DetectionEngineState } from '../detection/detectionTypes';
import type { DepthQualityStatus } from '../spatial/spatialTypes';

export type HazardClassId = 0 | 1 | 2 | 3 | 4 | 5;

export type HazardLabel =
  | 'POTHOLE'
  | 'OPEN_DRAIN'
  | 'UNCOVERED_MANHOLE'
  | 'BROKEN_FOOTPATH'
  | 'ROAD_DEBRIS'
  | 'CONSTRUCTION_OBSTACLE';

export interface HazardThresholdConfig {
  /** Per-class confidence threshold tuned on held-out validation split. */
  readonly confidenceThreshold: number;
  /** Minimum consecutive frame hits before marking hazard temporally confirmed. */
  readonly minConsecutiveFrames: number;
  /** Minimum normalized box area (width * height) to suppress speck noise. */
  readonly minNormalizedArea: number;
}

export interface HazardDetection {
  readonly id: string;
  readonly classId: HazardClassId;
  readonly label: HazardLabel;
  /** Raw single-frame detector score in [0, 1]. NOT physical danger probability. */
  readonly confidence: number;
  /** Temporally smoothed/persisted status across recent frames. */
  readonly consecutiveHits: number;
  readonly isTemporallyConfirmed: boolean;
  /** Normalized [0, 1] box in raw unmirrored camera frame coordinates. */
  readonly box: BoundingBox;
  /** Optional relative-depth association (Phase 4.3). Never assumed metric. */
  readonly relativeDepthMedian: number | null;
  readonly depthQualityStatus: DepthQualityStatus;
  /** Populated ONLY if a VALIDATED CalibrationProfile matches camera & model. */
  readonly calibratedDistanceMeters: number | null;
}

export interface HazardDetectionResult {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly hazards: readonly HazardDetection[];
  readonly inferenceTimeMs: number;
  readonly totalTimeMs: number;
  readonly modelId: string;
  readonly modelVersion: string;
}

export interface HazardEngineStatus {
  readonly state: DetectionEngineState;
  readonly lastError: string | null;
  readonly framesProcessed: number;
  readonly framesDropped: number;
  readonly staleResultsDropped: number;
  readonly lastInferenceMs: number;
  readonly fps: number;
}
```

> **Note:** Initial numeric defaults for `HazardThresholdConfig` (e.g., stricter confidence on `POTHOLE` to fight shadow FPs vs. carefully tuned recall on `OPEN_DRAIN` / `UNCOVERED_MANHOLE`) **must be determined empirically** from held-out validation PR curves in Phase 5.4 — do not hardcode guessed thresholds as "optimal".

---

## 4. Coexistence, Concurrency & Resource Strategy

Running three neural networks in one iPhone 14 Safari tab requires strict orchestration:

1. **Single shared `<video>` element:** Reuse `videoElRef` from `App.tsx`; capture into a dedicated lightweight offscreen `<canvas>` per engine without duplicating camera permissions.
2. **Non-overlapping inference guard:** Each model keeps its own `isInferring` guard, **plus** a proposed lightweight **inference turn coordinator** in `App.tsx` so WASM execution on the single main-thread/worker heap does not stack three heavy synchronous `session.run()` calls back-to-back and freeze UI touch handling.
3. **Independent throttling rates (to be tuned on iPhone 14):**
   - `YOLOX-COCO`: baseline `120 ms` post-completion delay (existing).
   - `HazardDetector`: proposed initial `300–600 ms` post-completion delay (tune via physical thermal/latency profiling).
   - `DepthAnything`: baseline `1000 ms` post-completion delay (existing).
4. **Timestamping & stale-result rejection:**
   - Capture `frameTimestampMs = performance.now()` (matching existing Phase 2/4.2/4.3 convention) **before** preprocessing.
   - Maintain a monotonic `generation` counter incremented on `pause()`, `stop()`, camera interruption, and `visibilitychange === 'hidden'`. Drop any in-flight promise result whose `generation` no longer matches.
   - Reuse Phase 4.3's `maxDepthStalenessMs` (`2500 ms`) and `maxTimestampDeltaMs` (`1500 ms`) checks before attaching relative depth to a hazard box.
5. **Graceful degradation:** If hazard model load fails or browser memory pressure interrupts the session, keep Phase 1 camera, Phase 2 COCO detection, and Phase 3 speech working normally — report hazard engine state honestly as `ERROR` or `UNAVAILABLE`.
6. **Cleanup & disposal:** Release ONNX sessions, clear scheduled timers, zero reusable `Float32Array` references, and unsubscribe listeners on unmount.

---

## 5. Spatial, Calibration & Voice Integration Design (NOT ACTIVATED)

### 5.1 Spatial Association (Reusing Phase 4.3)

- Pass hazard `BoundingBox` entries into `SpatialResultProcessor` alongside the latest `DepthMap`.
- **Important caveat for ground-plane hazards (`POTHOLE`, `OPEN_DRAIN`, `UNCOVERED_MANHOLE`):** Inner `60%` crop (`innerCropFraction: 0.6`) works well on upright solid objects (chairs, people), **but** may sample a dark recessed hole interior where monocular depth noise is higher or background texture varies sharply. Evaluate inner crop ratio vs. **lower-rim/adjacent-ground comparison** experimentally in Phase 5.4/5.5.

### 5.2 Metric Calibration Gate (Reusing Phase 4.4)

- Hazard detections **never** convert `relativeDepthMedian` into meters directly.
- Only when `CalibrationProfile.status === 'VALIDATED'` **and** `cameraConfig` matches (`facingMode`, resolution, zoom, depth model, preprocessing version) **and** no extrapolation occurs may `calibratedDistanceMeters` be non-null.
- While calibration remains `UNVALIDATED`, UI and speech stay strictly qualitative (e.g., naming the visually detected hazard type only, never inventing distance).

### 5.3 Proposed Speech Priority Tiering (DESIGNED ONLY — DO NOT ENABLE YET)

Mapped cleanly onto the existing Phase 3 `SpeechPriority` (`'low' | 'normal' | 'high'`) without modifying `speechTypes.ts`:

| Hazard Category                    | Proposed Future Priority                                                                | Rationale (Qualitative)                                                       |
| ---------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `OPEN_DRAIN`, `UNCOVERED_MANHOLE`  | `'high'` (designed only)                                                                | Severe vertical drop-off / entrapment risk if confirmed                       |
| `POTHOLE`, `CONSTRUCTION_OBSTACLE` | `'normal'` (or `'high'` only if future calibrated ground-path check confirms proximity) | Common trip/obstruction cues; overly aggressive `'high'` causes alert fatigue |
| `BROKEN_FOOTPATH`, `ROAD_DEBRIS`   | `'low'` / `'normal'` (designed only)                                                    | Context-dependent uneven surface cues                                         |

### 5.4 Multilingual Announcement Principles (Pending Native-Speaker Review)

- Keep utterances **short, neutral, and honest about uncertainty** (e.g., `"Possible pothole ahead"` — never `"Pothole 2 meters away, step left"` until distance, ground-path position, and validation exist).
- Prepare English (`en-IN`), Kannada (`kn-IN`), and Hindi (`hi-IN`) phrase templates only in Phase 5.5, marked `DRAFT — PENDING NATIVE-SPEAKER REVIEW`, matching Phase 3 governance.

---

## 6. Model Asset & Security Compliance

- **Never commit `.onnx` binaries or dataset files to Git.**
- Maintain a dedicated manifest `models/manifests/road_hazard_<variant>.json` matching Phase 2/4.2 schema (`schemaVersion`, `id`, `name`, `version`, `license`, `sourceUrl`, `sha256`, `sizeBytes`, `runtime`, `input`, `output`).
- Verify `sha256` locally before loading; ignore weights under `apps/web/public/models/` via existing `.gitignore`.
- Run `scripts/secret-scan.ps1` and `git diff --check` on every milestone.
