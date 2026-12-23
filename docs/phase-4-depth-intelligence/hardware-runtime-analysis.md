# Hardware & Runtime Analysis — VISIONAID AI (Phase 4.1)

**Status:** Evaluation Only (No depth benchmarks executed on project hardware yet)

---

## 1. Host vs. Target Device Separation

| Dimension          | Development Workstation (Offline Prep & Eval)                                                  | Target Device (Web Prototype)                                        | Future Native App Target                                  |
| ------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------- |
| Hardware           | Windows 11, AMD Ryzen 7 7435HS (8C/16T), 24 GB RAM, **NVIDIA RTX 4060 Laptop GPU (8 GB VRAM)** | **iPhone 14** (rear camera, A15 Bionic)                              | iPhone 14 (iOS native) + Android (future)                 |
| Purpose            | Model conversion, quantization, reference-image verification, Python/ONNX accuracy checks      | Physical Safari camera & browser runtime validation over local HTTPS | Production offline perception & speech                    |
| Performance Parity | **Not representative** of iPhone Safari                                                        | Must be measured directly on iPhone 14                               | Must be measured directly on physical iOS/Android devices |

---

## 2. Runtime Comparison Matrix

| Runtime                                       | Platform                        | Acceleration                        | Offline Potential                                             | Safari iPhone 14 Suitability                                             | Key Limitations                                                                                  |
| --------------------------------------------- | ------------------------------- | ----------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **ONNX Runtime Web (WASM, `numThreads = 1`)** | Browser (iOS Safari, Chrome)    | CPU + WASM SIMD (Safari 16.4+)      | High (local `/ort/` + `/models/` assets; verify disconnected) | **Best verified web option** (already proven in Phase 2 with YOLOX-Nano) | No GPU/ANE access; ViT models (`DAv2 Small`) can be slow and warm up the CPU                     |
| **ONNX Runtime Web (WASM Multi-Thread)**      | Browser                         | CPU multi-thread                    | High                                                          | Poor / Conditional                                                       | Requires `SharedArrayBuffer` + COOP/COEP headers; stricter memory limits on iOS Safari           |
| **WebGPU**                                    | Modern browsers (evolving)      | Mobile GPU                          | High                                                          | **Not assumed reliable** across all iOS Safari versions                  | Varying Safari version support / flag gating; test explicitly as an optional progressive upgrade |
| **Core ML (`FP16` `.mlpackage`)**             | Native iOS (`Swift`)            | **Apple Neural Engine (ANE)** + GPU | **Native offline**                                            | N/A in Safari (target for React Native native module)                    | Requires macOS + Xcode to build and deploy                                                       |
| **ONNX Runtime Mobile / LiteRT**              | Native Android (`Kotlin`) / iOS | NNAPI / XNNPACK / Core ML EP        | **Native offline**                                            | N/A in Safari                                                            | Requires Android SDK / JDK 17 for native builds                                                  |

---

## 3. Published External Reference (Not Measured by This Project)

- Community Core ML benchmarks report `Depth Anything V2 Small FP16` (`~49.8 MB`) running in roughly **30–45 ms/frame** on Apple Neural Engine (iPhone 14-class hardware) before sustained thermal throttling (which can push latency higher, e.g., 80–120 ms).
- **Important:** These figures apply **only** to native **Core ML / ANE**, **not** to browser **WASM** inside iPhone Safari, where latency will be substantially higher.

---

## 4. Quantization Options

| Precision     | Size Impact (DAv2 Small) | Web WASM Suitability                           | Native Core ML / ANE Suitability    | Trade-off                                                        |
| ------------- | ------------------------ | ---------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------- |
| **FP32**      | ~94.5 MB                 | Too heavy for mobile web download & RAM        | Suboptimal vs. FP16                 | Baseline accuracy reference on RTX 4060                          |
| **FP16**      | ~47.3 MB                 | Moderate download; limited benefit on CPU WASM | **Optimal** for Apple Neural Engine | Best accuracy/speed balance on Core ML                           |
| **INT8 / Q8** | ~26.0 MB                 | **Best web candidate** for DAv2 Small          | Optional / test degradation         | Smaller download & lower bandwidth; verify thin-edge depth drift |
