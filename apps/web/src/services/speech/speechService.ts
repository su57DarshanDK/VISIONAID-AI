import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import type { DetectionResult } from '../detection/detectionTypes';
import { AnnouncementScheduler } from './announcementScheduler';
import { DetectionEventAdapter, type DetectionEventAdapterConfig } from './detectionEventAdapter';
import {
  LANGUAGE_TO_LOCALE,
  type AnnouncementRequest,
  type AnnouncementSchedulerConfig,
  type SpeechEngineState,
  type SpeechLocale,
  type SpeechStatusListener,
  type SpeechStatusSnapshot,
  type SpeechSynthesisLike,
  type SpeechUtteranceLike,
  type SpeechVoiceLike,
} from './speechTypes';

export interface SpeechServiceOptions {
  readonly synthesis?: SpeechSynthesisLike | null;
  readonly createUtterance?: (text: string) => SpeechUtteranceLike;
  readonly schedulerConfig?: Partial<AnnouncementSchedulerConfig>;
  readonly adapterConfig?: Partial<DetectionEventAdapterConfig>;
  readonly initialLanguage?: SupportedLanguageCode;
  readonly initialVolume?: number;
  readonly initialEnabled?: boolean;
  readonly now?: () => number;
}

function getDefaultSynthesis(): SpeechSynthesisLike | null {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
    return window.speechSynthesis as unknown as SpeechSynthesisLike;
  }
  return null;
}

function defaultCreateUtterance(text: string): SpeechUtteranceLike {
  return new SpeechSynthesisUtterance(text) as unknown as SpeechUtteranceLike;
}

function defaultNow(): number {
  return Date.now();
}

function selectVoiceForLocale(
  voices: readonly SpeechVoiceLike[],
  locale: SpeechLocale,
): SpeechVoiceLike | null {
  if (voices.length === 0) {
    return null;
  }

  const normalizedTarget = locale.toLowerCase();
  const exact = voices.find((v) => v.lang.toLowerCase() === normalizedTarget);
  if (exact) {
    return exact;
  }

  const prefix = normalizedTarget.split('-')[0] ?? normalizedTarget;
  const prefixMatch = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
  return prefixMatch ?? null;
}

/**
 * Browser Web Speech API (`SpeechSynthesis`) voice assistance service.
 *
 * Guarantees non-overlapping playback, priority ordering, duplicate cooldown
 * suppression, graceful handling of unavailable voices, and safe cleanup.
 *
 * NOTE: Offline speech synthesis is NOT guaranteed on web browsers / iOS Safari;
 * voice availability depends on the operating system and browser implementation.
 */
export class SpeechService {
  private readonly synthesis: SpeechSynthesisLike | null;
  private readonly createUtterance: (text: string) => SpeechUtteranceLike;
  private readonly scheduler: AnnouncementScheduler;
  private readonly detectionAdapter: DetectionEventAdapter;
  private readonly now: () => number;

  private language: SupportedLanguageCode;
  private volume: number;
  private enabled: boolean;
  private state: SpeechEngineState;
  private voiceName: string | null = null;
  private voiceAvailable = false;
  private lastSpokenText: string | null = null;
  private lastError: string | null = null;
  private activeUtterance: SpeechUtteranceLike | null = null;
  private playbackToken = 0;

  private readonly listeners = new Set<SpeechStatusListener>();

  constructor(options: SpeechServiceOptions = {}) {
    this.synthesis = options.synthesis !== undefined ? options.synthesis : getDefaultSynthesis();
    this.createUtterance = options.createUtterance ?? defaultCreateUtterance;
    this.scheduler = new AnnouncementScheduler(options.schedulerConfig);
    this.detectionAdapter = new DetectionEventAdapter({
      confidenceThreshold: this.scheduler.getConfig().confidenceThreshold,
      ...options.adapterConfig,
    });
    this.now = options.now ?? defaultNow;

    this.language = options.initialLanguage ?? 'en';
    this.volume = Math.min(1, Math.max(0, options.initialVolume ?? 0.8));
    this.enabled = options.initialEnabled ?? true;
    this.state = this.synthesis ? 'IDLE' : 'UNAVAILABLE';

    if (this.synthesis) {
      this.refreshVoice();
      if ('onvoiceschanged' in this.synthesis) {
        this.synthesis.onvoiceschanged = () => {
          this.refreshVoice();
          this.emit();
        };
      }
    }
  }

  public isSupported(): boolean {
    return this.synthesis !== null;
  }

  public getSnapshot(): SpeechStatusSnapshot {
    return {
      state: this.state,
      supported: this.synthesis !== null,
      enabled: this.enabled,
      activeLocale: LANGUAGE_TO_LOCALE[this.language],
      voiceName: this.voiceName,
      voiceAvailable: this.voiceAvailable,
      queueLength: this.scheduler.getQueueLength(),
      lastSpokenText: this.lastSpokenText,
      lastError: this.lastError,
    };
  }

  public subscribe(listener: SpeechStatusListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public refreshVoice(): void {
    if (!this.synthesis) {
      this.voiceName = null;
      this.voiceAvailable = false;
      return;
    }

    const locale = LANGUAGE_TO_LOCALE[this.language];
    try {
      const voices = this.synthesis.getVoices();
      const match = selectVoiceForLocale(voices, locale);
      this.voiceName = match ? match.name : null;
      this.voiceAvailable = match !== null;
    } catch {
      this.voiceName = null;
      this.voiceAvailable = false;
    }
  }

  public setLanguage(language: SupportedLanguageCode): void {
    if (this.language === language) return;
    this.language = language;
    this.refreshVoice();
    this.cancelAll(true);
  }

  public setVolume(volume01: number): void {
    if (!Number.isFinite(volume01)) return;
    this.volume = Math.min(1, Math.max(0, volume01));
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) {
      this.cancelAll();
    } else {
      this.emit();
    }
  }

  /**
   * Formats meaningful detection events from a `DetectionResult` and schedules
   * them for sequential speech playback.
   */
  public processDetectionResult(
    result: DetectionResult,
    language: SupportedLanguageCode = this.language,
  ): number {
    if (!this.enabled || !this.synthesis) {
      return 0;
    }

    if (language !== this.language) {
      this.setLanguage(language);
    }

    const nowMs = this.now();
    let queued = 0;
    try {
      const announcements = this.detectionAdapter.adapt(result, this.language, nowMs);
      for (const item of announcements) {
        if (this.scheduler.enqueue(item, nowMs)) {
          queued += 1;
        }
      }

      if (queued > 0) {
        this.drainQueue();
        this.emit();
      }
    } catch (error) {
      // Speech failures must never disrupt the caller's detection loop.
      this.state = 'ERROR';
      this.lastError = error instanceof Error ? error.message : 'Speech processing error.';
      this.emit();
      return 0;
    }

    return queued;
  }

  public enqueue(request: AnnouncementRequest): boolean {
    if (!this.enabled || !this.synthesis) {
      return false;
    }

    const accepted = this.scheduler.enqueue(request, this.now());
    if (accepted) {
      this.drainQueue();
      this.emit();
    }
    return accepted;
  }

  private drainQueue(): void {
    if (!this.synthesis || !this.enabled) {
      return;
    }

    if (this.activeUtterance !== null || this.synthesis.speaking === true) {
      return;
    }

    const next = this.scheduler.dequeueNext(this.now());
    if (!next) {
      if (this.state !== 'ERROR') {
        this.state = 'IDLE';
      }
      this.emit();
      return;
    }

    const token = ++this.playbackToken;
    let utterance: SpeechUtteranceLike;

    try {
      utterance = this.createUtterance(next.text);
      utterance.lang = next.locale;
      utterance.volume = this.volume;
      utterance.rate = 1;
      utterance.pitch = 1;

      const voices = this.synthesis.getVoices();
      const matchedVoice = selectVoiceForLocale(voices, next.locale);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
        this.voiceName = matchedVoice.name;
        this.voiceAvailable = true;
      } else {
        this.voiceName = null;
        this.voiceAvailable = false;
      }
    } catch (error) {
      this.state = 'ERROR';
      this.lastError =
        error instanceof Error ? error.message : 'Unable to construct speech utterance.';
      this.emit();
      return;
    }

    this.activeUtterance = utterance;
    this.state = 'SPEAKING';
    this.lastSpokenText = next.text;
    this.lastError = null;

    utterance.onstart = () => {
      if (token !== this.playbackToken) return;
      this.state = 'SPEAKING';
      this.emit();
    };

    utterance.onend = () => {
      if (token !== this.playbackToken) return;
      this.activeUtterance = null;
      this.state = 'IDLE';
      this.drainQueue();
      this.emit();
    };

    utterance.onerror = (event) => {
      if (token !== this.playbackToken) return;
      this.activeUtterance = null;
      if (event?.error === 'canceled' || event?.error === 'interrupted') {
        this.state = 'IDLE';
      } else {
        this.state = 'ERROR';
        this.lastError = event?.error
          ? `Speech synthesis error: ${event.error}`
          : 'Speech synthesis failed.';
      }
      this.drainQueue();
      this.emit();
    };

    try {
      this.synthesis.speak(utterance);
      this.emit();
    } catch (error) {
      this.activeUtterance = null;
      this.state = 'ERROR';
      this.lastError = error instanceof Error ? error.message : 'Speech playback failed.';
      this.emit();
    }
  }

  /**
   * Cancels any active and pending speech announcements.
   */
  public cancelAll(resetCooldowns = false): void {
    this.playbackToken += 1;
    this.activeUtterance = null;

    if (resetCooldowns) {
      this.scheduler.reset();
      this.detectionAdapter.reset();
    } else {
      this.scheduler.clearQueue();
    }

    if (this.synthesis) {
      try {
        this.synthesis.cancel();
      } catch {
        // Ignore browser cancel errors during teardown.
      }
      this.state = 'IDLE';
    } else {
      this.state = 'UNAVAILABLE';
    }

    this.emit();
  }

  /**
   * Tears down listeners, cancels pending/active speech, and resets cooldowns.
   */
  public dispose(): void {
    this.cancelAll(true);
    if (this.synthesis && 'onvoiceschanged' in this.synthesis) {
      this.synthesis.onvoiceschanged = null;
    }
    this.listeners.clear();
  }
}

export const speechService = new SpeechService();
