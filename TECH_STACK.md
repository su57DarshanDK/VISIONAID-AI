# Technology Stack — VISIONAID AI

This document distinguishes between **Phase 0 active dependencies** and **planned technologies** for Phase 1+.

---

## 1. Phase 0 Active Stack

| Layer                | Technology                                       | Purpose in Phase 0                                     |
| -------------------- | ------------------------------------------------ | ------------------------------------------------------ |
| Language             | TypeScript (strict mode)                         | Type-safe mobile app and shared contracts              |
| Mobile Framework     | React Native (`0.76.x` target contracts) + React | Mobile UI skeleton and accessible component foundation |
| Monorepo Tooling     | npm Workspaces                                   | Managing `apps/mobile` and `packages/shared-contracts` |
| Linting & Formatting | ESLint + Prettier                                | Code quality and consistent formatting                 |
| Testing              | Jest + `ts-jest`                                 | Automated unit and smoke tests                         |
| CI/CD                | GitHub Actions                                   | Automated typecheck, lint, format, and test checks     |

---

## 2. Planned Target Stack (Phase 1+ — Not Installed in Phase 0)

| Subsystem                | Planned Technologies                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| **iOS Native**           | Swift, `AVFoundation`, `Core ML`, `Apple Vision`, `Core Location`, `AVSpeechSynthesizer`                                   |
| **Android Native**       | Kotlin, `CameraX`, `ONNX Runtime Mobile` / `LiteRT`, Android `TextToSpeech`                                                |
| **AI & Computer Vision** | Python 3.12, PyTorch, OpenCV, ONNX, model quantization & optimization                                                      |
| **Offline Speech**       | `sherpa-onnx` (multilingual ASR/TTS evaluation for English, Kannada, Hindi)                                                |
| **Agent Layer**          | Local intent router, structured tool execution, context management, safety & authorization layer, optional cloud reasoning |
