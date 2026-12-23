# Privacy, Consent & Local Anonymization — VISIONAID AI (Phase 5.2)

> **Core Rule:** Street photographs collected in India may contain bystanders' faces, vehicle registration plates, and GPS EXIF metadata. **Never upload collected street images to external cloud APIs or commit them to Git.**

---

## 1. Collection & Consent Safeguards

1. **Public Street Caution:** Minimize capturing identifiable pedestrians, children, shopkeepers, and parked/moving vehicle number plates whenever framing road/footpath hazards.
2. **Private / Semi-Private Premises:** Obtain explicit consent before photographing inside residential complexes, campuses, or private parking areas.
3. **Zero Public Redistribution of Unreviewed Raw Photos:** Raw captures remain local under `data/road-hazards/raw/` (Git-ignored).

---

## 2. Automated Local Safeguards (`ingestion.py` & `privacy.py`)

1. **EXIF / GPS Metadata Stripping:** During ingestion to `processed/`, RGB pixel buffers are re-encoded cleanly without retaining original smartphone GPS coordinates, device serials, or EXIF headers.
2. **Local Face Candidate Detection:** `privacy.py` runs OpenCV's local `haarcascade_frontalface_default.xml` classifier entirely offline (`0` network calls).
3. **Non-Destructive Anonymization Copies:** When `--anonymize` is enabled, Gaussian blur is applied only to copies written under `staging/anonymized/`, leaving original licensed source files untouched (`anonymize_regions_to_copy` raises `ValueError` if source == destination).
4. **Mandatory Human Spot-Check:** Haar cascades miss profile faces, distant pedestrians, and vehicle registration plates; `privacy_review_report.json` explicitly marks non-hit images `no_auto_hits_manual_review_pending` until reviewed.
