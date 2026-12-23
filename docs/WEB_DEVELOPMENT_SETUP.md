# Web Development Setup — VISIONAID AI (Phase 1)

## 1. Architecture

`apps/web` is added alongside the Phase 0 `apps/mobile` (React Native CLI) and `packages/shared-contracts` workspaces. It uses:

- **React 18 + TypeScript (strict mode)**
- **Vite 6** (bound to `0.0.0.0:5173`)
- **Tailwind CSS 3**
- **Lucide React** icons
- **Vitest + React Testing Library + jsdom** (with mocked `MediaDevices` for unit/UI tests)

## 2. Why HTTPS Is Required for iPhone Safari

iOS Safari requires a **secure context** (`https://` or `localhost`) to expose `navigator.mediaDevices.getUserMedia()`. Plain `http://192.168.x.x:5173` or `http://172.20.10.2:5173` will block camera access.

## 3. Generating Local HTTPS Certificates (`mkcert`)

`mkcert` is installed on the Windows 11 workstation. Run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup-https-dev.ps1
```

This generates gitignored certificates in `apps/web/certs/`:

- `dev-cert.pem`
- `dev-key.pem`
- `rootCA.pem` (for installing on the iPhone 14)

`apps/web/vite.config.ts` automatically detects `dev-cert.pem` and `dev-key.pem` and enables HTTPS on `0.0.0.0:5173`.

## 4. Windows Firewall & Wi-Fi Requirements

1. Ensure the Windows laptop and iPhone 14 are on the **same Wi-Fi network** (or iPhone Personal Hotspot).
2. Allow inbound TCP port `5173` on Windows Defender Firewall for Private networks if prompted or blocked:
   ```powershell
   New-NetFirewallRule -DisplayName "VISIONAID Vite Dev 5173" -Direction Inbound -LocalPort 5173 -Protocol TCP -Action Allow
   ```

## 5. Starting the Development Server

```powershell
npm run dev:web
```
