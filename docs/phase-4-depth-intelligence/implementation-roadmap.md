# Depth Intelligence Implementation Roadmap — VISIONAID AI (Phase 4.1)

**Current Completed Sub-Phase:** Phase 4.1 (Research, Model Evaluation & Architecture)

---

## Proposed Sequence (Requires Explicit Owner Authorization Per Step)

| Sub-Phase              | Scope                                                                                                                                                                                                                                                | Exit Criteria                                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Phase 4.1** _(Done)_ | Research depth models, licenses, runtimes, hardware trade-offs, calibration & safety architecture                                                                                                                                                    | Documentation reviewed, validated, committed & pushed                                                     |
| **Phase 4.2**          | Offline model prep & local evaluation on Windows RTX 4060 (`Depth Anything V2 Small Q8` vs. `FastDepth` baseline) + core pure-TS modules (`DepthMap`, `DepthPreprocessor`, `DepthPostprocessor`, `ObjectDepthAssociation`) with synthetic unit tests | Verified SHA-256 manifests, unit tests passing, actual laptop comparison recorded                         |
| **Phase 4.3**          | Async `DepthModelService` web integration (`apps/web`), non-blocking throttled loop alongside YOLOX-Nano, stale-result dropping, UI debug overlay                                                                                                    | Typecheck/lint/tests/build pass; physical **iPhone 14 Safari** latency, memory, and thermal test recorded |
| **Phase 4.4**          | Controlled calibration experiment on physical iPhone 14 (tape-measured reference distances, MAE/AbsRel error bands, `DepthConfidenceEstimator`)                                                                                                      | Measured error report before enabling any approximate distance labels                                     |
| **Phase 4.5**          | Native migration planning (`Core ML FP16` on Apple Neural Engine + `ONNX Runtime Mobile` on Android) inside `apps/mobile`                                                                                                                            | Native hardware benchmark plan ready once macOS/Xcode & Android SDK are provisioned                       |

---

## Explicit Out-of-Scope (Reserved for Later Phases)

- Road hazard / pothole / open-drain detection
- Staircase ascending/descending detection
- Collision-avoidance or walking-path safety claims
- Emergency GPS / SOS features
- Conversational AI agent
