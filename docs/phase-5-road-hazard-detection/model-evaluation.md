# Road Hazard Model Evaluation — VISIONAID AI (Phase 5.1)

> **Status:** Research & Architecture Specification Only (Phase 5.1).
>
> **Zero fabricated benchmarks:** No hazard model has been trained, exported, or benchmarked yet. Existing Phase 2/4.2 timings apply **only** to COCO YOLOX-Nano and Depth Anything V2 Small Q8 — never extrapolate them as measured hazard-model speeds.

---

## 1. Evaluation Context & Hard Separation of Environments

All future evaluations must keep three execution environments strictly separate:

1. **Environment A — Development Machine Training & Evaluation**
   Windows 11, AMD Ryzen 7 7435HS, 24 GB RAM, NVIDIA RTX 4060 Laptop GPU (8 GB VRAM). Used **only** for dataset preparation, model training, ablation, PyTorch evaluation, ONNX export, and quantization. RTX 4060 FPS **never** represents mobile performance.
2. **Environment B — Browser WASM Inference (Windows Desktop / Node.js)**
   Useful solely for functional tensor verification, regression testing, and relative speed comparisons between model sizes/quantizations.
3. **Environment C — Target Prototype Device (Physical iPhone 14 Safari)**
   Single-threaded WASM (`numThreads = 1`, `proxy = false` — no `SharedArrayBuffer` / COOP-COEP dependency), WebKit memory limits, thermal throttling, running **alongside** existing YOLOX-COCO and Depth Anything V2 Small Q8. Only measurements taken on this physical device count as mobile validation.

---

## 2. Candidate Architecture Comparison

| Model Family / Variant                  | License (Code & Weights)                                                             | Relative Parameter / File Profile                                         | Small-Object Ability                                                                                  | ONNX / WASM Compatibility                                                                     | Quantization Path                                           | Training Workflow                                             | Suitability Notes                                                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **YOLOX-Nano** (`416×416` or `320×320`) | **Apache-2.0** (code & official COCO weights)                                        | Very compact (~`0.91 M` params; existing COCO ONNX is `3,659,407` B FP32) | Moderate (FPN strides `8, 16, 32`; struggles with thin rebar/distant cracks at `320×320`)             | **Verified** in this repo (`onnxruntime-web@1.20.1` single-threaded WASM on iPhone 14 Safari) | FP32 / FP16 / Q8 static/dynamic (needs accuracy validation) | Official PyTorch repo; clean anchor-free SimOTA training      | Lowest deployment risk; identical tensor/NMS pipeline to Phase 2                                                                                                           |
| **YOLOX-Tiny** (`416×416` or `512×512`) | **Apache-2.0** (code & official COCO weights)                                        | Compact (~`5.06 M` params; ~4–5× larger than Nano before quantization)    | **Good** (better capacity for subtle pothole rims, open drains, broken pavement vs. Nano)             | **High** (exact same ONNX graph operators & decoding contract as YOLOX-Nano)                  | FP16 (Core ML) / Q8 dynamic or static PTQ (WASM)            | Official PyTorch repo; fits comfortably in 8 GB RTX 4060 VRAM | Strong primary quality candidate for custom 6-class hazard fine-tuning                                                                                                     |
| **YOLOv8n / YOLOv8s** (Ultralytics)     | **AGPL-3.0 copyleft** (paid commercial license required to bypass)                   | Compact (`v8n` ~`3.2 M`, `v8s` ~`11.2 M` params)                          | **Good** (C2f backbone + decoupled anchor-free head)                                                  | High (widely exported to ONNX; requires DFL decode postprocessing)                            | FP16 / INT8 (needs calibration)                             | Very convenient CLI/ecosystem                                 | **Licensing blocker:** AGPL-3.0 creates severe redistribution/network-service copyleft risk for mobile app distribution unless purchasing a commercial Ultralytics license |
| **YOLO-NAS** (SuperGradients)           | **Apache-2.0 code** + **restrictive custom weights license** (check terms carefully) | Compact (`S` variant)                                                     | Good (QSP/QCI blocks designed for quantization)                                                       | Moderate (more complex export graphs; verify `onnxruntime-web` op support)                    | Quantization-aware friendly                                 | SuperGradients (heavier stack; verify maintenance status)     | **Licensing & maintenance caution:** Pretrained weights carry non-Apache restrictions; avoid as default baseline                                                           |
| **SSD MobileNet (V2 / V3)**             | **Apache-2.0** (typical torchvision / TF implementations)                            | Very lightweight (`MobileNetV3-Large/Small`)                              | **Weak–Moderate** (anchor-based SSD struggles on small distant potholes & irregular broken footpaths) | High (mature standard operators; simple NMS)                                                  | INT8 / Q8 well supported                                    | Easy in PyTorch / TensorFlow                                  | Viable ultra-light fallback if YOLOX variants exceed Safari memory/latency budget, but expected lower recall on small hazards                                              |

---

## 3. Technical & Browser Runtime Considerations

### 3.1 ONNX Runtime Web Constraints on iPhone 14 Safari

- **Single-threaded WASM baseline:** Existing Phase 2 (`objectDetectionService.ts`) and Phase 4.2 (`depthModelService.ts`) run with `numThreads = 1` and `proxy = false` against local `/ort/` assets, avoiding cross-origin isolation headers (`COOP`/`COEP`) that complicate local HTTPS Safari testing.
- **No WebGPU assumption:** Do not rely on WebGPU for core hazard detection in iOS Safari until verified across target iOS versions and WebKit builds.
- **Memory budget:** Adding a **third** concurrent ONNX model (YOLOX-COCO + Depth Anything V2 Small Q8 `27.3 MB` + Hazard Detector) increases peak WebKit tab memory and WASM heap pressure. iOS Safari aggressively kills tabs that exceed memory limits.
  - Mitigation options (to be tested empirically in Phase 5.5/5.6):
    1. Keep hazard detector compact (**Nano/Tiny Q8** or **FP32 Nano**).
    2. Use lower input resolution (`320×320` or `416×416`) and throttled scheduling.
    3. Test **sequential/alternating execution** (e.g., never run YOLOX-COCO, Depth, and Hazard inference simultaneously in the same JS turn).
    4. Explore a **future unified multi-head or combined dataset model** in native Core ML (Phase 6+) so only one detector runs per frame.
- **Safari `Window.fetch` WebIDL caveat:** Any future hazard service must invoke `window.fetch` directly (preserving the Phase 2 `defaultFetch` pattern) rather than passing a detached function reference.

### 3.2 Quantization Strategy

- **FP32 baseline first:** Export and validate accuracy on the held-out real test split before attempting quantization.
- **INT8 / Q8 caution for object detection:** Dynamic or poorly calibrated INT8 quantization can sharply degrade **small-object box regression and low-contrast pothole recall**. Always compare **mAP@0.5, per-class recall, and false-positive rate** on held-out Indian hard-negatives before accepting a quantized artifact.
- **FP16 (future native Core ML):** Apple Neural Engine on iPhone 14 A15 Bionic strongly prefers FP16 Core ML graphs (note: browser WASM does not benefit from ANE).

### 3.3 Training Hardware Feasibility (RTX 4060 Laptop GPU — 8 GB VRAM)

- **YOLOX-Nano / YOLOX-Tiny at `416×416`:** Easily trains with AMP (`fp16`) and batch sizes suited to 8 GB VRAM (batch size to be tuned empirically once data is loaded; gradient accumulation available if using `512×512`).
- **Expected tooling:** PyTorch + CUDA on Windows 11 inside an isolated Python environment (not committed into Node workspaces), exporting verified ONNX opset compatible with `onnxruntime-web@1.20.1`.

---

## 4. Final Model Recommendations

| Role                                            | Selected Architecture                                                                                       | License                           | Rationale                                                                                                                                                                            |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Primary Candidate (Quality + Compatibility)** | **YOLOX-Tiny** (`416×416`, fine-tuned on 6-class Indian hazard dataset; test `512×512` offline as ablation) | **Apache-2.0**                    | Clean permissive license, strong capacity for irregular road cavities/drains/footpaths vs. Nano, **exact same ONNX decode pipeline** (`preprocess.ts` / `postprocess.ts`) as Phase 2 |
| **Lightweight Fallback (Web Safari Budget)**    | **YOLOX-Nano** (`416×416` or `320×320`) — secondary option: **SSD MobileNetV3**                             | **Apache-2.0**                    | Immediate drop-in if concurrent YOLOX-Tiny + COCO + Depth causes Safari memory crashes, thermal throttling, or excessive latency on iPhone 14                                        |
| **Future Native iOS Candidate (Phase 6+)**      | **Fine-tuned YOLOX-Tiny / YOLOX-S → Core ML `FP16`** (Apple Neural Engine inside `apps/mobile`)             | **Apache-2.0**                    | Eliminates browser WASM overhead and unlocks hardware acceleration + unified single-detector architecture                                                                            |
| **Excluded from Default Pipeline**              | **YOLOv8** (Ultralytics), **YOLO-NAS**                                                                      | AGPL-3.0 / custom weights license | Licensing restrictions conflict with clean permissive open-source/commercial mobile distribution without paid licensing or legal exceptions                                          |

---

## 5. Required Empirical Validation Before Selection Sign-Off (Phase 5.4+)

No candidate is considered "approved for deployment" until the following are measured and logged without fabrication:

1. Per-class **Precision, Recall, AP@0.5, AP@0.5:0.95** on a **scene-disjoint held-out Indian pedestrian test set**.
2. **Hard-negative false-positive rate** on shadows, flat puddles, intact manhole lids, normal kerbs, and painted road markings.
3. **FP32 vs. Q8/INT8 degradation delta** (especially on `OPEN_DRAIN` and `UNCOVERED_MANHOLE` recall).
4. **ONNX file size** and **peak browser memory**.
5. **Measured latency** separated into: (A) RTX 4060 PyTorch eval, (B) Windows Node.js WASM, and (C) physical iPhone 14 Safari running concurrently with Phase 2–4 services.
