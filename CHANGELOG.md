# Changelog

All notable changes to VISIONAID AI will be documented in this file.

## [0.2.0-phase1] - 2026-12-23

### Added

- Created `apps/web` (`@visionaid/web`) using React 18, TypeScript (strict mode), Vite 6, Tailwind CSS 3, and Lucide React.
- Implemented `BrowserCameraService` (`navigator.mediaDevices.getUserMedia`) with rear-camera preference, explicit 7-state lifecycle, permission/error handling, interruption recovery, and safe track cleanup.
- Implemented mobile-first accessible UI (`Assistance`, `Camera`, `Settings`, `System Status`) with `en`, `kn`, and `hi` translations and mandatory prototype safety notice.
- Added `scripts/setup-https-dev.ps1` (`mkcert`) and Vite `0.0.0.0:5173` HTTPS configuration for iPhone Safari testing.
- Added Vitest + React Testing Library automated tests for `BrowserCameraService` and `App`.
- Added Phase 1 documentation (`apps/web/README.md`, `docs/WEB_DEVELOPMENT_SETUP.md`, `docs/IPHONE_CAMERA_TESTING.md`, `docs/phases/PHASE_01.md`).

## [0.1.0-phase0] - 2026-12-23

### Added

- Initialized Git repository on `main` and configured remote `origin` (`https://github.com/su57DarshanDK/VISIONAID-AI.git`).
- Added Phase 0 environment inspection report (`docs/PHASE0_ENVIRONMENT_REPORT.md`).
- Added architecture decision record (`docs/ARCHITECTURE_DECISIONS.md`) selecting React Native CLI + TypeScript and deferring backend creation.
- Established monorepo structure (`apps/mobile`, `packages/shared-contracts`, `ai-engine`, `agent`, `speech`, `models/manifests`, `research`, `docs`, `scripts`, `.github/workflows`).
- Created root project documentation (`README.md`, `PROJECT_OVERVIEW.md`, `ARCHITECTURE.md`, `DEVELOPMENT_SETUP.md`, `TECH_STACK.md`, `SAFETY_AND_PRIVACY.md`, `TESTING_STRATEGY.md`).
- Scaffolded `packages/shared-contracts` and `apps/mobile` TypeScript application skeleton with accessible home screen, navigation, config, logging, error handling, and smoke tests.
- Configured TypeScript strict mode, ESLint, Prettier, Jest, and GitHub Actions CI workflow.
- Completed Phase 0 final audit: added `API_DOCUMENTATION.md`, `AI_MODEL_DOCUMENTATION.md`, `DATASET_DOCUMENTATION.md`, `RESEARCH_RESULTS.md`, and verified dependency/license inventory in `TECH_STACK.md`.
