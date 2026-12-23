# AI Model Documentation — VISIONAID AI

**Phase:** Phase 0 — Project Foundation and Engineering Setup

**Implemented Models:** **None** (0 model weights bundled, 0 inference pipelines active)

---

## 1. Phase 0 Model Status

No AI models, weights, or inference runtimes are installed, trained, or executed in Phase 0.

The model manifest file [models/manifests/manifest.schema.json](models/manifests/manifest.schema.json) is a Phase 0 placeholder containing `"models": []`.

Binary model weights (`.onnx`, `.pt`, `.pth`, `.safetensors`, `.tflite`, `.mlmodel`, `.mlmodelc`, `.mlpackage/`) are explicitly excluded from Git tracking via [.gitignore](.gitignore).

---

## 2. Planned Model Categories (Phase 1+ — Not Yet Implemented)

| Capability                          | Planned Task                                                     | Target Mobile Runtime (iOS)           | Target Mobile Runtime (Android)        | Status                |
| ----------------------------------- | ---------------------------------------------------------------- | ------------------------------------- | -------------------------------------- | --------------------- |
| **Object & Obstacle Detection**     | Real-time detection of indoor/outdoor objects and path obstacles | Core ML / Apple Vision                | ONNX Runtime Mobile (or LiteRT)        | Planned (Phase 1+)    |
| **Road Hazard Detection**           | Curbs, vehicles, potholes, crossings, and moving hazards         | Core ML                               | ONNX Runtime Mobile                    | Planned (Phase 1+)    |
| **Staircase Detection**             | Ascending/descending staircase and step-edge recognition         | Core ML                               | ONNX Runtime Mobile                    | Planned (Phase 1+)    |
| **Approximate Distance Estimation** | Monocular depth / device-assisted relative distance bands        | Core ML / ARKit-LiDAR (if available)  | ONNX Runtime Mobile                    | Planned (Phase 1+)    |
| **Offline Multilingual Speech**     | ASR/TTS for English (`en`), Kannada (`kn`), Hindi (`hi`)         | `sherpa-onnx` + `AVSpeechSynthesizer` | `sherpa-onnx` + Android `TextToSpeech` | Planned (Later Phase) |

---

## 3. Model Engineering & Safety Requirements (For Future Phases)

1. **Quantization & Memory Budget:** Models must be quantized (e.g., FP16 / INT8) and benchmarked on target hardware (initial iOS target: **iPhone 14**) for thermal stability and low latency.
2. **Offline Execution:** All safety-critical perception and hazard warning models must execute 100% offline on-device.
3. **Uncertainty & Failure Handling:** Distance estimates are approximate only and must never be presented as precision measurements. Low-confidence detections must be filtered or communicated conservatively.
