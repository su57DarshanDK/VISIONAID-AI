# Development Setup — VISIONAID AI

## 1. Host Requirements

### Verified on Current Windows 11 Workstation

- **OS:** Windows 11 (64-bit)
- **Node.js:** `v24.15.0` (Node `>= 22` recommended)
- **npm:** `11.14.0` (or `pnpm 12.23.0`)
- **Git:** `2.53.0`

### Required for Future Native Android Builds (Not Yet Installed)

- **JDK 17** (Eclipse Temurin or Microsoft OpenJDK) with `JAVA_HOME` configured
- **Android Studio** + **Android SDK** (API 34/35), **Android SDK Build-Tools**, and **ADB** with `ANDROID_HOME` configured

### Required for Native iOS Builds (iPhone 14 Target)

- **macOS** with **Xcode** and **CocoaPods** (not available on Windows; requires a Mac build host or macOS CI runner)

### Required for Future AI / Model Pipelines (Phase 1+)

- **Python 3.12** (installed locally at `%LOCALAPPDATA%\Programs\Python\Python312\python.exe`; note that `python` on Windows `PATH` currently points to the Microsoft Store alias and should be updated before Phase 1).

---

## 2. Installation (Phase 0)

```powershell
git clone https://github.com/su57DarshanDK/VISIONAID-AI.git
cd VISIONAID-AI
npm install
```

---

## 3. Development & Quality Commands

Run from the repository root:

```powershell
# TypeScript strict type-checking across all workspaces
npm run typecheck

# ESLint across all TypeScript/JavaScript files
npm run lint

# Prettier formatting check
npm run format:check

# Run Jest unit and smoke tests
npm test
```

---

## 4. Known Environment Limitations

1. **iOS builds:** Cannot be compiled or deployed to the connected iPhone 14 from Windows 11.
2. **Android builds:** Cannot be compiled until JDK 17 and the Android SDK are installed.
3. **Phase 0 validation scope:** TypeScript compilation, ESLint, Prettier, and Jest unit/smoke tests run natively on the current Windows host.
