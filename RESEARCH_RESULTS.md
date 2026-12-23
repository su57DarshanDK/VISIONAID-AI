# Research Results — VISIONAID AI

**Phase:** Phase 0 — Project Foundation and Engineering Setup

**Status:** No AI, computer vision, depth, or speech experiments have been executed yet.

---

## 1. Phase 0 Scope Note

This document strictly separates **verified Phase 0 measurements** from **future Phase 1+ experiments**.

**No fabricated or simulated AI/CV/speech benchmark results are reported here.**

---

## 2. Verified Phase 0 Measurements

### 2.1 Development Workstation Hardware Capacity (Inspected 2026-12-23)

| Metric     | Measured Value                                                          | Verification Source                              |
| ---------- | ----------------------------------------------------------------------- | ------------------------------------------------ |
| CPU        | AMD Ryzen 7 7435HS (8 cores / 16 threads)                               | `Win32_Processor`                                |
| System RAM | 23.69 GB total / 11.70 GB free at inspection                            | `Win32_ComputerSystem` / `Win32_OperatingSystem` |
| GPU        | NVIDIA GeForce RTX 4060 Laptop GPU (Driver `616.56`)                    | `nvidia-smi` / `dxdiag`                          |
| GPU Memory | 7956 MB dedicated (`8188 MiB` total, `6957 MiB` free) + 12130 MB shared | `dxdiag` / `nvidia-smi`                          |

### 2.2 Phase 0 Software Engineering Verification

| Check                                          | Result                                 | Scope                                             |
| ---------------------------------------------- | -------------------------------------- | ------------------------------------------------- |
| TypeScript Strict Compilation (`tsc --noEmit`) | **PASS** (`exit=0`)                    | `apps/mobile` + `packages/shared-contracts`       |
| ESLint (`npm run lint`)                        | **PASS** (`exit=0`)                    | All TS/TSX/JS/MJS files                           |
| Prettier (`npm run format:check`)              | **PASS** (`exit=0`)                    | All tracked workspace files                       |
| Jest Unit & Smoke Tests (`npm test`)           | **PASS** (`exit=0`, 2 suites, 5 tests) | `contracts.test.ts` (3), `App.smoke.test.tsx` (2) |

---

## 3. Planned Research & Evaluation Experiments (Phase 1+ — Not Yet Executed)

- **On-Device Inference Latency & Thermal Profiling:** Measure ms/frame, memory footprint, and battery/thermal impact on **iPhone 14** (Core ML / Apple Vision) and Android (ONNX Runtime Mobile / LiteRT).
- **Detection & Hazard Accuracy:** Evaluate precision, recall, and false-negative rate on staircases, road hazards, and obstacles.
- **Approximate Distance Error Bands:** Measure relative error across near (0–2 m), mid (2–5 m), and far (5+ m) bands.
- **Multilingual Speech Clarity & Latency:** Evaluate `sherpa-onnx` and native TTS latency/intelligibility in English (`en`), Kannada (`kn`), and Hindi (`hi`).
- **Accessibility & Cognitive Load:** Evaluate VoiceOver / TalkBack ergonomics and warning prioritization with blind/low-vision testing protocols.
