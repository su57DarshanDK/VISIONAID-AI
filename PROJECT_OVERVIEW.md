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

## 4. Current Scope & Phase Status

| Capability                                                                   | Status                                                           |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Monorepo, documentation, and architecture decisions (Phase 0)                | Implemented                                                      |
| React Native CLI + TypeScript accessible app skeleton (Phase 0)              | Implemented                                                      |
| Shared domain contracts (`shared-contracts`, Phase 0)                        | Implemented                                                      |
| Phone-first web app & iPhone Safari rear camera (Phase 1)                    | Implemented & physically tested on iPhone 14                     |
| On-device YOLOX-Nano COCO-80 object detection (Phase 2)                      | Implemented & physically tested on iPhone 14                     |
| Multilingual speech & deterministic voice commands (Phase 3)                 | Implemented (physical audio & native `kn`/`hi` review pending)   |
| Relative depth (`Depth Anything V2 Small Q8`) & spatial assoc. (Ph. 4.1–4.3) | Implemented (iPhone 14 runtime profiling pending)                |
| Metric distance calibration framework (Phase 4.4)                            | Implemented (`UNVALIDATED` — 0 physical samples collected)       |
| Indian road hazard taxonomy, dataset & architecture research (Phase 5.1)     | Research & architecture docs only (no model/runtime implemented) |
| Road hazard detection runtime, staircase detection & GPS/SOS                 | Not implemented (Phase 5.2+ / later phases)                      |
