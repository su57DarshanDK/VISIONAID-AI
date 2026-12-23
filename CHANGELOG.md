# Changelog

All notable changes to VISIONAID AI will be documented in this file.

## [0.5.2-phase5] - 2026-12-23

### Added (Dataset Preparation Pipeline — No Real Data Committed)

- Created Git-ignored local dataset workspace `data/road-hazards/` with tracked `data/road-hazards/README.md` and `data/road-hazards/manifests/source_registry.json`.
- Updated `.gitignore` to exclude raw/processed road-hazard images, annotations, splits, generated reports, and YOLOX training exports.
- Built Python 3.12 dataset pipeline under `ai-engine/road_hazard_dataset/` (`registry.py`, `ingestion.py`, `privacy.py`, `annotations.py`, `splitting.py`, `reporting.py`, `yolox_export.py`, `cli.py`) with deterministic `pytest` suite (`10` tests).
- Added Phase 5.2 documentation: `dataset-preparation.md`, `annotation-workflow.md`, `dataset-quality-control.md`, `privacy-and-consent.md`, and updated `implementation-roadmap.md` and `README.md`.

## [0.5.1-phase5] - 2026-12-23

### Added (Research & Architecture Only)

- Completed Phase 5.1 Indian pedestrian road hazard dataset research and detection architecture under `docs/phase-5-road-hazard-detection/`:
  - `hazard-taxonomy.md` (6 classes: `POTHOLE`, `OPEN_DRAIN`, `UNCOVERED_MANHOLE`, `BROKEN_FOOTPATH`, `ROAD_DEBRIS`, `CONSTRUCTION_OBSTACLE`)
  - `dataset-research.md` (source URLs, license verification status, and Indian pedestrian-viewpoint gap analysis)
  - `model-evaluation.md` (YOLOX-Nano/Tiny, YOLOv8, YOLO-NAS, SSD MobileNet comparison; Apache-2.0 recommendation)
  - `annotation-guidelines.md` (disambiguation, hard-negatives, sequence-level split & leakage prevention)
  - `detection-architecture.md` (audit of Phase 2–4.4 + proposed `services/hazards/` contracts; no runtime code created)
  - `safety-and-validation.md` (failure modes, strict safety boundaries, 3-tier benchmarking protocol)
  - `implementation-roadmap.md` (phased Phase 5.2+ plan, open verification items, prerequisites)
- Updated `README.md` and `PROJECT_OVERVIEW.md` status summaries to reflect Phases 0–5.1 accurately.

> Earlier milestones (Phase 2 YOLOX-Nano `e02c739`, Phase 3 Voice `f419442`, Phase 4.1–4.4 Depth/Spatial/Calibration `f259585`, `2372bd2`, `0f4be69`, `d226b50`) are recorded in Git history.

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
