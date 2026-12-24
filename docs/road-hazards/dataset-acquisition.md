# Public Indian Road Dataset Acquisition & Import — VISIONAID AI (Phase 5.2.2)

> **Purpose:** Document verified source access, license checks, resumable download tooling, and honest import status for the three Phase 5.2.2 candidate datasets.

---

## 1. Verified Source & Access Matrix

| Dataset                                        | Official Source                                                                                                                                                             | Verified License                                                              | Access / Download Status                                                                                                                                                                 | Action                                                                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **RDD2022 (India)**                            | https://figshare.com/articles/dataset/RDD2022_-_The_multi-national_Road_Damage_Dataset_released_through_CRDDC_2022/21431547 · https://github.com/sekilab/RoadDamageDetector | GitHub repo `LICENSE` is **MIT** (code); Figshare API reports `license: None` | Direct S3 `RDD2022_India.zip` returned **`HTTP 403 Forbidden`**; full 13.26 GB multi-country Figshare archive excluded by Phase 5.2.2 rule                                               | Importer implemented (`D40 -> 0 pothole` only, cracks never mapped); dataset remains `approvedForTraining: false` |
| **Indian Footpath Damage (Zenodo `15414238`)** | https://zenodo.org/records/15414238 · https://doi.org/10.5281/zenodo.15414238                                                                                               | **CC BY 4.0** (verified via Zenodo API & `LICENSE.txt`)                       | Metadata, `LICENSE.txt`, `.md`, and `.csv` downloaded & MD5-verified; `4,504,525,071` B zip (`md5:edafaba9d33ba8d9c3e989a33e0affb4`) uses resumable download (`acquire-zenodo-footpath`) | Mask-to-bbox converter implemented (`3 broken_footpath`), original masks preserved                                |
| **BharatPotHole (`iWatchRoad`)**               | https://www.kaggle.com/datasets/surbhisaswatimohanty/bharatpothole · https://github.com/smlab-niser/iWatchRoad                                                              | GitHub API reports `Other / NOASSERTION`; Kaggle `CC BY-NC-SA 4.0` unverified | **Blocked:** Kaggle authentication (`kaggle.json` / env vars) not configured on host                                                                                                     | Not downloaded; auth never bypassed                                                                               |

---

## 2. Resumable Download & Import Commands

1. **Resume / Complete Zenodo `15414238` Download & Extract:**

   ```powershell
   $env:PYTHONPATH = "ai-engine/road_hazard_dataset/src"
   .\.venv\Scripts\python.exe -m road_hazard_dataset.cli acquire-zenodo-footpath
   ```

2. **Ingest, Privacy-Scan, Split, Report & Export:**

   ```powershell
   .\.venv\Scripts\python.exe -m road_hazard_dataset.cli ingest
   .\.venv\Scripts\python.exe -m road_hazard_dataset.cli privacy-scan --anonymize
   .\.venv\Scripts\python.exe -m road_hazard_dataset.cli validate-annotations
   .\.venv\Scripts\python.exe -m road_hazard_dataset.cli split --seed 42
   .\.venv\Scripts\python.exe -m road_hazard_dataset.cli report
   .\.venv\Scripts\python.exe -m road_hazard_dataset.cli export-yolox
   ```

---

## 3. Mapping & Quality Rules

- **RDD2022:** Map **only `D40` → `0 pothole`**. Never map longitudinal/transverse/alligator cracks (`D00`, `D10`, `D20`) to potholes.
- **Zenodo `15414238`:** Preserve original segmentation masks in `raw/indian_footpath_zenodo_15414238/_original_masks/`. Convert only valid non-degenerate foreground components to `3 broken_footpath` boxes. Never map sidewalk damage to `uncovered_manhole`.
- **Privacy:** All `processed/` copies strip EXIF/GPS metadata; manual face & license-plate review remains mandatory.
