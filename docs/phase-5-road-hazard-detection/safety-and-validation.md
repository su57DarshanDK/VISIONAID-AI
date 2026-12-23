# Safety, Failure Modes & Validation Protocol — VISIONAID AI (Phase 5.1)

> **MANDATORY SAFETY STATEMENT:**
>
> VISIONAID AI is an **assistive research prototype**, **not** a certified medical device, primary mobility aid, or autonomous navigation system. **A white cane, guide dog, and/or trained human assistance remain mandatory.**

---

## 1. Non-Negotiable Safety Boundaries

Every future UI screen, developer panel, test report, and voice prompt must obey these five rules:

1. **Bounding box ≠ confirmed walking-path obstacle.** A pothole visible in the far lane or off to the side of the camera frame may sit entirely outside the user's actual step trajectory.
2. **Undetected ≠ safe path.** Missing detections (false negatives) happen routinely due to rain, shadow, darkness, occlusion, or out-of-distribution textures. **Never speak or display "path clear" or "safe to walk".**
3. **Relative depth ≠ meters.** Existing Depth Anything V2 Small Q8 outputs affine-invariant `relative-inverse` values only — never present raw or normalized relative values as metric distance.
4. **No metric distance warnings until physically validated.** Calibration remains `UNVALIDATED` (0 physical ground-truth samples collected). Distance alerts are gated behind a `VALIDATED` camera-matched profile (Phase 4.4) with documented error bands.
5. **No directional steering commands.** Do not instruct users to "step left" or "move right" from a single monocular hazard bounding box without verified 3D scene clearance (avoid steering a user into traffic or an undetected open drain).

---

## 2. Comprehensive Failure-Mode Analysis

| Failure Mode                          | Trigger Conditions                                                                                                      | User Safety Impact                                             | Planned Mitigation                                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **False Positive (FP)**               | Cast shadows, wet puddles, bitumen patches, intact dark manhole lids, zebra stripes, normal paving textures             | Alert fatigue, user distrust, muting of real warnings          | Hard-negative training (`20–30%`), per-class threshold tuning, temporal persistence (`N` consecutive frames), conservative wording (`"possible ..."`) |
| **False Negative (FN)**               | Small/distant hazards, faded edges, flooded drains/manholes, low-contrast grey rubble on grey road, rare class scarcity | **Critical:** User encounters unwarned drop-off or trip hazard | Recall-oriented eval on `OPEN_DRAIN` / `UNCOVERED_MANHOLE`, pedestrian-height data collection, mandatory white-cane disclaimer                        |
| **Water / Monsoon Reflections**       | Rain-filled potholes, submerged open drains, sky glare on damp asphalt                                                  | Visual cues erase depth rims; high FN & FP simultaneously      | Include monsoon/wet-road subset in validation & track wet vs. dry metrics separately                                                                  |
| **Shadows & Harsh Sunlight**          | Midday trees, poles, overhead metro decks, sharp kerb shadows                                                           | Strong luminance edges mimic cavities/openings                 | Heavy shadow hard-negatives; report bright-sun vs. overcast precision separately                                                                      |
| **Low Light / Night**                 | Unlit Indian lanes, headlight glare, sodium streetlight colour cast                                                     | High sensor noise, washed-out textures, severe FN spike        | Dedicated twilight/night test subset; warn UI if scene luminance drops below reliable operating range                                                 |
| **Occlusion**                         | Passing pedestrians, parked two-wheelers, overhanging bags, weeds inside drains                                         | Partial boxes or suddenly appearing close-range hazards        | Label partially occluded examples honestly; avoid long-latency smoothing that delays sudden reveal                                                    |
| **Camera Motion & Blur**              | Natural walking sway, hand tremor, rolling-shutter distortion on fast turns                                             | Blurred rims degrade confidence & shift box coordinates        | Mild blur augmentation; drop blurred/interrupted frames cleanly; test during real walking-pace video                                                  |
| **Partial Visibility & Out-of-FOV**   | Smartphone held too high (skies/buildings) or tilted sideways; immediate feet outside lower FOV                         | Blind spot directly at the user's next step                    | Document camera pitch guidance during future user onboarding; never claim underfoot coverage                                                          |
| **Overlapping Audio / Alert Fatigue** | Multiple detections firing every frame in cluttered Indian markets                                                      | Cognitive overload masking traffic sounds (huge outdoor risk!) | Strict cooldowns, grouping, non-overlapping Phase 3 queue, mute toggle, short concise utterances                                                      |
| **Browser / Thermal Failure**         | Concurrent COCO + Depth + Hazard WASM exhausting iPhone 14 Safari RAM or throttling CPU                                 | Tab crash, frozen preview, silent failure of alerts            | Explicit `ERROR`/`UNAVAILABLE` UI states, serialized execution, memory profiling, graceful fallback to COCO+camera                                    |

---

## 3. Three-Tier Performance Benchmarking Protocol

> **Zero fabricated metrics:** Every cell requiring measurement is marked **TBD (Not Yet Measured)** until executed and logged with exact date, hardware, commit hash, and model SHA-256.

### Tier A — Windows RTX 4060 Laptop GPU (Training & Offline Evaluation)

- **Hardware:** Windows 11, AMD Ryzen 7 7435HS, 24 GB RAM, NVIDIA RTX 4060 Laptop GPU (8 GB VRAM).
- **Metrics to record:** Training epoch time, peak VRAM, validation/test `AP@0.5`, `AP@0.5:0.95`, per-class **Precision / Recall / F1**, hard-negative FP rate per 100 negative frames, **wet vs. dry** & **day vs. night** breakdown, FP32 vs. Q8 accuracy delta.
- **Status:** TBD — blocked until Phase 5.2–5.4 dataset and trained weights exist.

### Tier B — Windows Desktop Browser / Node.js WASM

- **Runtime:** `onnxruntime-web@1.20.1` single-threaded WASM (`numThreads=1`, `proxy=false`).
- **Metrics to record:** Model file size (bytes), SHA-256, init/session load time (ms), preprocess time (ms), inference time (median / p95 ms), postprocess time (ms), FP32 vs. Q8 speed comparison, memory delta.
- **Status:** TBD — strictly for regression and relative comparison, **never** reported as iPhone speed.

### Tier C — Physical iPhone 14 Safari (HTTPS LAN Prototype)

- **Device:** Physical iPhone 14, iOS Safari (record exact iOS version), rear camera.
- **Test scenarios (run separately AND concurrently):**
  1. Hazard model **solo** (+ live camera).
  2. Hazard model **+ YOLOX-COCO**.
  3. Hazard model **+ YOLOX-COCO + Depth Anything V2 Small Q8** (full stack stress test).
- **Metrics to record:** Cold/warm load time, median & p95 inference latency, achieved FPS, UI responsiveness during touch/tab switch, Safari background/foreground pause/resume recovery, tab crash/reload occurrences during **10-minute continuous run**, subjective device warmth/thermal throttling, battery drain over test window.
- **Status:** TBD — physical device validation required before claiming mobile viability.

---

## 4. Field Evaluation Safety Protocol (Future Phase 5.6+)

When physical outdoor testing begins in later phases:

- Conduct **all** early outdoor testing with a **sighted safety spotter** accompanying the tester.
- Test on **closed/low-traffic walkways** before busy urban footpaths.
- **Never** evaluate blindfolded reliance on an unvalidated research prototype near active traffic, open drains, or uncovered manholes.
- Record **actual physical conditions** (weather, time of day, city, surface type, iOS version, camera mount/pitch) alongside logs — **no raw video of bystanders uploaded or committed**.
