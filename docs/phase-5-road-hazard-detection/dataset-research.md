# Indian Road Hazard Dataset Research — VISIONAID AI (Phase 5.1)

> **Status:** Research & Architecture Specification Only (Phase 5.1).
>
> **Repository Hygiene:** **No dataset files have been downloaded or committed to this repository.** All licensing and portal metadata marked **"Needs direct portal verification"** must be verified directly on the original host portal before downloading or training in Phase 5.2+.

---

## 1. Evaluation Rules

1. **Publicly downloadable ≠ freely reusable.** Every dataset requires inspecting the exact upstream license page, citation requirements, and terms of use (commercial vs. research-only, ShareAlike obligations, redistribution rules).
2. **Never fabricate dataset sizes or licenses.** Where search summaries disagree or omit exact terms (e.g., split-version differences or portal-gated licenses), the discrepancy is documented explicitly rather than guessing.
3. **Track viewpoint bias.** Most public Indian road-damage datasets use **vehicle-mounted dashcams or car windshields**, which differ substantially from **pedestrian eye/chest-level smartphone viewpoints** along footpaths and kerbsides.

---

## 2. Candidate Public Dataset Comparison

| Dataset Name                                                          | Original Source / URL                                                                                           | Publisher / Institution                              | Geographic Coverage                                      | Image Count                                                                           | Annotation Format                                     | Supported Classes (Mapped to Taxonomy)                                                                        | License / Restrictions                                                                                                 | Download Availability                                         |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **RDD2022 (India subset)**                                            | https://doi.org/10.6084/m9.figshare.21431547 · https://github.com/sekilab/RoadDamageDetector                    | Univ. of Tokyo (CRDDC'2022 / Sekimoto Lab)           | India (Delhi, Gurugram, Haryana) + 5 other countries     | Mirrors disagree on India subset split (`7,706` vs. `9,665`) — **verify on Figshare** | Pascal VOC XML / YOLO (bbox)                          | `D40` → `POTHOLE`; `D00/D10/D20` cracks (not in 6-class taxonomy)                                             | Reported as **CC BY-SA 4.0** (ShareAlike!) — **verify exact Figshare item license before redistribution**              | Open public download via Figshare DOI                         |
| **BharatPotHole (iWatchRoad / iWatchRoadv2)**                         | https://arxiv.org/abs/2508.10945 · https://arxiv.org/abs/2510.16375 · https://github.com/smlab-niser/iWatchRoad | NISER & collaborators                                | India (highways, urban arterials, villages, rural roads) | Reported **>7,000** self-annotated dashcam frames (verify exact archive count)        | YOLO bbox (reported) — **verify archive**             | `POTHOLE` only                                                                                                | **Needs direct portal verification** (check Kaggle `surbhisaswatimohanty/bharatpothole` & GitHub repo license)         | Public Kaggle/GitHub mirrors (note leakage audit below)       |
| **IDD (Indian Driving Dataset)**                                      | https://idd.insaan.iiit.ac.in/                                                                                  | IIIT Hyderabad (Center for Visual Information Tech.) | India (Hyderabad, Bengaluru)                             | **Needs direct portal verification** (varies by Detection vs. Segmentation split)     | Polygon segmentation & bbox (depends on subset)       | Vehicles, persons, animals, sidewalk, curb, fallback — **NO hazard classes**                                  | **Needs direct portal verification** (account/terms gate inside portal; do not assume commercial/permissive reuse)     | Account registration required on IIIT-H portal                |
| **Urban Civic Issues: Potholes & Garbage (QR4Change)**                | Mendeley Data (search title: _Urban Civic Issues Image Dataset: Potholes and Garbage (QR4Change)_)              | Independent Indian field survey (Pune)               | India (Pune: Kondhwa, Bibewadi, Swargate, Market Yard)   | Reported **2,966** pothole/plain (`1,004` / `1,962`) + **1,971** garbage/clean        | **Needs direct portal verification** (class vs. bbox) | `POTHOLE` (+ negative plain-road images); garbage loosely overlaps `ROAD_DEBRIS`                              | **Needs direct portal verification** (also compiled partly from open-source/govt portals — verify sub-source terms)    | Public Mendeley Data portal (verify exact DOI)                |
| **Drainage Dataset (Chennai city)**                                   | https://doi.org/10.5281/zenodo.14289877                                                                         | K. Thottempudi (Zenodo, 2024)                        | India (Chennai)                                          | **Needs direct portal verification**                                                  | **Needs direct portal verification** (class vs. bbox) | Potentially relevant to `OPEN_DRAIN` — verify whether open vs. covered labeled                                | **CC BY 4.0** (attribution required; commercial/research permitted with credit)                                        | Open public download via Zenodo DOI                           |
| **jaygala24/pothole-detection**                                       | https://github.com/jaygala24/pothole-detection                                                                  | Individual GitHub / IVCNZ 2020                       | Mixed / non-India specific (**verify**)                  | Reported **1,243** images (verify exact repo contents)                                | YOLO bbox                                             | `POTHOLE` only                                                                                                | **MIT License** (permissive; verify no restricted third-party image subsets inside repo)                               | Open GitHub repository                                        |
| **kHarshit/pothole-segmentation**                                     | https://github.com/kHarshit/pothole-segmentation                                                                | Individual GitHub                                    | India pothole segmentation (**verify**)                  | **Needs direct portal verification**                                                  | Instance segmentation masks (convertible to bbox)     | `POTHOLE` only                                                                                                | **MIT License** on repo code (**verify whether bundled images share MIT or carry separate upstream terms**)            | Open GitHub repository                                        |
| **Roboflow Universe (e.g., manhole / drain / construction / debris)** | https://universe.roboflow.com/                                                                                  | Various community contributors                       | Varies widely per project                                | Varies per project                                                                    | YOLO / COCO / VOC                                     | Potential supplemental coverage for `UNCOVERED_MANHOLE`, `OPEN_DRAIN`, `ROAD_DEBRIS`, `CONSTRUCTION_OBSTACLE` | **NO uniform license.** Defaults to _Roboflow Platform Dataset License 1.0_ unless author selects `CC BY 4.0`/`MIT`/PD | Account/API download; inspect EVERY dataset page individually |

---

## 3. Detailed Candidate Notes, Quality & Limitations

### 3.1 RDD2022 (India Subset)

- **Strengths:** Widely benchmarked smartphone street-level dataset; includes Indian highways and local roads (Delhi, Gurugram, Haryana); standardized bbox annotations; multi-class road damage (`D00`, `D10`, `D20`, `D40`).
- **Quality & Diversity:** Daylight urban/semi-urban road conditions captured from vehicle-mounted smartphones. Varying compression/motion blur.
- **Limitations:**
  - **Viewpoint mismatch:** Vehicle forward perspective misses steep downward angles of pedestrian smartphone capture.
  - **Class gap:** Only `D40` maps cleanly to `POTHOLE`. Zero labels for `OPEN_DRAIN`, `UNCOVERED_MANHOLE`, `BROKEN_FOOTPATH`, `ROAD_DEBRIS`, or `CONSTRUCTION_OBSTACLE`.
  - **ShareAlike licensing caveat:** `CC BY-SA 4.0` requires derivative datasets/adaptations distributed publicly to carry the same license — obtain legal/research clarification before mixing with proprietary or differently licensed datasets (verify exact Figshare license statement directly).
  - **Count discrepancy:** External summaries cite both `7,706` and `9,665` India images depending on train/test split inclusion; verify the actual downloaded Figshare archive count before citing a fixed number.

### 3.2 BharatPotHole (`iWatchRoad` / `iWatchRoadv2`)

- **Strengths:** Specifically targets Indian road diversity — highways, urban arterials, village roads, unpaved pathways, monsoon rain, daylight, and twilight.
- **Limitations & Leakage Risk:**
  - **CRITICAL — Verify data leakage:** A separate GitHub analysis repository (`https://github.com/pathmanaban86/bharatpothole-leakage`) specifically flags train/test leakage concerns in BharatPotHole splits. If adopted, **re-split strictly by video sequence / scene / capture day**, never trusting pre-split train/test folders.
  - **License unverified:** Inspect the Kaggle dataset card (`surbhisaswatimohanty/bharatpothole`) and GitHub repo license directly before downloading.
  - **Dashcam viewpoint & single class:** Vehicle dashcam perspective only; covers `POTHOLE` only.

### 3.3 IDD (Indian Driving Dataset)

- **Strengths:** High-resolution (720p/1080p) authentic Indian street clutter (Hyderabad/Bengaluru), ideal as **hard-negative background images** or domain-adaptation pretraining for Indian lighting, shadows, kerbs, and traffic.
- **Limitations:**
  - Does **not** contain bounding-box labels for the 6 target hazards.
  - Requires portal registration and explicit license/terms verification before downloading or using outside academic research.

### 3.4 Urban Civic Issues: Potholes & Garbage (QR4Change, Pune)

- **Strengths:** Captures **smartphone on-field photos** in Pune (Kondhwa, Bibewadi, Swargate, Market Yard) across natural lighting, angles, and distances — much closer to pedestrian viewpoint than car dashcams. Includes explicit **plain-road negative images** (`1,962` reported).
- **Limitations:**
  - **Annotation format:** Verify whether images are folder-level classification labels (requiring manual bounding-box annotation before detector training) rather than object-detection boxes.
  - **Provenance & license:** Because the dataset blends field photos with open-source/government portals, verify the Mendeley Data license and sub-source terms directly before reuse.

### 3.5 Drainage Dataset (Chennai, Zenodo)

- **Strengths:** Directly verified **CC BY 4.0** license (`https://doi.org/10.5281/zenodo.14289877`) and authentic Indian city context (Chennai).
- **Limitations:**
  - Exact image count, resolution, and annotation format (classification vs. bbox vs. segmentation) **must be inspected directly on Zenodo**.
  - Verify whether the dataset focuses on drainage waterlogging/blockages vs. pedestrian-hazard **uncovered open drains**.

### 3.6 `jaygala24/pothole-detection` & `kHarshit/pothole-segmentation`

- **Strengths:** Permissive **MIT License** on repositories; quick baseline prototyping material for `POTHOLE`.
- **Limitations:**
  - Verify geographic origin and ensure bundled images actually inherit the repository license (common GitHub pitfall: MIT `LICENSE` applies to code only, not scraped third-party images).
  - Single class (`POTHOLE`) only; no coverage for the other five hazard classes.

### 3.7 Roboflow Universe Community Datasets

- **Rule:** Treat every Roboflow Universe project individually. Do **not** assume "free download" implies research or commercial reuse rights.
- Before using any Roboflow dataset:
  1. Confirm the license explicitly states `CC BY 4.0`, `MIT`, or `Public Domain` (avoid unverified `Platform Dataset License 1.0` copies with unclear provenance).
  2. Inspect sample images for duplicate frames, synthetic overlays, watermarks, or non-Indian road scenes.
  3. Record exact project URL, version number, author, license string, and download date.

---

## 4. Indian Pedestrian Hazard Coverage Matrix & Gaps

| Target Class            | Public India Data Availability    | Primary Gap                                                                                  |
| ----------------------- | --------------------------------- | -------------------------------------------------------------------------------------------- |
| `POTHOLE`               | **Moderate–Good** (vehicle-heavy) | Pedestrian downward angle, water-filled potholes, shadows/puddles hard-negatives             |
| `OPEN_DRAIN`            | **Poor**                          | Missing/uncovered kerbside slab drains from walking viewpoint; flooded/debris-filled drains  |
| `UNCOVERED_MANHOLE`     | **Very Poor**                     | Reliable distinction between open shafts vs. intact dark/wet cast-iron covers                |
| `BROKEN_FOOTPATH`       | **Very Poor**                     | Missing/raised paver tiles, uneven concrete lips, dug-up Indian sidewalks                    |
| `ROAD_DEBRIS`           | **Poor**                          | Bricks, rubble, fallen branches, protruding rebar on footpaths (vs. municipal garbage piles) |
| `CONSTRUCTION_OBSTACLE` | **Poor**                          | Metro/municipal barricades, bamboo scaffolding, unlit night fencing encroaching on walkways  |

### Key Conclusion

No single public dataset covers all six Indian pedestrian road-hazard classes under licensed, pedestrian-viewpoint conditions. **Phase 5.2 must combine:**

1. Verified, permissively licensed public datasets (primarily for `POTHOLE` bootstrapping and Indian street hard-negatives), **AND**
2. A **first-party, consented, self-collected Indian pedestrian smartphone dataset** targeting the severely under-represented classes (`OPEN_DRAIN`, `UNCOVERED_MANHOLE`, `BROKEN_FOOTPATH`, `ROAD_DEBRIS`, `CONSTRUCTION_OBSTACLE`) captured specifically at pedestrian eye/chest height under diverse lighting and weather.

> **Privacy Note for Future Self-Collection:** Follow [SAFETY_AND_PRIVACY.md](../../SAFETY_AND_PRIVACY.md) — avoid unnecessarily capturing identifiable faces or license plates where possible, keep raw collection datasets outside Git (Gitignored local storage only), and obtain consent in private/restricted areas.
