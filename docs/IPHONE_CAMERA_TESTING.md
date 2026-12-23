# iPhone 14 Camera Testing Guide — VISIONAID AI (Phase 1)

## 1. Prerequisites

1. Windows laptop and **iPhone 14** connected to the same Wi-Fi network (or iPhone Personal Hotspot).
2. Local HTTPS certificates generated via:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/setup-https-dev.ps1
   ```
3. Windows Firewall allows inbound TCP port `5173`.

## 2. Installing and Trusting the `mkcert` Root CA on iPhone 14

1. Transfer `apps/web/certs/rootCA.pem` from the Windows laptop to your iPhone 14 (e.g., email to yourself, iCloud Drive, or USB/Files).
2. Open `rootCA.pem` on the iPhone and tap **Allow** to download the configuration profile.
3. Open **Settings → General → VPN & Device Management**, select the `mkcert` profile, and tap **Install**.
4. Open **Settings → General → About → Certificate Trust Settings** and enable full trust for the `mkcert` root certificate.

_(Security note: Never commit `rootCA.pem`, `dev-cert.pem`, or `dev-key.pem` to Git. All files in `apps/web/certs/` are gitignored.)_

## 3. Running & Testing on iPhone 14 Safari

1. Start the HTTPS Vite server on the Windows laptop:
   ```powershell
   npm run dev:web
   ```
2. Open Safari on the iPhone 14 and navigate to the HTTPS LAN URL printed by the setup/dev output (e.g., `https://172.20.10.2:5173`).
3. Verify the page loads in `NOT_STARTED` state **without** prompting for camera permission on load.
4. Tap **Start Assistance** and allow camera access when iOS Safari prompts.
5. Verify the **rear camera** feed appears live and status updates to `CAMERA_ACTIVE`.
6. Tap **Stop Assistance** and verify the camera stream stops and status updates to `STOPPED`.
7. Test switching languages (`English`, `Kannada`, `Hindi`) in **Settings** and verify **System Status** shows `AI Detection & Depth Engine: NOT IMPLEMENTED`.

## 4. Troubleshooting

- **`Camera Unavailable / Requires HTTPS`:** Ensure you opened `https://` (not `http://`) and completed the iOS **Certificate Trust Settings** step.
- **Page cannot be reached from iPhone:** Verify both devices share the same Wi-Fi/Hotspot subnet and TCP port `5173` is allowed in Windows Firewall.
- **Permission Denied:** On iPhone, open **Settings → Safari → Camera** (or tap `AA` in the Safari address bar → Website Settings → Camera) and set to **Ask** or **Allow**.
