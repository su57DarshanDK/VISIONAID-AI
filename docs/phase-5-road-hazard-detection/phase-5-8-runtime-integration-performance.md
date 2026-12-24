# Phase 5.8 — Road Hazard Runtime Integration Testing & Performance Optimization

## 1. Runtime Integration Audit Findings

Inspecting the Phase 5.7 execution path in `apps/web/src/App.tsx` identified four concrete runtime inefficiencies:

1. **Duplicate Full-Resolution Canvas & `drawImage`:** `captureCanvasRef` (YOLOX-Nano) and `depthCaptureCanvasRef` (Depth Anything V2) each allocated a full-resolution `HTMLCanvasElement` and called `ctx.drawImage(videoEl, ...)` independently.
2. **Unpaired Frame Identity:** Object detection and depth estimation generated independent timestamps without a shared monotonic `frameId`.
3. **No Unified Runtime Telemetry:** Latency, dropped frames, stale rejections, memory estimates, and speech queue state were scattered across separate services.
4. **Future Hazard Loop Readiness:** A centralized bounded scheduler was needed so future 6-class YOLOX-Tiny inference cannot starve YOLOX-Nano or overlap sessions.

## 2. Execution Graph & Shared Frame Management

```mermaid
flowchart TD
  Vid["Single Rear Camera HTMLVideoElement"] --> SFM["SharedFrameManager (1 Canvas, Monotonic frameId + videoTimeSec cache)"]
  SFM --> Nano["YOLOX-Nano Loop (Bounded)"]
  SFM --> Depth["Depth Anything V2 Loop (1000ms Bounded)"]
  SFM --> Haz["HazardOrchestrator (Optional, Gated until VALIDATED)"]
  Nano --> Spatial["SpatialResultProcessor"]
  Depth --> Spatial
  Haz --> HAssoc["associateHazardsWithDepth"]
  Depth --> HAssoc
  HAssoc --> Risk["assessHazardRisk"]
  Risk --> Warn["HazardWarningAdapter"]
  Nano --> Speech["Phase 3 SpeechService"]
  Warn --> Speech
  SFM --> Mon["RuntimePerformanceMonitor"]
  Mon --> UI["HazardDebugPanel (Collapsed Dev View)"]
```

- `SharedFrameManager` (`apps/web/src/services/runtime/sharedFrameManager.ts`) reuses a single `HTMLCanvasElement`, skips redundant `drawImage` when `video.currentTime` has not advanced within `maxFrameAgeMs`, and resets canvas dimensions to `0×0` on `dispose()`.
- `BoundedInferenceScheduler` (`apps/web/src/services/runtime/boundedScheduler.ts`) prevents overlapping runs per `taskId`, rejects stale frames, enforces `minIntervalMs`, and clears `inFlight` immediately on `stop()`.
- `RuntimePerformanceMonitor` (`apps/web/src/services/runtime/runtimePerformanceMonitor.ts`) records monotonic `performance.now()` latencies, frame arrival intervals, dropped/stale counts, overlap preventions, speech queue length, and `performance.memory.usedJSHeapSize` when exposed by the browser.

## 3. Controlled Laptop Benchmark (Not iPhone 14 Performance)

Measured on the Windows 11 development laptop (`AMD Ryzen 7 7435HS`, `24 GB RAM`) using `onnxruntime-web` WASM in Node (`numThreads = 1`, `proxy = false`) with local `apps/web/public/models/yolox_nano.onnx` (`[1, 3, 416, 416]`, `float32`, `3` warm-up runs, `10` timed runs, `0` errors):

| Metric         | Measured Value |
| -------------- | -------------- |
| Session Init   | `394.81 ms`    |
| Mean Latency   | `59.29 ms`     |
| Median Latency | `58.60 ms`     |
| P95 Latency    | `63.00 ms`     |
| Node Heap Used | `7.6 MB`       |

- **YOLOX-Tiny 6-class benchmark:** Not run (no trained 6-class model exists; `NOT_TRAINED_TEMPLATE` remains active).
- **Physical iPhone 14 Safari measurements:** Not performed in this phase; laptop WASM numbers must not be treated as iPhone Safari performance.

## 4. Safari & Safety Protections

- Single rear-camera stream preserved; `visibilitychange` (`hidden`) and camera stop pause inference, clear timers, reset `SharedFrameManager`, and cancel pending speech.
- `window.fetch` is explicitly bound to `window` in `HazardModelService` and `ObjectDetectionService`.
- Missing or unvalidated hazard models (`MODEL_NOT_TRAINED`, `MODEL_UNAVAILABLE`, `MODEL_UNVALIDATED`, `ERROR`) never crash YOLOX-Nano, never emit fake detections, and never trigger voice warnings.
- Relative depth is never converted to meters unless a validated, compatible calibration profile passes all checks.

## 5. Remaining Limitations

- Physical iPhone 14 Safari latency and memory benchmarking with the updated `SharedFrameManager` and future trained YOLOX-Tiny model remain pending.
- Six-class hazard inference remains gated until a genuine multi-class dataset is curated and trained.
