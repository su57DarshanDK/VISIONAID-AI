# iPhone 14 Pedestrian Collection Guide — VISIONAID AI (Phase 5.2.1)

> **Target Device:** iPhone 14 rear wide camera (`1x`), matching the VISIONAID AI Safari web prototype viewpoint.

---

## 1. Camera Positioning & Framing

- **Eye/Chest-Level Pedestrian Height:** Hold the iPhone 14 at natural standing chest-to-eye height (`~1.2 m – 1.6 m` above ground) angled slightly downward (`15°–40°`) toward the walkway `1.5 m – 5 m` ahead.
- **Both Orientations:** Capture **primarily Portrait** (matching iPhone Safari usage, `~70%`) plus **Landscape** (`~30%`) so models generalize across phone tilts.
- **Multiple Viewpoints Without Burst Duplicates:** Capture **2–3 distinct angles/distances** of the same hazard (e.g., straight-on at ~4 m, slightly angled at ~2.5 m) rather than 10 identical burst frames.
- **Avoid Duplicate Frames:** Never use Live Photos bursts or continuous video frame dumps without perceptual deduplication; move at least 1–2 steps or change angle between shots.

---

## 2. Environmental Diversity Checklist

- **Lighting:** Bright midday sun (harsh shadows), overcast daylight, twilight/dusk, and night under streetlights (only from safe, well-lit sidewalks).
- **Surface / Weather:** Dry pavement, damp post-rain glare, and light drizzle (avoid risking phone damage or slipping in heavy storms).
- **Indoor vs. Outdoor:** Road hazards are **outdoor**; if capturing covered walkways, metro concourses, or parking-ramp transitions, set `"indoor_or_outdoor": "indoor"` in `session_metadata.json`.

---

## 3. Scene Identification & Metadata Recording

- Assign a unique **`scene_group_id`** per physical location/street block (e.g., `koramangala_4th_blk_03`). **All photos of the same hazard/block must stay in the same `scene_group_id`** so `splitting.py` keeps them together in `train`, `val`, or `test`.
- Record `collection_session`, `hazard_category`, `lighting_condition`, `weather_condition`, and `consent_confirmed` in `session_metadata.json`.
- **Do NOT type GPS coordinates or street-address PII into `session_metadata.json`.**

---

## 4. Transferring to Windows Workstation

1. Transfer photos via USB / AirDrop / local Wi-Fi into `data/road-hazards/raw/first_party_pedestrian_india/<session_id>/<scene_group_id>/`.
2. Run `ingest` (`ingestion.py`) — this validates resolution, applies EXIF orientation, **strips all EXIF/GPS metadata** in `processed/`, and rejects exact/near-duplicates.
3. Run `privacy-scan --anonymize` and complete the [Privacy Review Checklist](./privacy-review-checklist.md).
