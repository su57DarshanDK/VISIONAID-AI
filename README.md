# VISIONAID AI

> _"Don't just detect what the camera sees. Understand the environment, recognize potential hazards and communicate useful information at the right time."_

VISIONAID AI is a research-level, offline-first smartphone assistive vision system designed for blind and visually impaired users on **iOS** (initial target device: iPhone 14) and **Android**, with multilingual support for **English**, **Kannada**, and **Hindi**.

**Current Status:** **Phase 1 — Phone-First Mobile Web Foundation and iPhone Camera** (`apps/web` added alongside the Phase 0 React Native foundation `apps/mobile`; no object detection, distance estimation, or AI inference implemented yet).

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
