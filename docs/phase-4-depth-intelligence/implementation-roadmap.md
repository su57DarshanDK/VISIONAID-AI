# Depth Intelligence Implementation Roadmap — VISIONAID AI (Phase 4.2)

**Current Completed Sub-Phase:** Phase 4.2 (On-Device Depth Estimation Engine & Developer View)

---

## Proposed Sequence (Requires Explicit Owner Authorization Per Step)

| Sub-Phase              | Scope                                                                                                                                                                                                                                                                                   | Exit Criteria                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **Phase 4.1** _(Done)_ | Research depth models, licenses, runtimes, hardware trade-offs, calibration & safety architecture                                                                                                                                                                                       | Documentation reviewed, validated, committed & pushed (`f259585`)                 |
| **Phase 4.2** _(Done)_ | Verified `Depth Anything V2 Small Q8` (`27,258,801` B, `Apache-2.0`); implemented `depthTypes`, `depthPreprocessor`, `depthPostprocessor`, `depthMapUtils`, `depthConfidenceEstimator`, `depthModelService`, async `App.tsx` loop, `DepthDebugPanel`, manifest, download script & tests | Automated checks pass; physical **iPhone 14 Safari** test pending                 |
| **Phase 4.3**          | Physical iPhone 14 Safari depth benchmark (latency/memory/thermal) + `FastDepth` comparison if needed + `ObjectDepthAssociation` ROI sampling                                                                                                                                           | Real iPhone metrics recorded before wiring depth into speech or main UI           |
| **Phase 4.4**          | Controlled calibration experiment on physical iPhone 14 (tape-measured reference distances, MAE/AbsRel error bands)                                                                                                                                                                     | Measured error report before enabling any approximate distance labels             |
| **Phase 4.5**          | Native migration planning (`Core ML FP16` on Apple Neural Engine + `ONNX Runtime Mobile` on Android) inside `apps/mobile`                                                                                                                                                               | Native hardware benchmark plan ready once macOS/Xcode & Android SDK are installed |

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
