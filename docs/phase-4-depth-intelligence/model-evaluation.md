# Depth Estimation Model Evaluation — VISIONAID AI (Phase 4.1)

**Status:** Research & Architecture Evaluation (No depth model downloaded or integrated in Phase 4.1)

**Date:** 2026-12-23

**Baseline Commit:** `f419442d2421392a30741c8cd2180c54435daf4a`

> **Benchmark Honesty Notice:** No local depth inference benchmarks have been executed on our Windows RTX 4060 or physical iPhone 14 yet. Model sizes, parameter counts, and licenses below reflect verified upstream repository/model-card metadata. Latency figures cited from external sources are labeled as **external published estimates**, not project measurements.

---

## 1. Candidate Comparison Matrix

| Model                                               | Type                                            | Params            | Default Input                                         | ONNX Size (approx.)                          | Official Source / Export                                                     | License          | Commercial Use | iOS Safari WASM Fit                                                                        |
| --------------------------------------------------- | ----------------------------------------------- | ----------------- | ----------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------- | ---------------- | -------------- | ------------------------------------------------------------------------------------------ |
| **Depth Anything V2 Small (Relative)**              | Monocular relative depth                        | 24.8M             | `518×518` (ViT-S/14 + DPT; adaptable multiples of 14) | FP32: ~94.5 MB, FP16: ~47.3 MB, Q8: ~26.0 MB | `DepthAnything/Depth-Anything-V2` / `onnx-community/depth-anything-v2-small` | **Apache-2.0**   | Yes            | Moderate (Q8 likely heavy on single-thread WASM; strong candidate for native Core ML FP16) |
| **Depth Anything V2 Small (Metric Indoor/Outdoor)** | Monocular metric depth (scene-specific)         | 24.8M             | `518×518`                                             | Similar to Relative Small (~26–95 MB)        | `DepthAnything/Depth-Anything-V2` (Metric checkpoints)                       | **Apache-2.0**   | Yes            | Moderate (domain-locked indoor vs. outdoor weights; requires calibration validation)       |
| **Depth Anything V2 Base / Large / Giant**          | Monocular relative / metric depth               | 98M / 335M / 1.3B | `518×518`                                             | Very large (>190 MB – multi-GB)              | `DepthAnything/Depth-Anything-V2`                                            | **CC-BY-NC-4.0** | **No**         | Poor (memory/latency + non-commercial license)                                             |
| **MiDaS v2.1 Small (`midas_v21_small_256`)**        | Monocular relative depth (EfficientNet-Lite3)   | ~21.0M            | `256×256`                                             | ~63–66 MB (FP32 ONNX)                        | `isl-org/MiDaS`                                                              | **MIT**          | Yes            | Fair-to-Moderate (lower input resolution than DAv2, larger FP32 file than Q8 DAv2)         |
| **FastDepth (MobileNetV1 pruned)**                  | Monocular relative/indoor depth (CNN + NNConv5) | ~1.34M            | `224×224`                                             | ~3–6 MB FP32 (~1.5 MB INT8)                  | `dwofk/fast-depth`                                                           | **MIT**          | Yes            | High (smallest footprint and FLOPs; lower generalization than ViT models)                  |

---

## 2. Detailed Evaluation Findings

### 2.1 Depth Anything V2 Small (Relative & Metric)

- **Strengths:** State-of-the-art zero-shot edge sharpness, fine thin-structure handling, and strong cross-scene robustness relative to older CNN depth models. Only the **Small** variants carry **Apache-2.0** licensing (Base, Large, and Giant are **CC-BY-NC-4.0** and are excluded from deployment consideration).
- **ONNX & Browser Compatibility:** Community ONNX exports exist (`onnx-community/depth-anything-v2-small`) in FP32 (~94.5 MB), FP16 (~47.3 MB), and Q8 quantized (~26.0 MB) variants compatible with `onnxruntime-web`.
- **Native iOS Path:** Converts cleanly to Core ML `FP16` (`DepthAnythingV2SmallF16.mlpackage`, ~49.8 MB) for Apple Neural Engine execution in future React Native native modules.
- **Risks:** Even at Q8 (~26 MB), ViT attention layers at `518×518` may be slow on single-threaded iOS Safari WASM; reduced input dimensions (multiples of 14, e.g., `252×252` or `308×308` if exported) or throttled execution will be required during Phase 4.2 web evaluation.

### 2.2 MiDaS v2.1 Small (`midas_v21_small_256`)

- **Strengths:** Mature **MIT**-licensed baseline with well-known `256×256` RGB preprocessing and wide ONNX export support.
- **Limitations:** ~63–66 MB FP32 ONNX weight size is substantially larger than FastDepth and Q8 Depth Anything V2 Small, and fine edge accuracy lags Depth Anything V2.

### 2.3 FastDepth (MobileNetV1 Pruned)

- **Strengths:** **MIT** license, ~1.34M parameters, ~0.37 GFLOPs, `224×224` input, ~3–6 MB FP32 (~1.5 MB INT8). Best suited as a low-latency **web WASM fallback baseline** if ViT-based models exceed Safari memory/latency budgets.
- **Limitations:** Originally trained primarily on indoor RGB-D (NYU Depth V2). Generalization to arbitrary outdoor streets and varied smartphone FOVs requires empirical verification before trusting relative ordering outdoors.

---

## 3. Licensing Summary

| Model Family                                    | License          | Attribution / Obligations                                  | Status for VISIONAID AI       |
| ----------------------------------------------- | ---------------- | ---------------------------------------------------------- | ----------------------------- |
| Depth Anything V2 **Small** (Relative & Metric) | **Apache-2.0**   | Retain license/copyright notice and document modifications | **Approved candidate**        |
| Depth Anything V2 **Base / Large / Giant**      | **CC-BY-NC-4.0** | Non-commercial restriction                                 | **Excluded**                  |
| MiDaS v2.1 Small                                | **MIT**          | Retain copyright/license notice                            | Approved fallback baseline    |
| FastDepth                                       | **MIT**          | Retain copyright/license notice                            | Approved ultra-light baseline |

---

## 4. Recommendation (Two-Track Strategy for Phase 4.2)

1. **Primary Quality & Long-Term Native Candidate:** **Depth Anything V2 Small (`Apache-2.0`, Relative)** — evaluate `model_quantized.onnx` (~26 MB Q8) on Windows first, then test **single-threaded Safari WASM** latency and memory on iPhone 14. On the future native iOS app, target Core ML `FP16` on the Apple Neural Engine.
2. **Safari WASM Speed Baseline / Fallback:** **FastDepth (`MIT`, ~1.34M params, `224×224`)** — benchmark side-by-side against Depth Anything V2 Small Q8 in Phase 4.2 so the prototype has a verified ultra-light fallback if Q8 ViT latency is unusable on iOS Safari.
3. **Metric Depth Deferral:** Do **not** deploy metric-depth checkpoints directly to users as "true meters" until real-world error bands are empirically calibrated on the iPhone 14 rear camera (see [safety-and-calibration.md](safety-and-calibration.md)).
