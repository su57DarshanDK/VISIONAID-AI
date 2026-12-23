import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import { LANGUAGE_TO_LOCALE } from './speechTypes';
import type {
  SpeechRecognitionConstructorLike,
  SpeechRecognitionLike,
  TranscriptListener,
  VoiceInputListener,
  VoiceInputSnapshot,
  VoiceRecognitionState,
} from './voiceCommandTypes';

export interface VoiceInputServiceOptions {
  readonly recognitionConstructor?: SpeechRecognitionConstructorLike | null;
  readonly initialLanguage?: SupportedLanguageCode;
}

function getDefaultRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Browser voice-input wrapper over `SpeechRecognition` / `webkitSpeechRecognition`.
 *
 * Gracefully reports `UNAVAILABLE` when the browser (e.g., certain iOS Safari
 * versions or restricted WebViews) does not support the API. Uses single-shot
 * recognition (`continuous = false`) so the microphone is not left open
 * continuously.
 *
 * NOTE: Offline speech recognition is NOT guaranteed by browser APIs.
 */
export class VoiceInputService {
  private readonly recognitionCtor: SpeechRecognitionConstructorLike | null;
  private recognition: SpeechRecognitionLike | null = null;
  private language: SupportedLanguageCode;
  private state: VoiceRecognitionState;
  private lastTranscript: string | null = null;
  private lastError: string | null = null;

  private readonly statusListeners = new Set<VoiceInputListener>();
  private readonly transcriptListeners = new Set<TranscriptListener>();

  constructor(options: VoiceInputServiceOptions = {}) {
    this.recognitionCtor =
      options.recognitionConstructor !== undefined
        ? options.recognitionConstructor
        : getDefaultRecognitionConstructor();
    this.language = options.initialLanguage ?? 'en';
    this.state = this.recognitionCtor ? 'IDLE' : 'UNAVAILABLE';
  }

  public isSupported(): boolean {
    return this.recognitionCtor !== null;
  }

  public getSnapshot(): VoiceInputSnapshot {
    return {
      state: this.state,
      supported: this.recognitionCtor !== null,
      activeLocale: LANGUAGE_TO_LOCALE[this.language],
      lastTranscript: this.lastTranscript,
      lastError: this.lastError,
    };
  }

  public subscribe(listener: VoiceInputListener): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public onTranscript(listener: TranscriptListener): () => void {
    this.transcriptListeners.add(listener);
    return () => {
      this.transcriptListeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.statusListeners) {
      listener(snap);
    }
  }

  public setLanguage(language: SupportedLanguageCode): void {
    if (this.language === language) return;
    this.language = language;
    if (this.state === 'LISTENING') {
      this.abort();
    } else {
      this.emit();
    }
  }

  public startListening(): boolean {
    if (!this.recognitionCtor) {
      this.state = 'UNAVAILABLE';
      this.lastError = 'Voice recognition is not supported in this browser.';
      this.emit();
      return false;
    }

    if (this.state === 'LISTENING') {
      return true;
    }

    this.cleanupRecognition();

    let instance: SpeechRecognitionLike;
    try {
      instance = new this.recognitionCtor();
    } catch (error) {
      this.state = 'ERROR';
      this.lastError =
        error instanceof Error ? error.message : 'Unable to initialize speech recognition.';
      this.emit();
      return false;
    }

    instance.lang = LANGUAGE_TO_LOCALE[this.language];
    instance.continuous = false;
    instance.interimResults = false;
    instance.maxAlternatives = 1;

    instance.onstart = () => {
      if (this.recognition !== instance) return;
      this.state = 'LISTENING';
      this.lastError = null;
      this.emit();
    };

    instance.onresult = (event) => {
      if (this.recognition !== instance) return;
      const firstResult = event.results[0];
      const alternative = firstResult?.[0];
      const transcript = alternative?.transcript?.trim() ?? '';
      if (transcript.length > 0) {
        this.lastTranscript = transcript;
        this.emit();
        for (const listener of this.transcriptListeners) {
          listener(transcript);
        }
      }
    };

    instance.onerror = (event) => {
      if (this.recognition !== instance) return;
      const code = event?.error ?? 'unknown';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.state = 'PERMISSION_DENIED';
        this.lastError = 'Microphone permission was denied for voice commands.';
      } else if (code === 'aborted') {
        this.state = 'IDLE';
        this.lastError = null;
      } else {
        this.state = 'ERROR';
        this.lastError = event?.message || `Voice recognition error: ${code}`;
      }
      this.emit();
    };

    instance.onend = () => {
      if (this.recognition !== instance) return;
      this.recognition = null;
      if (this.state === 'LISTENING') {
        this.state = 'IDLE';
      }
      this.emit();
    };

    this.recognition = instance;
    try {
      instance.start();
      return true;
    } catch (error) {
      this.cleanupRecognition();
      this.state = 'ERROR';
      this.lastError =
        error instanceof Error ? error.message : 'Failed to start voice recognition.';
      this.emit();
      return false;
    }
  }

  public stopListening(): void {
    if (!this.recognition) return;
    try {
      this.recognition.stop();
    } catch {
      this.cleanupRecognition();
      if (this.state === 'LISTENING') {
        this.state = 'IDLE';
        this.emit();
      }
    }
  }

  public abort(): void {
    const active = this.recognition;
    this.cleanupRecognition();
    if (active) {
      try {
        active.abort();
      } catch {
        // Ignore browser abort errors during teardown.
      }
    }
    this.state = this.recognitionCtor ? 'IDLE' : 'UNAVAILABLE';
    this.emit();
  }

  private cleanupRecognition(): void {
    if (!this.recognition) return;
    this.recognition.onstart = null;
    this.recognition.onend = null;
    this.recognition.onresult = null;
    this.recognition.onerror = null;
    this.recognition = null;
  }

  public dispose(): void {
    this.abort();
    this.statusListeners.clear();
    this.transcriptListeners.clear();
  }
}

export const voiceInputService = new VoiceInputService();
