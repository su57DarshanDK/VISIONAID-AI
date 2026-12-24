# Indian Road Hazard Collection Protocol — VISIONAID AI (Phase 5.2.1)

> **Purpose:** Step-by-step protocol for collecting **first-party, consented, pedestrian-viewpoint Indian road-hazard images** from scratch without risking personal safety, violating privacy, or leaking near-duplicate frames across train/test splits.

---

## 1. Six Target Hazard Classes

| Class ID | Folder / Category Name  | What to Capture                                                   |
| -------- | ----------------------- | ----------------------------------------------------------------- |
| `0`      | `pothole`               | Distinct cavities or collapsed road/lane depressions with rims    |
| `1`      | `open_drain`            | Uncovered roadside storm drains, missing drain slabs/grates       |
| `2`      | `uncovered_manhole`     | Open or displaced utility shafts (missing/broken covers)          |
| `3`      | `broken_footpath`       | Fractured, tilted, or missing pedestrian sidewalk tiles/concrete  |
| `4`      | `road_debris`           | Loose rubble, bricks, fallen branches, sand/stone mounds on paths |
| `5`      | `construction_obstacle` | Barricades, cones, scaffolding, stacked materials blocking paths  |

---

## 2. Mandatory Hard-Negative Collection (`hard_negatives/`)

Collect **at least 20–30%** hazard-free background images so the detector does not false-trigger on everyday street textures:

- `road_shadow` — Tree, pole, building, and wire shadows across asphalt/concrete
- `flat_puddle` — Flat rainwater puddles on intact, smooth pavement
- `wet_asphalt` — Damp/glossy post-rain asphalt without cavities
- `oil_stain` — Dark oil/grease patches or tyre skid marks
- `road_marking` — Zebra crossings, lane paint, faded yellow/white lines
- `intact_manhole_cover` — Properly seated cast-iron or concrete manhole lids
- `intact_drain_slab_or_grate` — Intact, flush concrete drain slabs and storm grates
- `normal_paving_blocks` — Undamaged interlocking sidewalk tiles
- `tactile_paving` — Intact yellow/grey tactile warning strips
- `repair_patch` — Flush bitumen/tar patches level with the road

---

## 3. Folder Organization (`data/road-hazards/raw/`)

Organize every capture by **source → collection session → scene group**:

```text
data/road-hazards/raw/
└── first_party_pedestrian_india/
    ├── <session_id>/                  # e.g., 2026_12_24_blr_indiranagar_am
    │   ├── <scene_group_id>/          # e.g., 12th_main_corner_01
    │   │   ├── session_metadata.json  # Created by CLI (NO GPS coordinates)
    │   │   ├── img_001.jpg
    │   │   └── img_002.jpg
    │   └── hard_negatives/
    │       └── road_shadow/
    │           └── img_003.jpg
```

Create a new session folder cleanly using the CLI:

```powershell
$env:PYTHONPATH = "ai-engine/road_hazard_dataset/src"
.\.venv\Scripts\python.exe -m road_hazard_dataset.cli init-collection-session `
  --session 2026_12_24_blr_am `
  --scene 12th_main_corner_01 `
  --category pothole `
  --lighting daylight_clear `
  --weather dry `
  --consent-confirmed
```

---

## 4. Mandatory Collector Safety Rules

1. **Never enter active traffic lanes** to photograph a pothole or manhole.
2. **Never approach open drains, uncovered manholes, or unstable edges.** Use zoom or capture from a safe setback on solid ground.
3. **Never step onto a suspected hazard** to frame a shot.
4. **Do not obstruct pedestrians, wheelchairs, or vehicles.**
5. **Capture only from a safe, stationary standing position.** Pause walking, plant both feet safely, frame, shoot, then resume walking.
