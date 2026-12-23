# Technology Stack — VISIONAID AI

This document distinguishes between **Phase 0 active dependencies** and **planned technologies** for Phase 1+.

---

## 1. Phase 0 Active Stack

| Layer                | Technology                                 | Purpose in Phase 0                                     |
| -------------------- | ------------------------------------------ | ------------------------------------------------------ |
| Language             | TypeScript (strict mode)                   | Type-safe mobile app and shared contracts              |
| Mobile Framework     | React Native (`0.76.5`) + React (`18.3.1`) | Mobile UI skeleton and accessible component foundation |
| Monorepo Tooling     | npm Workspaces                             | Managing `apps/mobile` and `packages/shared-contracts` |
| Linting & Formatting | ESLint + Prettier                          | Code quality and consistent formatting                 |
| Testing              | Jest + `ts-jest` + `react-test-renderer`   | Automated unit and smoke tests                         |
| CI/CD                | GitHub Actions                             | Automated typecheck, lint, format, and test checks     |

---

## 2. Phase 0 Dependency Inventory (Verified in `node_modules` & `package-lock.json`)

| Package                       | Workspace           | Declared Range | Installed Version   | Purpose                                         | License      | Review Status |
| ----------------------------- | ------------------- | -------------- | ------------------- | ----------------------------------------------- | ------------ | ------------- |
| `react`                       | `apps/mobile`       | `18.3.1`       | `18.3.1`            | Core UI runtime                                 | `MIT`        | Approved      |
| `react-native`                | `apps/mobile`       | `0.76.5`       | `0.76.5`            | Mobile application framework                    | `MIT`        | Approved      |
| `@visionaid/shared-contracts` | `apps/mobile`       | `0.1.0`        | `0.1.0` (workspace) | Shared TypeScript contracts & constants         | Private      | Internal      |
| `react-test-renderer`         | `apps/mobile` (dev) | `18.3.1`       | `18.3.1`            | React component tree smoke testing              | `MIT`        | Approved      |
| `@types/react`                | `apps/mobile` (dev) | `^18.3.12`     | `18.3.33`           | TypeScript definitions for React                | `MIT`        | Approved      |
| `@types/react-test-renderer`  | `apps/mobile` (dev) | `^18.3.0`      | `18.3.2`            | TypeScript definitions for test renderer        | `MIT`        | Approved      |
| `typescript`                  | root (dev)          | `^5.7.2`       | `5.9.3`             | Strict TypeScript compiler                      | `Apache-2.0` | Approved      |
| `eslint`                      | root (dev)          | `^9.16.0`      | `9.39.5`            | Static linting                                  | `MIT`        | Approved      |
| `@eslint/js`                  | root (dev)          | `^9.16.0`      | `9.39.5`            | ESLint recommended JS rules                     | `MIT`        | Approved      |
| `typescript-eslint`           | root (dev)          | `^8.18.0`      | `8.77.0`            | TypeScript ESLint parser & rules                | `MIT`        | Approved      |
| `eslint-config-prettier`      | root (dev)          | `^9.1.0`       | `9.1.2`             | Disables ESLint rules conflicting with Prettier | `MIT`        | Approved      |
| `prettier`                    | root (dev)          | `^3.4.2`       | `3.10.3`            | Code & Markdown formatting                      | `MIT`        | Approved      |
| `jest`                        | root (dev)          | `^29.7.0`      | `29.7.0`            | Test runner                                     | `MIT`        | Approved      |
| `ts-jest`                     | root (dev)          | `^29.2.5`      | `29.4.15`           | TypeScript transformer for Jest                 | `MIT`        | Approved      |
| `@types/jest`                 | root (dev)          | `^29.5.14`     | `29.5.14`           | TypeScript definitions for Jest                 | `MIT`        | Approved      |

---

## 3. Planned Target Stack (Phase 1+ — Not Installed in Phase 0)

| Subsystem                | Planned Technologies                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| **iOS Native**           | Swift, `AVFoundation`, `Core ML`, `Apple Vision`, `Core Location`, `AVSpeechSynthesizer`                                   |
| **Android Native**       | Kotlin, `CameraX`, `ONNX Runtime Mobile` / `LiteRT`, Android `TextToSpeech`                                                |
| **AI & Computer Vision** | Python 3.12, PyTorch, OpenCV, ONNX, model quantization & optimization                                                      |
| **Offline Speech**       | `sherpa-onnx` (multilingual ASR/TTS evaluation for English, Kannada, Hindi)                                                |
| **Agent Layer**          | Local intent router, structured tool execution, context management, safety & authorization layer, optional cloud reasoning |
