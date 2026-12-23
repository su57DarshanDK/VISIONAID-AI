# VISIONAID AI — Phone-First Mobile Web App (`apps/web`)

**Phase:** Phase 1 — Phone-First Mobile Web Foundation and iPhone Camera

## Overview

`apps/web` is a React + TypeScript + Vite + Tailwind CSS mobile-first web application designed for physical testing on **iPhone 14 (iOS Safari)** over a local HTTPS connection served from the Windows 11 development laptop.

## Features Implemented in Phase 1

- **Main Assistance Screen:** Branding, live status, camera preview, Start/Stop Assistance buttons, camera/mic/language status, accessibility guidance, and prototype safety notice.
- **Camera Screen:** Explicit 7-state camera lifecycle (`NOT_STARTED`, `REQUESTING_PERMISSION`, `CAMERA_ACTIVE`, `PERMISSION_DENIED`, `CAMERA_UNAVAILABLE`, `CAMERA_ERROR`, `STOPPED`), rear-camera preference (`facingMode: { ideal: "environment" }`), and safe track cleanup.
- **Settings Screen:** Language switching (`en`, `kn`, `hi`), voice warning & volume preferences (stored as UI preferences only), high-contrast border toggle, and large text toggle.
- **System Status Screen:** Camera/mic permission states, MediaDevices/HTTPS compatibility, online/offline status, and AI engine status clearly marked `NOT IMPLEMENTED`.

## Commands

```powershell
# From repository root
npm run dev:web
npm run build --workspace=@visionaid/web
npm test --workspace=@visionaid/web
```

See [docs/WEB_DEVELOPMENT_SETUP.md](../../docs/WEB_DEVELOPMENT_SETUP.md) and [docs/IPHONE_CAMERA_TESTING.md](../../docs/IPHONE_CAMERA_TESTING.md) for HTTPS certificate generation and iPhone testing instructions.
