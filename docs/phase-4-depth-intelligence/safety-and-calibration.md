# Safety & Distance Calibration — VISIONAID AI (Phase 4.1)

**Status:** Research & Safety Specification

---

## 1. Fundamental Distinctions

| Term                         | Meaning                                                                                        | Can Monocular Depth Guarantee It?                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Relative Depth**           | Ordering of pixels (which region is closer or farther than another inside one frame)           | **Generally yes** (subject to lighting, textureless surfaces, glass, motion blur)                                           |
| **Metric Distance**          | Absolute physical distance in meters (`m`)                                                     | **No** for relative models (scale/shift ambiguity); **approximate only** for metric models without scene/camera calibration |
| **Calibrated Distance**      | Metric estimate mapped via camera-specific calibration against known ground-truth measurements | **Approximate with quantified error bands** — valid only within calibrated conditions                                       |
| **Confidence / Uncertainty** | Bounded estimate of measurement reliability (valid pixels, IQR spread, staleness)              | Must always be computed and surfaced alongside any distance output                                                          |

---

## 2. Why Monocular Relative Depth Cannot Directly Speak "Meters"

A single RGB smartphone camera suffers from **scale ambiguity**: a small object close to the lens and a large object far away can project onto identical pixels. Relative depth models (such as Depth Anything V2 Relative Small and MiDaS) output affine-invariant inverse depth `(a * (1 / z) + b)` where `a` and `b` vary per frame.

Treating raw model outputs as meters would create **dangerous false precision** for blind and visually impaired users.

---

## 3. Calibration Requirements for Approximate Metric Distance

Before any metric value is exposed to users (even labeled "approximate"), the project must establish:

1. **Known Camera Metadata:** Verify iPhone 14 rear camera focal length / FOV and digital zoom state (reject zoom changes that invalidate calibration).
2. **Ground-Truth Reference Measurements:** Capture controlled test pairs at known tape-measured distances (e.g., `0.5 m`, `1.0 m`, `2.0 m`, `3.0 m`, `5.0 m`) for indoor and outdoor scenes.
3. **Affine / Scale Fitting & Error Quantification:** Fit scale/shift parameters on a calibration set and report actual MAE / AbsRel error bands on held-out scenes (never invent accuracy numbers).
4. **Domain Matching:** Validate separately for indoor corridors vs. outdoor streets, daylight vs. low light, and wet/reflective surfaces.
5. **Conservative Communication:** Prefer **relative distance bands** (e.g., _very close / near / mid / far_) with uncertainty disclosure only after empirical validation — never falsely claim exact centimeters.

---

## 4. Non-Negotiable Safety Limitations

1. **Never claim a walking path is safe** based on monocular depth or object detection.
2. **Known Failure Modes:** Glass doors/windows, mirrors, shiny wet floors, pitch darkness, motion blur, thin poles/wires, overhangs, and drop-offs (open drains, stairs downward).
3. **Assistive Only:** VISIONAID AI remains an experimental research prototype and does **not** replace a white cane, guide dog, or orientation and mobility training.
4. **Privacy Preservation:** All depth processing remains strictly on-device; camera frames are never recorded or uploaded.
5. **Phase 4.3 Association Boundaries:** Object-level `relativeDepthMedian` and `relativeDepthIqr` values are sampled over the central 60% unpadded ROI of each detection box using `validMask` filtering. `depthConfidence` measures sampling consistency and timestamp freshness only — **never** physical metric distance accuracy. Stale (`>2500 ms`) or timestamp-mismatched (`>1500 ms`) pairs suppress numeric depth values (`null`).
6. **Phase 4.4 Metric Calibration Boundaries:** The calibration framework remains **`UNVALIDATED CALIBRATION`** until backed by held-out physical iPhone 14 ground-truth data (`>= 10` non-leaking validation samples). Metric estimates refuse extrapolation, reject stale/low-quality/mismatched camera inputs, and are **not** connected to spoken safety warnings. See [calibration-methodology.md](calibration-methodology.md) and [calibration-experiments.md](calibration-experiments.md).
