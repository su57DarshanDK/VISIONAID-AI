# VISIONAID AI

> _"Don't just detect what the camera sees. Understand the environment, recognize potential hazards and communicate useful information at the right time."_

VISIONAID AI is a research-level, offline-first smartphone assistive vision system designed for blind and visually impaired users on **iOS** (initial target device: iPhone 14) and **Android**, with multilingual support for **English**, **Kannada**, and **Hindi**.

**Current Status:** **Phase 5.2 — Indian Road Hazard Dataset Preparation & Annotation Pipeline** (`ai-engine/road_hazard_dataset/` tooling, `data/road-hazards/manifests/source_registry.json`, privacy/QC/splitting/YOLOX-export pipeline and tests implemented; zero real datasets or hazard models committed or trained yet). Earlier phases committed on `main`: Phase 0 foundation, Phase 1 mobile web & iPhone camera, Phase 2 YOLOX-Nano COCO-80 detection, Phase 3 speech & voice commands, Phase 4.1–4.4 depth/spatial/unvalidated calibration, and Phase 5.1 hazard research & architecture.

---

## Key Objectives

- **On-Device Computer Vision & Spatial Intelligence:** Real-time environmental understanding, object detection, road hazard detection, staircase detection, and approximate distance estimation.
- **Offline-First Reliability:** Core perception and safety warnings execute locally without requiring internet connectivity.
- **Accessible Multilingual Voice Interface:** Real-time voice warnings and conversational AI assistance in English, Kannada, and Hindi.
- **Safety & Privacy by Design:** Camera frames and location data remain on-device by default, with clear safety boundaries and emergency/GPS assistance planned for later phases.

---

## Repository Structure

```text
VISIONAID-AI/
├── apps/
│   ├── mobile/                 # React Native CLI + TypeScript mobile application
│   └── web/                    # Phone-first React + Vite + Tailwind web app (Phase 1)
├── packages/
│   └── shared-contracts/       # Shared TypeScript domain contracts & schemas
├── ai-engine/                  # Future Python/ONNX vision & spatial pipelines (Phase 1+)
│   ├── detection/
│   ├── tracking/
│   ├── depth/
│   └── spatial-intelligence/
├── agent/                      # Future local intent router & safety layer
├── speech/                     # Future offline ASR/TTS & multilingual speech
├── models/
│   └── manifests/              # Model metadata manifests (no binary weights)
├── research/                   # Literature notes & evaluation protocols
├── docs/                       # Architecture, environment, testing & phase reports
│   └── phases/
├── scripts/                    # Developer & repository hygiene scripts
└── .github/
    └── workflows/              # CI static checks
```

---

## Quick Start (Phase 0)

Prerequisites: **Node.js `>= 22`** (verified on `v24.15.0`) and **npm `>= 10`**.

```powershell
# Install workspace dependencies
npm install

# Run TypeScript type checking across workspaces
npm run typecheck

# Run ESLint and Prettier checks
npm run lint
npm run format:check

# Run automated unit/smoke tests
npm test
```

See [DEVELOPMENT_SETUP.md](DEVELOPMENT_SETUP.md) for full host requirements, Android SDK setup notes, and iOS macOS/Xcode limitations.

---

## Documentation Index

- [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) — Vision, scope, target users, and phase roadmap
- [ARCHITECTURE.md](ARCHITECTURE.md) — System architecture and subsystem boundaries
- [docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md) — Framework evaluation & backend deferral decision
- [TECH_STACK.md](TECH_STACK.md) — Approved technology stack and Phase 0 dependency inventory
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — API status and implemented Phase 0 internal TypeScript contracts
- [AI_MODEL_DOCUMENTATION.md](AI_MODEL_DOCUMENTATION.md) — Model status (none in Phase 0) and planned Phase 1+ models
- [DATASET_DOCUMENTATION.md](DATASET_DOCUMENTATION.md) — Dataset status (none in Phase 0) and acquisition/licensing rules
- [RESEARCH_RESULTS.md](RESEARCH_RESULTS.md) — Verified Phase 0 measurements and future experiment plan
- [DEVELOPMENT_SETUP.md](DEVELOPMENT_SETUP.md) — Host environment setup and commands
- [docs/PHASE0_ENVIRONMENT_REPORT.md](docs/PHASE0_ENVIRONMENT_REPORT.md) — Verified Phase 0 Windows host diagnostics
- [SAFETY_AND_PRIVACY.md](SAFETY_AND_PRIVACY.md) — Safety limitations, privacy guarantees, and assistive boundaries
- [TESTING_STRATEGY.md](TESTING_STRATEGY.md) — Testing pyramid, accessibility verification, and Phase 0 checks
- [CHANGELOG.md](CHANGELOG.md) — Project change history
- [docs/phases/PHASE_00.md](docs/phases/PHASE_00.md) — Phase 0 completion report
- [docs/phase-4-depth-intelligence/implementation-roadmap.md](docs/phase-4-depth-intelligence/implementation-roadmap.md) — Phase 4 depth, spatial & calibration documentation
- [docs/phase-5-road-hazard-detection/implementation-roadmap.md](docs/phase-5-road-hazard-detection/implementation-roadmap.md) — Phase 5.1 Indian road hazard taxonomy, datasets, model evaluation & architecture
