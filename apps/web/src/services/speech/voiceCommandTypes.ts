import type { SpeechLocale } from './speechTypes';

export type VoiceCommandIntent =
  | 'ASSIST_ROAD'
  | 'DESCRIBE_SCENE'
  | 'DESCRIBE_LEFT'
  | 'DESCRIBE_RIGHT'
  | 'CHECK_OBSTACLE_AHEAD'
  | 'READ_TEXT'
  | 'FIND_OBJECT'
  | 'CANCEL_SEARCH'
  | 'REPEAT_LAST'
  | 'STOP_SPEAKING'
  | 'START_ASSISTANCE'
  | 'STOP_ASSISTANCE'
  | 'CONFIRM_STOP_ASSISTANCE'
  | 'UNKNOWN';

export type MicrophonePermissionState =
  'NOT_REQUESTED' | 'REQUESTING' | 'GRANTED' | 'DENIED' | 'UNAVAILABLE' | 'ERROR';

export interface SearchTarget {
  readonly classId: number;
  readonly label: string;
}

export interface ParsedVoiceCommand {
  readonly intent: VoiceCommandIntent;
  readonly rawTranscript: string;
  readonly target?: SearchTarget;
}

export type VoiceRecognitionState =
  'IDLE' | 'LISTENING' | 'UNAVAILABLE' | 'PERMISSION_DENIED' | 'ERROR';

export interface VoiceInputSnapshot {
  readonly state: VoiceRecognitionState;
  readonly supported: boolean;
  readonly activeLocale: SpeechLocale;
  readonly lastTranscript: string | null;
  readonly lastError: string | null;
}

export type VoiceInputListener = (snapshot: VoiceInputSnapshot) => void;
export type TranscriptListener = (transcript: string) => void;

/**
 * Minimal structural interfaces over `SpeechRecognition` / `webkitSpeechRecognition`
 * so unit tests can mock browser voice input deterministically.
 */
export interface SpeechRecognitionResultAlternativeLike {
  readonly transcript: string;
  readonly confidence?: number;
}

export interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<{
    readonly [index: number]: SpeechRecognitionResultAlternativeLike | undefined;
    readonly isFinal?: boolean;
  }>;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
  readonly message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type SpeechRecognitionConstructorLike = new () => SpeechRecognitionLike;
