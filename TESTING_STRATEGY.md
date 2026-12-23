# Testing Strategy — VISIONAID AI

## 1. Testing Pyramid

1. **Static Analysis (Phase 0+):**
   - TypeScript `strict` mode (`tsc --noEmit`)
   - ESLint (including React, TypeScript, and accessibility rules)
   - Prettier formatting verification
2. **Unit & Contract Tests (Phase 0+):**
   - Jest tests for `packages/shared-contracts` (locales, constants, error/log contracts)
   - Jest smoke tests for `apps/mobile` (configuration, logging, error handling, accessible screen structure)
3. **Native & On-Device Integration Tests (Phase 1+):**
   - iOS XCTest / XCUITest on physical iPhone 14 (VoiceOver, AVFoundation, Core ML latency)
   - Android Instrumented Tests (TalkBack, CameraX, ONNX Runtime Mobile)
4. **Safety & Offline Verification (Phase 1+):**
   - Airplane-mode offline execution tests
   - Multilingual speech clarity tests (English, Kannada, Hindi)

---

## 2. Phase 0 Verification Scope

In Phase 0, automated verification covers:

- Workspace dependency installation
- TypeScript strict compilation
- ESLint & Prettier checks
- Jest unit and smoke tests
- Secret scan and Git hygiene checks

Native iOS and Android binary builds are **not** executed in Phase 0 on the current Windows host due to missing Xcode (requires macOS) and Android SDK/JDK 17.
