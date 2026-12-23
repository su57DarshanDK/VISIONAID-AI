# Project Overview — VISIONAID AI

## 1. Mission & Problem Statement

Blind and visually impaired individuals navigating indoor and outdoor environments face hazards that simple object-labelers fail to address: staircases, road obstacles, moving vehicles, curbs, and spatial layout changes. VISIONAID AI aims to provide **real-time, context-aware environmental understanding** on a standard smartphone, prioritizing **timely, concise, and actionable voice communication** over noisy raw detections.

## 2. Target Platforms & Languages

- **Platforms:** iOS (initial testing device: **iPhone 14**) and Android
- **Supported Languages:** English (`en`), Kannada (`kn`), Hindi (`hi`)
- **Operating Mode:** Offline-first on-device perception and safety alerts; optional cloud reasoning only when explicitly authorized in future phases.

## 3. Core Capabilities (Full Roadmap)

1. On-device computer vision and real-time environmental understanding
2. Object detection, road hazard detection, and staircase detection
3. Approximate distance estimation and spatial intelligence
4. Real-time voice warnings with priority scheduling
5. Conversational AI agent with local intent routing and safety authorization
6. Multilingual speech (ASR/TTS) in English, Kannada, and Hindi
7. GPS and emergency assistance

## 4. Phase 0 Scope & Status

| Capability                                                     | Phase 0 Status                |
| -------------------------------------------------------------- | ----------------------------- |
| Monorepo, documentation, and architecture decisions            | Implemented                   |
| React Native CLI + TypeScript accessible app skeleton          | Implemented                   |
| Shared domain contracts (`shared-contracts`)                   | Implemented                   |
| TypeScript strict mode, ESLint, Prettier, Jest smoke tests, CI | Implemented                   |
| Live camera capture (`AVFoundation` / `CameraX`)               | Not implemented (Phase 1+)    |
| Object, hazard, staircase detection & distance estimation      | Not implemented (Phase 1+)    |
| Offline speech (`sherpa-onnx` / native TTS) & agent runtime    | Not implemented (Later phase) |
