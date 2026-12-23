import type { SupportedLanguageCode } from '@visionaid/shared-contracts';

/**
 * BCP-47 speech locales supported by the Phase 3.1 web speech foundation.
 */
export type SpeechLocale = 'en-IN' | 'kn-IN' | 'hi-IN';

export const LANGUAGE_TO_LOCALE: Record<SupportedLanguageCode, SpeechLocale> = {
  en: 'en-IN',
  kn: 'kn-IN',
  hi: 'hi-IN',
};

/**
 * Announcement salience levels used solely to order speech messages.
 * These levels do NOT represent measured distance, collision risk, or safety.
 */
export type SpeechPriority = 'low' | 'normal' | 'high';

export const PRIORITY_RANK: Record<SpeechPriority, number> = {
  low: 1,
  normal: 2,
  high: 3,
};

export type SpeechEngineState = 'IDLE' | 'SPEAKING' | 'UNAVAILABLE' | 'ERROR';

export interface AnnouncementRequest {
  readonly id: string;
  readonly key: string;
  readonly text: string;
  readonly locale: SpeechLocale;
  readonly priority: SpeechPriority;
  readonly createdAtMs: number;
  readonly classId?: number;
  readonly label?: string;
  readonly confidence?: number;
}

export interface AnnouncementSchedulerConfig {
  readonly confidenceThreshold: number;
  readonly cooldownMs: number;
  readonly maxQueueSize: number;
}

export interface SpeechStatusSnapshot {
  readonly state: SpeechEngineState;
  readonly supported: boolean;
  readonly enabled: boolean;
  readonly activeLocale: SpeechLocale;
  readonly voiceName: string | null;
  readonly voiceAvailable: boolean;
  readonly queueLength: number;
  readonly lastSpokenText: string | null;
  readonly lastError: string | null;
}

export type SpeechStatusListener = (snapshot: SpeechStatusSnapshot) => void;

/**
 * Minimal structural interfaces over the browser Web Speech API so unit tests
 * can mock speech synthesis deterministically without real audio output.
 */
export interface SpeechVoiceLike {
  readonly name: string;
  readonly lang: string;
  readonly localService?: boolean;
}

export interface SpeechUtteranceLike {
  text: string;
  lang: string;
  volume: number;
  rate: number;
  pitch: number;
  voice: SpeechVoiceLike | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
}

export interface SpeechSynthesisLike {
  readonly speaking?: boolean;
  readonly pending?: boolean;
  getVoices(): readonly SpeechVoiceLike[];
  speak(utterance: SpeechUtteranceLike): void;
  cancel(): void;
  onvoiceschanged?: (() => void) | null;
}
