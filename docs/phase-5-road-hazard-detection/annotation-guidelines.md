# Road Hazard Annotation & Training Guidelines — VISIONAID AI (Phase 5.1)

> **Status:** Research & Architecture Specification Only (Phase 5.1).
>
> **Critical Reminder:** A small prototype dataset **does not** prove real-world accuracy or safety generalization. All phased sample targets below are **minimum engineering starting points** for pipeline verification and iterative research, never certification thresholds.

---

## 1. Bounding-Box Annotation Rules

### 1.1 General Standards

- **Tight axis-aligned boxes:** Enclose the visible hazard perimeter with minimal background margin (`≤ 2–5 px` where crisp boundaries exist).
- **Visible extent only:** Annotate only the visible portion of partially occluded hazards; do **not** mentally hallucinate hidden boundaries behind vehicles or legs.
- **No double-labeling identical regions:** Apply the single best-matching class per hazard instance (see disambiguation table below).
- **Consistent coordinate format:** Store master annotations in standard **COCO JSON** or **YOLO normalized (`cx cy w h`)** format alongside source provenance metadata (`dataset_id`, `license`, `capture_city`, `viewpoint`, `lighting`, `weather`, `sequence_id`). Never overwrite original upstream annotations.

### 1.2 Class Disambiguation Quick Reference

| Visual Situation                                        | Correct Label              | Do NOT Label As                                  |
| ------------------------------------------------------- | -------------------------- | ------------------------------------------------ |
| Cavity with broken rim on vehicular lane                | `POTHOLE`                  | `BROKEN_FOOTPATH`                                |
| Damaged/missing paving tiles on raised sidewalk         | `BROKEN_FOOTPATH`          | `POTHOLE`                                        |
| Open linear kerbside storm drain channel                | `OPEN_DRAIN`               | `UNCOVERED_MANHOLE`                              |
| Open circular/square utility shaft (missing/tilted lid) | `UNCOVERED_MANHOLE`        | `POTHOLE` (unless road collapsed with no collar) |
| Intact dark/wet cast-iron manhole cover                 | _(no box — hard negative)_ | `UNCOVERED_MANHOLE`                              |
| Flat puddle / tree shadow / black bitumen patch         | _(no box — hard negative)_ | `POTHOLE`                                        |
| Loose bricks, rubble, fallen branch on pavement         | `ROAD_DEBRIS`              | `CONSTRUCTION_OBSTACLE`                          |
| Municipal barricade, cone, tin fence, scaffolding       | `CONSTRUCTION_OBSTACLE`    | `ROAD_DEBRIS`                                    |

---

## 2. Handling Ambiguous, Occluded & Small Objects

1. **Ambiguous water-filled depressions:**
   - If broken asphalt rim edges clearly surround the water → label `POTHOLE`.
   - If smooth undamaged edges surround shallow water (flat puddle) → **do not label** (keep as hard negative).
   - If glare/murkiness prevents deciding → tag the image `ambiguous_ignore` in review metadata and **exclude** from training loss rather than forcing a noisy label.
2. **Severe occlusion (`> 70%` hidden):**
   - Skip the box unless the exposed edge itself poses an unmistakable hazard (e.g., an exposed half-open manhole rim).
3. **Tiny distant objects:**
   - Skip hazards whose bounding box is smaller than **`16×16 px`** at the target model input resolution (e.g., `416×416`), or tag as `crowd/ignore` during evaluation to prevent penalizing impossible pixel-level detection.
4. **Long continuous hazards (open drains, continuous barricades, long broken footpaths):**
   - Box the contiguous visible span up to an intact physical break (e.g., driveway slab covering a drain). Do not force arbitrary micro-boxes along an uninterrupted channel.

---

## 3. Mandatory Negative Sample Protocol

To prevent the detector from over-firing on ordinary Indian street textures (a fatal usability flaw for blind users), reserve **at least 20–30% of training and validation images** as **hard negatives** (zero hazard boxes or carefully verified background scenes) containing:

- Tree, pole, building, wire, and pedestrian **cast shadows** on dry and wet asphalt.
- **Flat rain puddles** and sky reflections on undamaged roads.
- **Flush dark repair patches**, tar seams, oil marks, and tyre skid marks.
- **Faded white/yellow zebra crossings** and lane markings.
- **Intact metal/concrete manhole covers** (dry, wet, rusty, dusty).
- **Intact flush drainage slabs and storm grates**.
- **Normal undamaged interlocking paver tiles** and **yellow tactile paving strips**.
- **Normal unpaved dirt margins** without sudden structural collapse.

---

## 4. Environmental & Viewpoint Coverage Matrix

Every collection campaign and validation split should track metadata across these axes so blind spots remain visible:

| Axis                  | Required Categories                                                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Viewpoint**         | **Pedestrian chest/eye height (primary)**, slight downward tilt (`15°–45°`), smartphone portrait (matching iPhone 14 Safari usage); dashcam data kept flagged as auxiliary domain |
| **Lighting**          | Bright harsh midday sun (strong shadows), overcast diffused daylight, golden hour/twilight, night under sodium/LED streetlights, low-light unlit lanes                            |
| **Weather / Surface** | Dry pavement, damp/wet post-rain asphalt (specular reflections), active drizzle/monsoon puddles, dusty/gravel-coated urban surfaces                                               |
| **Setting**           | Dense urban commercial (market/footpath clutter), urban residential, arterial highway shoulder, semi-urban, rural/village road                                                    |
| **Camera Motion**     | Stationary hold (baseline) + natural walking-pace sway / mild motion blur                                                                                                         |

---

## 5. Dataset Split & Leakage Prevention Discipline

**CRITICAL:** Near-duplicate video frames placed in both train and test sets inflate validation mAP drastically and hide overfitting.

1. **Sequence / Scene-Level Splitting ONLY:**
   - Assign **every frame from the same video clip, walking route, street block, or capture session** to **exactly one** split (`train`, `val`, or `test`).
   - Re-split any public dataset suspected of frame leakage (explicitly flagged for **BharatPotHole** — see [dataset-research.md](./dataset-research.md)).
2. **Target Split Ratio:**
   - **`train`:** `70%` (may incorporate verified public datasets + first-party data)
   - **`val`:** `15%` (hyperparameter tuning, threshold calibration, early stopping)
   - **`test`:** `15%` (**strictly held-out, untouched until final evaluation**; **must include pedestrian-viewpoint real Indian images and hard negatives**)
3. **Frame Subsampling:**
   - When extracting frames from walking video, sample sparsely (e.g., `1 frame per 1–2 seconds` or perceptual-hash deduplication) so visually identical frames do not dominate loss or skew metrics.
4. **Two-Pass Reporting:**
   - Always report metrics separately on:
     - **Combined public + pedestrian test split**, AND
     - **Pedestrian-only Indian held-out split** (primary indicator for VISIONAID AI).

---

## 6. Class Imbalance & Augmentation Strategy

### 6.1 Addressing Imbalance

Because `POTHOLE` dominates public datasets while `UNCOVERED_MANHOLE` and `OPEN_DRAIN` are rare:

- **Class-balanced sampling / repeat factors** for rare safety-critical classes during training.
- **Keep rare classes strictly present in `val` and `test`** before measuring convergence (do not claim support for a class with < 30–50 held-out test instances — flag it `INSUFFICIENT_EVAL_DATA`).
- **Two-stage fine-tuning:**
  1. Stage 1: Pretrain / warm-start from Apache-2.0 COCO `YOLOX` weights → optionally pretrain `POTHOLE` + Indian road textures from verified public sets.
  2. Stage 2: Fine-tune on balanced 6-class pedestrian-enriched Indian dataset with lower learning rate and strong negative sampling.

### 6.2 Safe Augmentations (vs. Unsafe)

- **Safe:** Horizontal flip, mild scale/random crop (preserving min box size), HSV brightness/contrast/saturation jitter (simulating sun/dusk), mild Gaussian blur (walking sway), mosaic/mixup **disabled in final epochs** (standard YOLOX best practice).
- **Avoid / Caution:** Heavy vertical flip (roads/drains never appear upside down on the sky), extreme colour inversion (destroys shadow vs. dark-asphalt cues).

---

## 7. Phased Minimum Data Collection Plan

> **Disclaimer:** These quantities are **minimum engineering milestones** for bootstrapping and debugging the pipeline — **they do NOT guarantee high precision, recall, or safe field operation.**

| Stage                                    | Goal                                                                    | Approximate Minimum Target (Per Class)                           | Negative Images          | Allowed Claims                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------- |
| **Stage A — Pipeline Smoke Test**        | Verify training, ONNX export, preprocessing, decoder & tests end-to-end | ~`100–200` instances/class (verified public + initial capture)   | `150+` hard negatives    | Pipeline executes; **NO accuracy claim**                                            |
| **Stage B — Prototype Research Model**   | First measurable pedestrian-domain baseline & error analysis            | ~`500–1,000` diverse instances/class across multiple scenes/days | `1,000+` hard negatives  | Baseline offline research metrics only                                              |
| **Stage C — Robust Pre-Field Candidate** | Reduce false positives across rain, night, glare & crowded footpaths    | `2,000+`+ instances/class across cities, seasons, and devices    | `2,000+`+ hard negatives | Candidate for supervised safety evaluation (still **not** certified navigation aid) |

### Annotation Quality Control (QC)

- Spot-check `100%` of `test` split annotations and `≥ 15%` of `train`/`val` annotations by a second reviewer.
- Track inter-annotator agreement (IoU `≥ 0.7` match + class agreement) on ambiguous classes (`BROKEN_FOOTPATH`, water-filled `POTHOLE`).
- Maintain a versioned dataset changelog and store checksums (SHA-256) of frozen splits **outside** Git.
