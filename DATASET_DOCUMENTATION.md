# Dataset Documentation — VISIONAID AI

**Phase:** Phase 0 — Project Foundation and Engineering Setup

**Acquired Datasets:** **None** (0 datasets downloaded, stored, or processed in Phase 0)

---

## 1. Phase 0 Dataset Status

No datasets have been acquired, downloaded, or included in the repository during Phase 0.

The `datasets/` directory is excluded in [.gitignore](.gitignore) to prevent accidental commits of large media or third-party datasets.

---

## 2. Planned Dataset Categories (Phase 1+ — Not Yet Acquired)

| Category                                   | Purpose                                                            | Key Requirements                                            | Status                |
| ------------------------------------------ | ------------------------------------------------------------------ | ----------------------------------------------------------- | --------------------- |
| **General Indoor & Outdoor Objects**       | Baseline obstacle and obstacle-avoidance detection                 | Diverse lighting, occlusion, and smartphone camera angles   | Planned (Phase 1+)    |
| **Road & Pedestrian Hazards**              | Vehicles, curbs, crosswalks, barriers, and uneven surfaces         | Day/night, glare, motion blur, and regional road conditions | Planned (Phase 1+)    |
| **Staircases & Elevation Changes**         | Ascending/descending stairs, handrails, and drop-offs              | First-person chest/hand-height smartphone viewpoints        | Planned (Phase 1+)    |
| **Depth & Distance Calibration**           | Evaluating approximate distance band accuracy                      | Paired RGB + depth ground truth for relative error analysis | Planned (Phase 1+)    |
| **Multilingual Speech (`en`, `kn`, `hi`)** | Evaluating offline ASR/TTS intelligibility and wake/intent phrases | English, Kannada, and Hindi accents and noisy outdoor audio | Planned (Later Phase) |

---

## 3. Licensing, Privacy, and Evaluation Governance

1. **License Verification:** Before acquiring any public dataset, its license (e.g., CC BY 4.0, MIT, Apache-2.0, research-only restrictions) must be verified and recorded before use.
2. **Privacy & Consent:** Any custom-collected street or indoor video must follow local privacy laws and strip/anonymize identifiable faces or license plates where required.
3. **Leakage Prevention:** Training, validation, and test splits must be separated by scene/location/session to prevent frame-level data leakage.
4. **No Fabricated Benchmarks:** Dataset metrics will only be reported after actual acquisition and reproducible evaluation runs.
