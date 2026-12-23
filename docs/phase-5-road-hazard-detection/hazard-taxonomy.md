# Indian Road Hazard Taxonomy — VISIONAID AI (Phase 5.1)

> **Status:** Research & Architecture Specification Only (Phase 5.1).
>
> **Runtime Status:** **No road-hazard detection model is implemented yet.** Existing YOLOX-Nano (`models/manifests/yolox_nano.json`) detects only COCO-80 classes and cannot detect any of the six classes defined below.

---

## 1. Scope & Design Principles

This taxonomy defines the **six primary Indian pedestrian road-hazard classes** targeted for future supervised object detection and spatial analysis. The design prioritizes **pedestrian eye/chest-level viewpoints** (smartphone held or mounted while walking), rather than only vehicle dashboard perspectives.

### Core Taxonomy Guardrails

1. **Do not conflate dark patches with potholes.** Shadows, wet asphalt streaks, oil stains, dark repair patches, manhole shadows, and faded road markings are **negative examples**, never `POTHOLE`.
2. **Distinguish open drop-offs from intact infrastructure.** Covered, flush manhole lids and intact roadside kerb grilles are **negative examples**, not `UNCOVERED_MANHOLE` or `OPEN_DRAIN`.
3. **Respect single-RGB observability limits.** Depth of a water-filled pothole, structural integrity under debris, and interior depth of a covered/shadowed drain cannot be reliably inferred from a single RGB frame.
4. **Separate hazard class from navigation safety.** Detecting a class label indicates visual pattern similarity only; it does **not** prove the object blocks the user's walking path, nor does absence of a detection prove the path is clear.

---

## 2. Primary Class Summary

| Class ID (Proposed) | Class Label             | Pedestrian Relevance (Qualitative)         | Single-RGB Detectability |
| ------------------- | ----------------------- | ------------------------------------------ | ------------------------ |
| `0`                 | `POTHOLE`               | Trip, ankle-twist, fall hazard             | **Partial / Moderate**   |
| `1`                 | `OPEN_DRAIN`            | Severe drop-off / entrapment hazard        | **Partial / Moderate**   |
| `2`                 | `UNCOVERED_MANHOLE`     | Severe vertical fall hazard                | **Partial / Moderate**   |
| `3`                 | `BROKEN_FOOTPATH`       | Uneven walking surface, trip hazard        | **Moderate / Ambiguous** |
| `4`                 | `ROAD_DEBRIS`           | Trip, slip, obstruction hazard             | **Good (when visible)**  |
| `5`                 | `CONSTRUCTION_OBSTACLE` | Path blockage, overhead/side impact hazard | **Good (when visible)**  |

> **Note:** Proposed class IDs `0–5` apply to a dedicated road-hazard detector and are strictly separate from COCO-80 class IDs (`0–79`) used by the existing YOLOX-Nano detector.

---

## 3. Detailed Class Specifications

### 3.1 `POTHOLE` (Class `0`)

- **Definition:** A localized depression, cavity, or collapsed section in an asphalt or concrete road/lane surface where the wearing course (and sometimes base layer) is missing, creating a measurable vertical step or cavity rim.
- **Sub-types:**
  - Small potholes (shallow or narrow cavities)
  - Large potholes (wide or multi-patch cavities)
  - Irregular damaged road surfaces with distinct depression boundaries
- **Positive examples:**
  - Dry depression showing exposed aggregate, gravel, or broken asphalt rim edges with inner shading consistent with recess depth.
  - Water-filled cavity where sharp broken asphalt rims, submerged gravel edges, or vehicle/pedestrian wheel-track geometry clearly indicate a depression.
- **Negative examples (DO NOT label as `POTHOLE`):**
  - Cast shadows from trees, poles, buildings, overhead wires, or pedestrians.
  - Flat water puddles on smooth undamaged asphalt or concrete.
  - Dark bitumen repair patches flush with the road surface.
  - Oil stains, tyre skid marks, dried mud smears, or faded zebra/lane markings.
  - Intact expansion joints or clean drainage slots.
- **Common visual confusion:**
  - `POTHOLE` vs. dark shadow or wet asphalt patch (highest false-positive driver).
  - Water-filled `POTHOLE` vs. flat rain puddle (visually indistinguishable in some single RGB frames).
  - `POTHOLE` vs. `UNCOVERED_MANHOLE` (shape/rim geometry distinguishes round/square utility shafts from irregular road cavities).
  - `POTHOLE` vs. `BROKEN_FOOTPATH` (surface location and texture: carriageway vs. raised pedestrian sidewalk).
- **Annotation rules:** Draw one tight axis-aligned bounding box around the outer broken rim of each distinct cavity. Merge adjacent connected cavities only when no intact strip separates them. If water completely obscures boundaries and cavity existence cannot be confirmed by surrounding rim evidence, label as **ambiguous / skip** or record a dedicated uncertainty flag rather than guessing.
- **Important edge cases:** Monsoon water-filled craters; shadowed potholes at dusk; potholes partially occluded by vehicles, pedestrians, or parked two-wheelers; consecutive clustered craters along unpaved shoulders.
- **Single-RGB detectability:** **Partial / Moderate.** Rim texture and cast inner shadow cues are strong in dry daylight, but depth/severity and submerged potholes cannot be reliably determined from one RGB frame.

---

### 3.2 `OPEN_DRAIN` (Class `1`)

- **Definition:** An uncovered, open roadside stormwater drain, concrete drainage channel, gutter trench, or storm-grate opening with a missing or collapsed cover adjacent to a road or footpath edge.
- **Sub-types:**
  - Open roadside drains (linear concrete channels running beside footpaths or carriageways)
  - Missing drain covers / missing rectangular iron or concrete slab grates
  - Exposed drainage openings and collapsed culvert inlets
- **Positive examples:**
  - Uncovered linear concrete storm drain running parallel to a kerb.
  - Footpath slab drain missing one or more precast concrete slabs, exposing the dark cavity beneath.
  - Storm drain inlet missing its metallic bar grate, exposing a recessed vertical opening.
- **Negative examples:**
  - Intact concrete drain slabs flush with the footpath.
  - Intact metal storm grates with narrow slots securely in place.
  - Flat dark wet kerb gutters with no structural drop-off.
  - Shadows cast along the vertical face of an intact kerb.
- **Common visual confusion:**
  - `OPEN_DRAIN` vs. `UNCOVERED_MANHOLE` (linear/rectangular kerbside stormwater channels vs. isolated circular/square roadway utility shafts).
  - `OPEN_DRAIN` vs. deep shadow cast alongside a raised footpath edge.
  - `OPEN_DRAIN` vs. dark stagnant water flowing flush at street level.
- **Annotation rules:** Box the **exposed opening** (and immediate broken rim if crumbling), not the entire covered concrete walkway. For long linear open drains extending into the distance, box the clearly visible uncovered segment(s); split into segments only when bridged by an intact slab or driveway crossing.
- **Important edge cases:** Open drains partially filled with garbage/mud that hide the drop-off; drains overgrown with weeds; monsoon flooding where water covers the drain rim and erases visual boundary cues (high false-negative risk).
- **Single-RGB detectability:** **Partial / Moderate.** Visible concrete edges and dark interior contrast help in daylight, but water-filled or debris-filled drains can lose all depth cues in a single RGB frame.

---

### 3.3 `UNCOVERED_MANHOLE` (Class `2`)

- **Definition:** An exposed vertical utility shaft or inspection chamber (sewer, water, telecom, or electrical) in a road or footpath whose cover is missing, shattered, or displaced enough to expose an open drop-off.
- **Sub-types:**
  - Missing manhole covers (completely open circular or square shaft)
  - Partially displaced / tilted manhole covers leaving an open gap
  - Damaged or collapsed manhole collar surroundings
- **Positive examples:**
  - Open circular concrete or cast-iron ring exposing a dark vertical shaft.
  - Broken concrete/iron cover collapsed inward or lying beside the open collar.
  - Displaced lid shifted sideways exposing a substantial pedestrian foot-trap opening.
- **Negative examples:**
  - Intact, properly seated cast-iron or concrete manhole covers (even if rusty or dusty).
  - Circular dark asphalt patches or spilled paint resembling a dark disc.
  - Tree-pit rings flush with soil or flat painted markings.
- **Common visual confusion:**
  - `UNCOVERED_MANHOLE` vs. intact wet/dark cast-iron manhole cover (critical false-positive source).
  - `UNCOVERED_MANHOLE` vs. round `POTHOLE` (presence of a manufactured ring/collar or rectangular frame favors `UNCOVERED_MANHOLE`).
  - `UNCOVERED_MANHOLE` vs. `OPEN_DRAIN` (isolated vertical shaft vs. roadside channel).
- **Annotation rules:** Box the **open shaft and damaged collar perimeter**. If a lid is visibly displaced beside the hole, include only the exposed opening (and fractured collar), not the detached lid far away (unless the lid itself is labeled `ROAD_DEBRIS` as a separate trip object).
- **Important edge cases:** Temporary warning inserts (tree branches, bricks, or tyres placed inside open manholes by passersby — annotate the open rim AND optionally the obstacle if distinct); dim night scenes with glare; water submerging an open manhole during heavy rain (virtually undetectable in RGB).
- **Single-RGB detectability:** **Partial / Moderate.** Clear collar geometry aids detection when visible, but dark wet sealed lids look nearly identical to open shafts under oblique glare or low light.

---

### 3.4 `BROKEN_FOOTPATH` (Class `3`)

- **Definition:** Damaged, collapsed, severely uneven, or missing sections of a pedestrian sidewalk/footpath surface that disrupt stable footing.
- **Sub-types:**
  - Broken or fractured concrete pavement
  - Severely uneven footpath surfaces and abrupt slab tilting
  - Missing pavement sections exposing dirt, trenches, or utility ducts
  - Raised, dislodged, or missing interlocking paving blocks (tiles)
- **Positive examples:**
  - Clustered missing interlocking paver tiles leaving loose sand/gravel depressions.
  - Buckled concrete slab tilted upward by tree roots or subsidence creating a trip lip.
  - Footpath section dug up for cable/pipe work with jagged concrete edges.
- **Negative examples:**
  - Intact, flat paving blocks with minor colour fading or dust.
  - Normal tactile paving strips (yellow/grey warning blisters) that are properly installed.
  - Standard sloped wheelchair/driveway kerb ramps with smooth intact concrete.
  - Harmless hairline surface cracks with zero vertical displacement.
- **Common visual confusion:**
  - `BROKEN_FOOTPATH` vs. `POTHOLE` (raised pedestrian walkway damage vs. vehicular carriageway cavity).
  - `BROKEN_FOOTPATH` vs. `ROAD_DEBRIS` (structural surface damage vs. loose objects placed/fallen onto an intact surface).
  - `BROKEN_FOOTPATH` vs. normal weathered concrete textures, leaf litter, or tile shadows.
- **Annotation rules:** Bound the contiguous damaged pavement region. Avoid creating full-frame boxes unless the entire foreground sidewalk truly consists of disrupted surface. Do **not** label normal unpaved village footpaths simply for lacking concrete — reserve `BROKEN_FOOTPATH` for damaged, jagged, or abruptly disrupted walkway surfaces.
- **Important edge cases:** Subtle vertical slab lips (1–3 cm) viewed straight-on (very difficult to resolve in RGB without depth/stereo cues); footpaths covered by parked motorcycles or street vendors that occlude the surface.
- **Single-RGB detectability:** **Moderate / Ambiguous.** Coarse missing-tile regions and dug-up slabs are detectable, but fine height steps (< 3 cm) and subtle uneven slopes are inherently ambiguous in a single RGB frame.

---

### 3.5 `ROAD_DEBRIS` (Class `4`)

- **Definition:** Loose, unplanned, non-infrastructure solid objects resting on a road, kerb, or pedestrian walkway that pose a trip, slip, or obstruction hazard.
- **Sub-types:**
  - Loose construction debris (rubble, broken concrete chunks, gravel mounds)
  - Bricks, cinder blocks, and loose stones/boulders
  - Fallen objects (broken branches, uprooted signage, discarded tyres/metal scraps)
  - Scattered construction material (loose rebar bundles, sand/aggregate piles spilling into walkways)
- **Positive examples:**
  - Pile of bricks, broken concrete rubble, or gravel dumped on a footpath or lane edge.
  - Fallen tree branch blocking part of a pedestrian path.
  - Detached concrete slab, loose stones, or scrap metal sheet resting in the walking path.
- **Negative examples:**
  - Small flat dry leaves, thin paper wrappers, or flat cardboard dust that pose negligible physical obstruction (ignore unless piled solidly).
  - Fixed street furniture (bollards, lampposts, bus stops, intact kerbs).
  - Intact parked vehicles or pedestrians (covered by existing COCO-80 detector, though parked vehicles obstructing footpaths are a future contextual rule, not `ROAD_DEBRIS`).
- **Common visual confusion:**
  - `ROAD_DEBRIS` vs. `CONSTRUCTION_OBSTACLE` (loose/fallen/unstructured material vs. intentional barriers, barricades, scaffolding, or organized work-zone equipment).
  - `ROAD_DEBRIS` vs. `BROKEN_FOOTPATH` (loose rubble lying _on top of_ pavement vs. the pavement _itself_ fractured in place).
- **Annotation rules:** Box distinct debris clusters tightly; avoid drawing dozens of microscopic boxes for individual pebbles inside one rubble pile. For large scattered piles, box the contiguous obstruction footprint.
- **Important edge cases:** Rubble matching the colour of dirt/concrete roads (low visual contrast); loose rebar rods protruding into the path (thin high-aspect-ratio geometry hard to detect at low input resolutions like `320×320` or `416×416`).
- **Single-RGB detectability:** **Good (when visible).** Distinct 3D silhouette/texture contrast generally aids RGB detection, except thin wires/rebars and colour-camouflaged gravel mounds.

---

### 3.6 `CONSTRUCTION_OBSTACLE` (Class `5`)

- **Definition:** Temporary or active roadwork structures, barriers, equipment, or staged building materials deliberately placed in or encroaching upon roads or pedestrian footpaths.
- **Sub-types:**
  - Temporary barriers (plastic jersey barriers, metal barricades, bamboo/tin fencing, traffic cones, police/metro work barricades)
  - Construction material stacks obstructing pedestrian paths (cement bags, pipe stacks, stacked bricks/blocks, steel scaffolding)
  - Visible roadwork obstacles (excavation fencing, concrete mixers encroaching onto walkways, warning boards/trestles)
- **Positive examples:**
  - Yellow/black or red/white metro/municipal barricades blocking a sidewalk or lane edge.
  - Orange traffic cones or rope/tape cordons marking active excavation.
  - Scaffolding poles or corrugated tin sheets narrowing a pedestrian footpath.
  - Stacked pipes, bricks, or cement bags obstructing a walkway.
- **Negative examples:**
  - Permanent steel pedestrian guardrails intact along the outer kerb.
  - Permanent decorative bollards separating walkways (note: these are permanent infrastructure, not active roadwork, though future obstacle logic may treat them separately).
  - Completed shopfront signboards not tied to roadwork.
- **Common visual confusion:**
  - `CONSTRUCTION_OBSTACLE` vs. `ROAD_DEBRIS` (intentional barriers/organized stacks vs. scattered rubble/fallen waste).
  - Thin horizontal bamboo poles or caution tape across a path (very hard to detect as solid bounding boxes).
- **Annotation rules:** Box each discrete barricade unit, scaffolding structure, or staged material stack. For long continuous barricades/tin walls, box the visible contiguous barrier span. Caution tape alone should **not** be boxed unless paired with supporting posts/barriers; document thin tape as an acknowledged RGB limitation.
- **Important edge cases:** Bamboo scaffolding overhanging at head/shoulder height (critical blind-user risk, often missed by ground-focused detectors); poorly lit blue/green tin fencing at night; partial occlusion by pedestrians or passing auto-rickshaws.
- **Single-RGB detectability:** **Good (when visible).** High-contrast barriers/cones detect reliably in daylight; thin tape, unlit dark fencing, and overhead bamboo poles remain challenging edge cases.

---

## 4. Explicit Out-of-Scope Items for Phase 5.1

The following hazards are **not** included in the initial 6-class taxonomy and are deferred to separate evaluation:

- Staircases / ascending vs. descending steps (separate architectural geometry milestone).
- Moving vehicles, bicycles, pedestrians, and animals (already covered by existing COCO-80 YOLOX-Nano detector).
- Overhead tree branches, hanging cables, and protruding shop awnings (require head-height viewpoint data and dedicated taxonomy).
- Speed breakers / humps (intentional traffic calming, high confusion with shadows/painted stripes).
- Water puddles without visible cavity rim (classified as environmental surface condition, not `POTHOLE`).
