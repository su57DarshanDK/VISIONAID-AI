/**
 * Supported language codes for VISIONAID AI voice and UI localization.
 */
export type SupportedLanguageCode = 'en' | 'kn' | 'hi';

export interface LanguageDescriptor {
  readonly code: SupportedLanguageCode;
  readonly englishName: string;
  readonly nativeName: string;
  readonly phase0Status: 'configured' | 'speech-pending';
}

export const SUPPORTED_LANGUAGES: readonly LanguageDescriptor[] = [
  {
    code: 'en',
    englishName: 'English',
    nativeName: 'English',
    phase0Status: 'configured',
  },
  {
    code: 'kn',
    englishName: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    phase0Status: 'speech-pending',
  },
  {
    code: 'hi',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    phase0Status: 'speech-pending',
  },
] as const;

export type ProjectPhaseId = 'phase-0';

export type SubsystemReadiness = 'ready' | 'not-implemented';

export interface SubsystemStatus {
  readonly id: string;
  readonly label: string;
  readonly status: SubsystemReadiness;
  readonly note: string;
}

export const PROJECT_METADATA = {
  name: 'VISIONAID AI',
  phase: 'phase-0' as ProjectPhaseId,
  phaseLabel: 'Phase 0 — Project Foundation & Engineering Setup',
  description:
    'Research-level, offline-first assistive vision system for blind and visually impaired users.',
  safetyNotice:
    'Assistive technology only. Does not replace a white cane, guide dog, or situational awareness.',
} as const;

export const PHASE0_SUBSYSTEM_STATUS: readonly SubsystemStatus[] = [
  {
    id: 'app-shell',
    label: 'Mobile Application Shell',
    status: 'ready',
    note: 'Accessible TypeScript React Native skeleton initialized.',
  },
  {
    id: 'camera-pipeline',
    label: 'Camera Capture (AVFoundation / CameraX)',
    status: 'not-implemented',
    note: 'Scheduled for Phase 1+.',
  },
  {
    id: 'vision-ai',
    label: 'On-Device Detection & Depth Estimation',
    status: 'not-implemented',
    note: 'Scheduled for Phase 1+.',
  },
  {
    id: 'speech-engine',
    label: 'Multilingual Offline Speech & Warnings',
    status: 'not-implemented',
    note: 'Scheduled for later phase.',
  },
] as const;

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  readonly timestamp: string;
  readonly level: LogLevel;
  readonly scope: string;
  readonly message: string;
  readonly context?: Record<string, string | number | boolean | null>;
}

export type AppErrorCode =
  'UNEXPECTED_RENDER_ERROR' | 'CONFIGURATION_ERROR' | 'UNIMPLEMENTED_PHASE_FEATURE';
