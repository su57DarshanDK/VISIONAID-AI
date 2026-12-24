# Phase 5.9 — iPhone 14 Physical Runtime Validation & Stability Testing

## 1. Current Evidence Status

- **Automated Software Checks:** Passed (see Section 9).
- **Physical iPhone 14 Safari Validation (Phase 5.8/5.9 Runtime):** `PHYSICAL_PENDING`.
- **Six-Class Road Hazard Model:** `NOT_TRAINED_TEMPLATE` — hazard detections and warnings remain disabled.

No physical iPhone 14 test is marked passed without actual device execution and exported evidence.

## 2. iPhone 14 HTTPS LAN Test Preparation

### 2.1 Discover Current Windows LAN IP (Do Not Hardcode)

Run on the Windows 11 development laptop (connected to the same Wi-Fi network as the iPhone 14):

```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -notmatch 'Loopback|vEthernet' -and $_.PrefixOrigin -eq 'Dhcp' } | Select-Object InterfaceAlias, IPAddress
```

### 2.2 Verify Local Assets & Start HTTPS Dev Server

Local assets verified in `apps/web/public/`:

- `models/yolox_nano.onnx`
- `models/depth_anything_v2_small_q8.onnx`
- `ort/ort-wasm-simd-threaded*.wasm` and `.mjs`

Start the Vite HTTPS server (`0.0.0.0:5173`):

```powershell
npm run dev:web
```

### 2.3 iPhone 14 Safari Certificate & Access

1. Ensure the local development TLS certificate (`apps/web/certs/dev-cert.pem`) was generated via `scripts/setup-https-dev.ps1` and the root CA is installed and enabled under **Settings → General → About → Certificate Trust Settings** on the iPhone 14.
2. Do **not** disable browser security or bypass certificate verification.
3. Open `https://<WINDOWS_LAN_IP>:5173/` in **iPhone 14 Safari**.

## 3. Physical Validation Protocols

Use the expandable **iPhone 14 Physical Validation (Dev View)** panel in the Camera tab to record status, measured latency, observed issues, and reviewer notes, then export a local JSON or Markdown report (no raw camera video or images are stored).

### 3.1 Camera Lifecycle (`cam-lifecycle-1`)

1. Open VISIONAID AI in iPhone Safari and tap **Start Assistance**.
2. Grant rear-camera permission; verify live rear-camera preview.
3. Tap **Stop Assistance**; verify Safari camera indicator disappears and stream tracks stop.
4. Restart assistance and verify recovery.
5. Switch tabs and verify camera ownership remains single-stream without abandoned `MediaStream` tracks.

### 3.2 YOLOX-Nano Indoor Object Detection (`yolox-nano-1`)

Test against ordinary indoor objects: `laptop`, `chair`, `cup`, `person`, `backpack`, `bottle`.
Record model init time, inference latency, detection count, stale-result count, and any runtime errors from **Road Hazard & Runtime Diagnostics (Dev View)**.

### 3.3 Depth Anything V2 Relative Depth (`depth-v2-1`)

Enable Depth View on the rear camera; verify model load, relative-depth heatmap, validity ratio, depth confidence, and stability during camera panning. **Never interpret relative depth as metres.**

### 3.4 Spatial Association (`spatial-assoc-1`)

Verify bounding-box ROI mapping, frame timestamp delta (`Δt`), stale-result rejection, and insufficient-sample handling. Do not infer walking-path safety.

### 3.5 Long-Running Stability Stages (`stability-5m`, `stability-10m`, `stability-20m`)

Run separate **5-minute**, **10-minute**, and **20-minute** supervised sessions monitoring camera continuity, detection/depth continuity, responsiveness, measurable memory (or `Measurement unavailable` if Safari omits `performance.memory`), thermal symptoms, and battery behaviour. Stop immediately if the device becomes excessively hot or unstable.

### 3.6 Safari Lifecycle (`safari-lifecycle-1`)

Test Safari tab backgrounding, returning to foreground, screen lock/unlock, tab switching, temporary Wi-Fi interruption, and reconnection. Confirm hidden-page processing pauses and speech cancels on stop.

### 3.7 Speech & Voice Validation (`speech-voice-1`)

Test `en-IN`, `kn-IN`, and `hi-IN` speech output, cancellation, duplicate suppression, and assistance-stop cancellation. Report any missing iOS voices or unsupported `SpeechRecognition` honestly.

## 4. Known Limitations

- `performance.memory` is Chromium-specific and typically unavailable in iOS Safari (`Measurement unavailable`).
- Road-hazard inference (`YOLOX-Tiny`) remains disabled (`MODEL_NOT_TRAINED`) until a genuinely trained and validated 6-class model exists.
