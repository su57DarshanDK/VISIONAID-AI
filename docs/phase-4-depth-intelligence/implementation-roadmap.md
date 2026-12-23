# Depth Intelligence Implementation Roadmap — VISIONAID AI (Phase 4.4)

**Current Completed Sub-Phase:** Phase 4.4 (Metric Distance Calibration Framework — Software Only; Physical Calibration Pending)

---

## Proposed Sequence (Requires Explicit Owner Authorization Per Step)

| Sub-Phase              | Scope                                                                                                                                                                                                                                                                                   | Exit Criteria                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Phase 4.1** _(Done)_ | Research depth models, licenses, runtimes, hardware trade-offs, calibration & safety architecture                                                                                                                                                                                       | Documentation reviewed, validated, committed & pushed (`f259585`)              |
| **Phase 4.2** _(Done)_ | Verified `Depth Anything V2 Small Q8` (`27,258,801` B, `Apache-2.0`); implemented `depthTypes`, `depthPreprocessor`, `depthPostprocessor`, `depthMapUtils`, `depthConfidenceEstimator`, `depthModelService`, async `App.tsx` loop, `DepthDebugPanel`, manifest, download script & tests | Automated checks pass; committed & pushed (`2372bd2`)                          |
| **Phase 4.3** _(Done)_ | Implemented `spatialTypes`, `objectDepthAssociation` (letterbox-aware ROI + trimmed median/IQR), `spatialConfidenceEstimator` (separate from detector confidence), `spatialResultProcessor` (freshness/ordering guard), `SpatialDebugPanel`, and synthetic unit tests                   | Automated checks pass; committed & pushed (`0f4be69`)                          |
| **Phase 4.4** _(Done)_ | Implemented `apps/web/src/services/calibration/` (collector, inverse-linear & monotonic-PAV fitters, held-out validator with leakage checks, profile compatibility, strict `metricDistanceEstimator`, versioned storage) + `CalibrationDebugPanel` + synthetic tests                    | Automated checks pass; physical **iPhone 14** calibration dataset pending      |
| **Phase 4.5**          | Physical iPhone 14 calibration data collection + native migration planning (`Core ML FP16` on Apple Neural Engine + `ONNX Runtime Mobile` on Android) inside `apps/mobile`                                                                                                              | Measured error report before enabling any spoken approximate distance warnings |

---

## Phase 4.2 Verified Windows Node.js WASM Benchmark

Environment: Windows 11, AMD Ryzen 7 7435HS, Node.js + `onnxruntime-web@1.20.1` single-threaded WASM (`numThreads = 1`, `proxy = false`). **NOT** representative of iPhone 14 Safari or RTX 4060 GPU performance.

- Session initialization (`depth_anything_v2_small_q8.onnx`): `590.2 ms`
- `252×252` (selected web default, `18×14`): `561.6 ms` (`[1, 252, 252]`)
- `336×336` (`24×14`): `1006.4 ms` (`[1, 336, 336]`)
- `518×518` (`37×14` upstream reference): `3213.6 ms` (`[1, 518, 518]`)

---

## Explicit Out-of-Scope (Reserved for Later Phases)

- Road hazard / pothole / open-drain detection
- Staircase ascending/descending detection
- Collision-avoidance or walking-path safety claims
- Emergency GPS / SOS features
- Conversational AI agent
