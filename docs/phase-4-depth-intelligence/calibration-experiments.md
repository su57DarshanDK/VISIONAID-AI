# Metric Distance Calibration Experiments — VISIONAID AI (Phase 4.4)

**Status:** **NO Physical Calibration Dataset Collected Yet**

**Policy:** Never fabricate experimental measurements, iPhone accuracy numbers, MAE/RMSE results, or validation status.

---

## 1. Proposed Ground-Truth Collection Protocol (iPhone 14 Safari)

1. Place a high-contrast target object (e.g., `chair`, `person`, or `bottle`) on a flat, well-lit indoor floor.
2. Measure the physical lens-to-object distance with a tape measure.
3. Open `https://<LAN_IP>:5173` on **iPhone 14 Safari**, switch to **Camera**, start **Detection** and **Depth View**, and wait for steady `GOOD` spatial quality.
4. In **Calibration Research (Phase 4.4)**, select the object, enter the measured distance, choose **Calibration (Fit)** or **Validation (Held-Out)**, and tap **Capture Sample**.
5. Collect repeated samples across suggested distances:
   - `0.5 m`, `0.75 m`, `1.0 m`, `1.5 m`, `2.0 m`, `2.5 m`, `3.0 m`, `4.0 m`, `5.0 m`
6. Keep **held-out validation frames strictly separate** (different capture positions/sessions where possible) to avoid leakage.
7. Run **Fit & Validate** separately for both `inverse-linear` and `monotonic-piecewise` models and record actual outputs below.

---

## 2. Recorded Physical Experiments

| Experiment ID | Date | Device / Camera | Scene Conditions | Cal Samples | Val Samples | Model | MAE (m) | RMSE (m) | Bias (m) | Status                             |
| ------------- | ---- | --------------- | ---------------- | ----------- | ----------- | ----- | ------- | -------- | -------- | ---------------------------------- |
| _(None yet)_  | —    | —               | —                | 0           | 0           | —     | —       | —        | —        | Pending physical iPhone 14 testing |

---

## 3. Software Verification Note

Automated unit tests in `apps/web/src/__tests__/calibration*.test.ts` and `metricDistanceEstimator.test.ts` use **deterministic synthetic data** solely to verify mathematical fitting, rejection rules, leakage detection, and storage serialization. They are **not** physical accuracy evidence.
