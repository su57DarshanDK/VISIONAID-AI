# Architecture Decisions — VISIONAID AI

**Phase:** Phase 0 (Foundation & Engineering Setup)  
**Date:** 2026-12-23  
**Status:** Accepted for Phase 0

---

## 1. Mobile Framework Decision: React Native CLI + TypeScript vs. Expo Development Builds

### Options Evaluated

- **Option A:** React Native CLI + TypeScript (bare native `ios/` and `android/` projects)
- **Option B:** React Native + Expo Development Builds (`expo-dev-client` + Continuous Native Generation / `prebuild`) + TypeScript

_(Note: Expo Go is explicitly excluded as a target runtime because VISIONAID AI requires custom native camera frame processing, Core ML, ONNX Runtime Mobile, and offline speech/TTS integrations.)_

### Comparison Matrix

| Criterion                        | Option A: React Native CLI + TypeScript                                                                                                  | Option B: Expo Development Builds + TypeScript                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Native Swift Integration**     | Direct ownership of `ios/` Xcode workspace, Swift files, bridging headers, and TurboModules/JSI.                                         | Requires Expo Config Plugins or local native modules; `prebuild --clean` can regenerate `ios/` if not carefully managed. |
| **Native Kotlin Integration**    | Direct ownership of `android/` Gradle project, Kotlin modules, and JNI/CMake native libraries.                                           | Managed via Config Plugins or Expo Modules API; extra abstraction layer for custom C++/JNI bindings.                     |
| **AVFoundation Support**         | First-class direct Swift integration (`AVCaptureSession`, pixel buffers, LiDAR/depth APIs on iOS).                                       | Supported via custom native module or VisionCamera plugin, still requires custom native build.                           |
| **CameraX Support**              | Direct Kotlin integration with `CameraX` (`ImageAnalysis`, YUV/RGB frame buffers, lifecycle binding).                                    | Supported via custom native module or VisionCamera plugin.                                                               |
| **Core ML Integration**          | Direct Swift `CoreML` & `Vision` framework integration with `.mlpackage`/`.mlmodelc` bundling.                                           | Requires custom config plugin / native module to bundle and invoke Core ML models.                                       |
| **ONNX Runtime Mobile**          | Direct Android `onnxruntime-android` / C++ NDK integration and iOS CocoaPods/XCFramework integration.                                    | Possible via native modules, but C++/NDK/CMake customizations are cleaner without CNG regeneration risk.                 |
| **Offline Model Execution**      | Full control over model asset bundling, memory-mapped weights, and background inference threads.                                         | Requires custom asset bundling plugins to avoid OTA/Metro constraints on large binary weights.                           |
| **Native Speech Integration**    | Direct integration of `sherpa-onnx` (C++/JNI/Swift) and native `AVSpeechSynthesizer` / Android `TextToSpeech` (English, Kannada, Hindi). | Requires custom native modules for `sherpa-onnx` and low-latency audio routing.                                          |
| **iOS Development Workflow**     | Standard Xcode workflow (`ios/*.xcworkspace`); requires macOS + Xcode.                                                                   | Requires macOS + Xcode locally or EAS Build cloud runners.                                                               |
| **Android Development Workflow** | Standard Gradle / Android Studio workflow (`android/`).                                                                                  | Standard Gradle / Android Studio workflow after `prebuild`, plus Expo CLI tooling.                                       |
| **Long-Term Maintainability**    | Deterministic native files, no framework lock-in to Expo SDK release cadence, full control over JSI/TurboModules.                        | Faster initial boilerplate, but higher risk of config-plugin friction as native C++/ML complexity grows.                 |

### Decision

**Selected Architecture: Option A — React Native CLI + TypeScript**

**Rationale:**

1. **Low-level real-time perception:** VISIONAID AI requires zero-copy or low-latency camera frame pipelines (`AVFoundation` on iOS, `CameraX` on Android) feeding on-device inference (`Core ML` / `Apple Vision` on iOS, `ONNX Runtime Mobile` / `LiteRT` on Android).
2. **Offline speech & C++ bindings:** Integrating `sherpa-onnx` for offline multilingual ASR/TTS (English, Kannada, Hindi) requires direct C++/JNI/Swift control.
3. **Deterministic native projects:** Direct `ios/` and `android/` directories avoid Continuous Native Generation (`prebuild`) regeneration surprises and keep native security, permissions, and accessibility configurations explicit in Git.

**Limitations:**

- Building and signing iOS binaries requires macOS and Xcode (unavailable on the current Windows 11 host).
- Building Android binaries requires JDK 17 and the Android SDK (not yet installed on the current Windows 11 host).
- In Phase 0, the mobile app (`apps/mobile`) establishes the TypeScript/React Native application skeleton, strict type-checking, linting, and Jest smoke tests, while native `ios/` and `android/` project generation/compilation is tracked as a Phase 0/Phase 1 environment prerequisite once Xcode/Android SDK are available.

---

## 2. Target Platform & Subsystem Architecture

| Layer                    | Selected Technologies                                                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Mobile App**           | React Native, TypeScript (strict mode), Native iOS & Android modules, Accessible UI (screen-reader first)                                |
| **iOS Native**           | Swift, `AVFoundation`, `Core ML`, `Apple Vision`, `Core Location`                                                                        |
| **Android Native**       | Kotlin, `CameraX`, `ONNX Runtime Mobile` (primary) / `LiteRT` (evaluated alternative)                                                    |
| **AI & Vision Pipeline** | Python, PyTorch, OpenCV, ONNX, model quantization & optimization (Phase 1+)                                                              |
| **Speech & Audio**       | `sherpa-onnx` (offline multilingual ASR/TTS evaluation), native `AVSpeechSynthesizer` & Android `TextToSpeech` (English, Kannada, Hindi) |
| **Agent Layer**          | Local intent router, structured tool execution, context management, safety & authorization layer, optional cloud reasoning (later phase) |

---

## 3. Backend Decision (Step 7)

**Decision:** **No backend is created in Phase 0.**

**Rationale:**

1. **Safety & Offline-First Principle:** Core environmental perception, object/hazard/staircase detection, distance estimation, spatial intelligence, and real-time voice warnings must operate **100% on-device without network dependency**.
2. **Privacy by Design:** Camera frames and location data must never be streamed to a remote server by default.
3. **Scope Discipline:** Phase 0 is strictly project foundation and engineering setup. Introducing a FastAPI backend now would create unused infrastructure and maintenance overhead without an active requirement.
4. **Future Path:** If optional cloud reasoning, model manifest distribution, or telemetry opt-in is authorized in a later phase, a minimal Python/FastAPI service can be introduced in a dedicated `services/` or `backend/` workspace with explicit privacy boundaries.
