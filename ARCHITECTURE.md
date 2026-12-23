# System Architecture — VISIONAID AI

**Phase:** Phase 0 (Foundation)  
**Selected Mobile Architecture:** React Native CLI + TypeScript  
**Backend Status:** Deferred (On-Device First)

---

## 1. High-Level Architecture

VISIONAID AI is organized as a modular monorepo separating the mobile UI/application shell, native perception/speech bridges, offline AI model pipelines, and shared type contracts.

```text
+-------------------------------------------------------------------+
|                   apps/mobile (React Native + TS)                 |
|  Accessible UI | Navigation | Config | Error Boundary | Logging   |
+---------------------------------+---------------------------------+
                                  | (Future JSI / TurboModules)
          +-----------------------+-----------------------+
          v                                               v
+---------------------------+               +---------------------------+
|     iOS Native (Swift)    |               |  Android Native (Kotlin)  |
|  AVFoundation | Core ML   |               |  CameraX | ONNX Runtime   |
|  Apple Vision | CoreLoc   |               |  LiteRT  | Android TTS    |
+---------------------------+               +---------------------------+
          ^                                               ^
          +-----------------------+-----------------------+
                                  |
             +--------------------+--------------------+
             v                    v                    v
      [ ai-engine/ ]        [ speech/ ]          [ agent/ ]
   Detection, Tracking,    sherpa-onnx &      Local Intent Router,
   Depth, Spatial Intel    Multilingual TTS   Safety & Tool Layer
```

---

## 2. Workspace & Module Responsibilities

- **`apps/mobile`**: React Native CLI + TypeScript application. In Phase 0, provides an accessible home screen, navigation container, environment configuration, structured logger, and error boundary.
- **`packages/shared-contracts`**: Framework-agnostic TypeScript types and constants shared across mobile and tooling (supported locales `en`, `kn`, `hi`, phase metadata, logging levels, error codes).
- **`ai-engine/`**: Python/PyTorch/OpenCV/ONNX research and model optimization pipelines (`detection/`, `tracking/`, `depth/`, `spatial-intelligence/`). Inactive in Phase 0.
- **`speech/`**: Offline multilingual speech recognition and synthesis (`sherpa-onnx` evaluation, native TTS integration specs). Inactive in Phase 0.
- **`agent/`**: Local intent router, structured tool execution, context management, and safety authorization layer. Inactive in Phase 0.
- **`models/manifests/`**: Versioned metadata manifests describing model inputs, quantization, and target runtimes (no binary weights stored in Git).

---

## 3. Backend Decision

No backend server is created in Phase 0. All core safety, perception, and voice alert capabilities are designed to run locally on-device. See [docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md) for the full evaluation.
