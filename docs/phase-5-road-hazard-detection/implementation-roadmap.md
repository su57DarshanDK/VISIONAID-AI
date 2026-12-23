# Indian Road Hazard Detection Roadmap — VISIONAID AI (Phase 5.1 → 6+)

> **Status:** Phase 5.1 (**Research & Architecture Only**) is complete upon commit of this documentation suite. **Phase 5.2 has NOT started.** Do not begin dataset downloads, model training, or runtime code changes without explicit project-owner authorization.

---

## 1. Phase Breakdown

| Phase         | Title                                         | Key Deliverables                                                                                                                                                                                                                               | Exit Gate                                                                                        | Status                        |
| ------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------- |
| **Phase 5.1** | Dataset Research & Detection Architecture     | 7 docs under `docs/phase-5-road-hazard-detection/`, codebase audit, taxonomy, dataset/license research, model evaluation, safety protocol                                                                                                      | Repo checks pass, clean docs commit pushed to `origin/main`                                      | **Complete (this milestone)** |
| **Phase 5.2** | Portal Verification & Dataset Acquisition     | Direct portal license/count verification; small consented first-party pedestrian capture campaign covering all 6 classes + hard negatives; SHA-256 dataset manifest (stored **outside Git**)                                                   | Every source license documented verbatim; scene-disjoint `train`/`val`/`test` split plan frozen  | Not started                   |
| **Phase 5.3** | Annotation, Hard-Negative Curation & QC       | Annotated dataset per [annotation-guidelines.md](./annotation-guidelines.md); second-reviewer QC on `100%` of `test` & `≥15%` of `train`/`val`; sequence-level leakage audit                                                                   | Zero frame leakage verified; class counts & gaps documented honestly                             | Not started                   |
| **Phase 5.4** | RTX 4060 Training, Evaluation & ONNX Export   | Isolated Python training env; fine-tune **YOLOX-Tiny** (primary) & **YOLOX-Nano** (fallback); ablation (`416×416` vs. `320×320`, FP32 vs. Q8); per-class metrics + wet/night/shadow breakdown; export verified ONNX + `models/manifests/` JSON | Honest held-out test metrics logged; FP32 vs. Q8 delta acceptable; zero AGPL dependencies        | Not started                   |
| **Phase 5.5** | Web Runtime Integration & Automated Tests     | Implement `apps/web/src/services/hazards/` (5 modules); serialize with Phase 2/4.2 on shared `<video>`; optional Phase 4.3 spatial wiring; unit/UI tests (mocked ONNX); developer debug overlay (voice alerts remain **off/gated**)            | `typecheck`, `lint`, `format:check`, `test`, `build:web`, `secret-scan` green                    | Not started                   |
| **Phase 5.6** | Physical iPhone 14 Safari & Safety Validation | Tier C benchmarks (solo + full-stack concurrency, 10-min thermal/RAM stability, background/foreground, interruption); supervised outdoor daylight/shadow/puddle spotter trials; threshold tuning                                               | Physical iPhone evidence recorded; decision to enable or keep gated any qualitative voice alerts | Not started                   |
| **Phase 6+**  | Native Mobile (`apps/mobile`) & Core ML       | Export validated model(s) to **Core ML `FP16`** (Apple Neural Engine) / NNAPI; evaluate unified multi-task detector; physical metric distance calibration (Phase 4.4 completion)                                                               | Native iOS/Android prototype evaluation                                                          | Future                        |

---

## 2. Unverified Assumptions & Open Questions (Must Resolve in Phase 5.2+)

| Item                                                                                                       | Current Status                                          | Action Required                                                                                               |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **RDD2022 India subset exact image count** (`7,706` vs. `9,665`) & exact Figshare license text             | External mirrors disagree                               | Inspect https://doi.org/10.6084/m9.figshare.21431547 directly; verify `CC BY-SA 4.0` ShareAlike compatibility |
| **BharatPotHole** license & train/test frame leakage                                                       | Unverified license; leakage flagged by third-party repo | Inspect Kaggle card & GitHub repo; **re-split strictly by video sequence** if used                            |
| **IDD (IIIT Hyderabad)** portal license terms                                                              | Portal registration gate                                | Read exact terms inside https://idd.insaan.iiit.ac.in/ before downloading                                     |
| **QR4Change (Pune, Mendeley Data)** exact DOI, license, sub-source rights & bbox vs. classification format | Needs direct portal verification                        | Inspect Mendeley Data item directly before reuse                                                              |
| **Drainage Dataset (Chennai, Zenodo)** image count, resolution & bbox vs. classification labels            | License verified (`CC BY 4.0`); contents unverified     | Inspect https://doi.org/10.5281/zenodo.14289877 archive                                                       |
| **`jaygala24` / `kHarshit` bundled image licensing**                                                       | Repo code is MIT; bundled image provenance unverified   | Check README/credits before mixing into training                                                              |
| **YOLOX-Tiny + COCO + Depth concurrent Safari RAM/thermal viability**                                      | Unmeasured                                              | Benchmark empirically in Phase 5.6; keep `YOLOX-Nano` fallback ready                                          |
| **Inner `60%` ROI vs. ground-rim sampling** for recessed hazards (`POTHOLE`, `OPEN_DRAIN`)                 | Hypothesis only                                         | Compare both sampling strategies in Phase 5.4/5.5                                                             |
| **Physical metric calibration** (Phase 4.4)                                                                | `UNVALIDATED` (0 samples)                               | Collect ground-truth samples separately before any metric warning                                             |
| **Draft `kn`/`hi` speech phrases** (Phase 3)                                                               | Pending native-speaker review                           | Review before activating any hazard voice templates                                                           |

---

## 3. Prerequisites to Authorize Phase 5.2

Before starting Phase 5.2, the project owner should confirm:

1. Acceptance of the 6-class taxonomy and explicit out-of-scope deferrals (staircases, overhead obstacles, puddles, speed breakers).
2. Acceptable licensing policy (e.g., whether `CC BY-SA 4.0` ShareAlike datasets like RDD2022 are permitted alongside Apache-2.0 code for research-only training, while **excluding AGPL-3.0 YOLOv8**).
3. Plan and privacy approval for first-party Indian pedestrian smartphone data collection (to close the severe `OPEN_DRAIN`, `UNCOVERED_MANHOLE`, `BROKEN_FOOTPATH`, `ROAD_DEBRIS`, and `CONSTRUCTION_OBSTACLE` viewpoint gaps).
4. Dedicated local (non-Git) storage path on the Windows laptop for raw datasets, extracted frames, Python virtualenv, and training checkpoints.
