# API Documentation — VISIONAID AI

**Phase:** Phase 0 — Project Foundation and Engineering Setup

**Status:** No HTTP, REST, GraphQL, or backend application API has been implemented yet.

---

## 1. Backend & Network API Status

Per [docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md), **no backend server or network API is implemented in Phase 0**. VISIONAID AI is an offline-first, on-device assistive system; core perception, hazard detection, spatial intelligence, and voice warnings are designed to operate locally without network dependency.

If an optional cloud-reasoning or manifest-sync API is authorized in a later phase, it will be documented here with explicit privacy and authentication boundaries.

---

## 2. Implemented Phase 0 Internal TypeScript Contracts

The following internal TypeScript interfaces and helper APIs are implemented in Phase 0:

### 2.1 `@visionaid/shared-contracts` (`packages/shared-contracts/src/index.ts`)

| Export                    | Kind      | Description                                                                                      |
| ------------------------- | --------- | ------------------------------------------------------------------------------------------------ |
| `SupportedLanguageCode`   | Type      | `'en' \| 'kn' \| 'hi'`                                                                           |
| `LanguageDescriptor`      | Interface | Language metadata (`code`, `englishName`, `nativeName`, `phase0Status`)                          |
| `SUPPORTED_LANGUAGES`     | Constant  | Readonly array defining English, Kannada (`ಕನ್ನಡ`), and Hindi (`हिन्दी`)                           |
| `ProjectPhaseId`          | Type      | `'phase-0'`                                                                                      |
| `SubsystemReadiness`      | Type      | `'ready' \| 'not-implemented'`                                                                   |
| `SubsystemStatus`         | Interface | Subsystem status descriptor (`id`, `label`, `status`, `note`)                                    |
| `PROJECT_METADATA`        | Constant  | Application name, current phase, description, and safety notice                                  |
| `PHASE0_SUBSYSTEM_STATUS` | Constant  | Honest Phase 0 readiness list (`app-shell` ready; camera, vision AI, and speech not implemented) |
| `LogLevel`                | Type      | `'debug' \| 'info' \| 'warn' \| 'error'`                                                         |
| `LogEntry`                | Interface | Structured JSON log payload (`timestamp`, `level`, `scope`, `message`, optional `context`)       |
| `AppErrorCode`            | Type      | `'UNEXPECTED_RENDER_ERROR' \| 'CONFIGURATION_ERROR' \| 'UNIMPLEMENTED_PHASE_FEATURE'`            |

### 2.2 `@visionaid/mobile` Internal Services (`apps/mobile/src/`)

| Symbol          | File                               | Description                                                                                                                      |
| --------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `ENV_CONFIG`    | `src/config/env.ts`                | Readonly environment config (`environment: 'development'`, `defaultLanguage: 'en'`, `logLevel: 'info'`, `offlineOnlyMode: true`) |
| `logger`        | `src/services/logging/logger.ts`   | Structured JSON console logger (`debug`, `info`, `warn`, `error`) gated by `ENV_CONFIG.logLevel`                                 |
| `AppError`      | `src/services/errors/AppError.ts`  | Typed error class carrying `code: AppErrorCode` and `recoverable: boolean`                                                       |
| `ErrorBoundary` | `src/components/ErrorBoundary.tsx` | Accessible React error boundary with recovery UI                                                                                 |
| `AppNavigator`  | `src/navigation/AppNavigator.tsx`  | Typed route switcher (`'Home' \| 'SystemStatus'`)                                                                                |

---

## 3. Planned Native & Runtime Interfaces (Phase 1+ — Not Implemented)

- **iOS Native Modules (Swift):** `AVFoundation` frame capture, `Core ML` / `Apple Vision` inference bridge, `Core Location` emergency coordinates, `AVSpeechSynthesizer`
- **Android Native Modules (Kotlin):** `CameraX` `ImageAnalysis`, `ONNX Runtime Mobile` / `LiteRT` inference bridge, `TextToSpeech`
- **Offline Speech Bridge:** `sherpa-onnx` multilingual ASR/TTS
