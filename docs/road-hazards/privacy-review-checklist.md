# Privacy & Licensing Review Checklist — VISIONAID AI (Phase 5.2.1)

> **Zero-Trust Privacy Rule:** Never mark an image privacy-cleared without documented review, and never commit real street photographs to Git.

---

## 1. Automated Pipeline Safeguards

- [ ] Raw originals remain **unmodified** in `data/road-hazards/raw/` (Git-ignored).
- [ ] `ingestion.py` has stripped all EXIF and GPS (`GPSInfo`) tags from `data/road-hazards/processed/` copies.
- [ ] `session_metadata.json` contains **no** GPS coordinates, names, or phone numbers.
- [ ] `privacy-scan` was executed locally (`0` cloud/external API calls).

---

## 2. Manual Privacy Review (Mandatory!)

Because `opencv-python-headless` may report `face_detector_unavailable_manual_review_required` (missing Haar cascade XML) **and** automated detectors miss side profiles and vehicle registration plates:

- [ ] Manually inspect every batch in `processed/` for:
  - Visible human faces (front, profile, or reflected in shop glass)
  - Legible vehicle registration / license plates
  - House numbers, shopkeeper badges, or personal documents
- [ ] For any image containing identifiable people or plates, create a blurred copy in `staging/anonymized/` (using `anonymize_regions_to_copy` or manual local blur) **without** overwriting `raw/`.
- [ ] Do **not** publish or share any image externally without explicit consent and completed anonymization.

---

## 3. Licensing & Consent Gate

- [ ] **First-party images:** Collector consent confirmed (`"consent_confirmed": true` in `session_metadata.json`) and recorded under `first_party_pedestrian_india`.
- [ ] **Third-party datasets:** Listed in `data/road-hazards/manifests/source_registry.json` with `licenseVerificationStatus: "verified"` and `approvedForTraining: true` **before** running `ingest`.
- [ ] `validate-registry` exits `0`.
