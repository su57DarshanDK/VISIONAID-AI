import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import type { Detection } from '../detection/detectionTypes';
import type { SpatialResult } from '../spatial/spatialTypes';
import { formatDetectionAnnouncements, getDisplayObjectLabel } from './announcementFormatter';
import { DEFAULT_SPEECH_CONFIDENCE_THRESHOLD } from './announcementScheduler';
import { formatDirectionalAssistance } from './spatialSpeechFormatter';
import type { SpeechService } from './speechService';
import { LANGUAGE_TO_LOCALE } from './speechTypes';
import type { ParsedVoiceCommand, SearchTarget } from './voiceCommandTypes';

export const DEFAULT_SEARCH_COOLDOWN_MS = 5000;
export const STOP_CONFIRM_WINDOW_MS = 10000;

export interface CommandExecutionContext {
  readonly language: SupportedLanguageCode;
  readonly latestDetections: readonly Detection[];
  readonly spatialResult?: SpatialResult | null;
  readonly cameraActive?: boolean;
  readonly detectionHealthy?: boolean;
  readonly confidenceThreshold?: number;
  readonly onStartAssistance: () => void;
  readonly onStopAssistance: () => void;
  readonly nowMs?: number;
}

export interface CommandExecutionResult {
  readonly handled: boolean;
  readonly feedbackText: string;
  readonly awaitingStopConfirmation: boolean;
  readonly activeSearchTarget: SearchTarget | null;
}

/**
 * Generates a concise, factual summary of currently visible detections.
 * Groups duplicate classes, respects confidence threshold, and never invents
 * objects, distances, or walking-path safety claims.
 */
export function summarizeCurrentDetections(
  detections: readonly Detection[],
  language: SupportedLanguageCode,
  confidenceThreshold: number = DEFAULT_SPEECH_CONFIDENCE_THRESHOLD,
): string {
  const items = formatDetectionAnnouncements(detections, language, confidenceThreshold);
  if (items.length === 0) {
    if (language === 'kn') return 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ವಸ್ತುಗಳು ಕಾಣಿಸುತ್ತಿಲ್ಲ';
    if (language === 'hi') return 'अभी कोई वस्तु नहीं दिख रही है';
    return 'No objects currently detected';
  }
  return items
    .slice(0, 4)
    .map((item) => item.text)
    .join(', ');
}

/**
 * Deterministic voice-command executor reusing the existing `SpeechService`.
 * Never creates a second speech engine, never uses cloud LLMs, and requires
 * explicit confirmation before stopping active assistance via voice.
 */
export class VoiceCommandExecutor {
  private readonly speech: SpeechService;
  private activeSearchTarget: SearchTarget | null = null;
  private lastSearchAnnouncedMs: number | null = null;
  private pendingStopConfirmUntilMs: number | null = null;

  constructor(speech: SpeechService) {
    this.speech = speech;
  }

  public getActiveSearchTarget(): SearchTarget | null {
    return this.activeSearchTarget;
  }

  public isAwaitingStopConfirmation(nowMs: number = Date.now()): boolean {
    return this.pendingStopConfirmUntilMs !== null && nowMs <= this.pendingStopConfirmUntilMs;
  }

  public cancelSearch(): void {
    this.activeSearchTarget = null;
    this.lastSearchAnnouncedMs = null;
  }

  public reset(): void {
    this.activeSearchTarget = null;
    this.lastSearchAnnouncedMs = null;
    this.pendingStopConfirmUntilMs = null;
  }

  private speakImmediate(
    key: string,
    text: string,
    language: SupportedLanguageCode,
    nowMs: number,
  ): void {
    this.speech.enqueue({
      id: `cmd-${key}-${nowMs}`,
      key: `cmd:${key}:${nowMs}`,
      text,
      locale: LANGUAGE_TO_LOCALE[language],
      priority: 'high',
      createdAtMs: nowMs,
    });
  }

  public execute(
    command: ParsedVoiceCommand,
    context: CommandExecutionContext,
  ): CommandExecutionResult {
    const nowMs = context.nowMs ?? Date.now();
    const threshold = context.confidenceThreshold ?? DEFAULT_SPEECH_CONFIDENCE_THRESHOLD;
    const { language } = context;
    const cameraActive = context.cameraActive ?? true;
    const detectionHealthy = context.detectionHealthy ?? true;

    if (command.intent === 'STOP_SPEAKING') {
      this.speech.cancelAll(false);
      return {
        handled: true,
        feedbackText:
          language === 'kn'
            ? 'ಮಾತು ನಿಲ್ಲಿಸಲಾಗಿದೆ'
            : language === 'hi'
              ? 'बोलना रोका गया'
              : 'Speech stopped',
        awaitingStopConfirmation: this.isAwaitingStopConfirmation(nowMs),
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (command.intent === 'ASSIST_ROAD') {
      this.pendingStopConfirmUntilMs = null;
      if (!cameraActive) {
        context.onStartAssistance();
      }
      const text =
        language === 'kn'
          ? 'ಮುಂದಿನ ನೋಟವನ್ನು ಪರಿಶೀಲಿಸುತ್ತಿದ್ದೇನೆ. ಅಡಚಣೆ ಕಂಡರೆ ಎಚ್ಚರಿಸುತ್ತೇನೆ.'
          : language === 'hi'
            ? 'मैं सामने का दृश्य देख रहा हूँ। कोई बाधा दिखने पर सूचित करूँगा।'
            : "I'm checking the view ahead. I'll alert you when I detect a possible obstacle.";
      this.speakImmediate('assist-road', text, language, nowMs);
      return {
        handled: true,
        feedbackText: text,
        awaitingStopConfirmation: false,
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (command.intent === 'READ_TEXT') {
      const text =
        language === 'kn'
          ? 'ಪಠ್ಯ ಓದುವ ಸೌಲಭ್ಯ ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ.'
          : language === 'hi'
            ? 'टेक्स्ट पढ़ने की सुविधा अभी उपलब्ध नहीं है।'
            : 'Text reading is not implemented in this prototype yet.';
      this.speakImmediate('read-text', text, language, nowMs);
      return {
        handled: true,
        feedbackText: text,
        awaitingStopConfirmation: this.isAwaitingStopConfirmation(nowMs),
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (
      command.intent === 'DESCRIBE_LEFT' ||
      command.intent === 'DESCRIBE_RIGHT' ||
      command.intent === 'CHECK_OBSTACLE_AHEAD'
    ) {
      const sectorFilter =
        command.intent === 'DESCRIBE_LEFT'
          ? 'left'
          : command.intent === 'DESCRIBE_RIGHT'
            ? 'right'
            : 'ahead';
      const text = formatDirectionalAssistance(context.latestDetections, language, {
        sectorFilter,
        cameraActive,
        detectionHealthy,
        spatialResult: context.spatialResult,
        confidenceThreshold: threshold,
      });
      this.speakImmediate(command.intent.toLowerCase(), text, language, nowMs);
      return {
        handled: true,
        feedbackText: text,
        awaitingStopConfirmation: this.isAwaitingStopConfirmation(nowMs),
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (command.intent === 'DESCRIBE_SCENE') {
      const summary = summarizeCurrentDetections(context.latestDetections, language, threshold);
      this.speakImmediate('describe', summary, language, nowMs);
      return {
        handled: true,
        feedbackText: summary,
        awaitingStopConfirmation: this.isAwaitingStopConfirmation(nowMs),
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (command.intent === 'FIND_OBJECT' && command.target) {
      this.activeSearchTarget = command.target;
      this.lastSearchAnnouncedMs = null;
      const displayLabel = getDisplayObjectLabel(command.target.label, language);
      const foundNow = context.latestDetections.some(
        (d) => d.classId === command.target!.classId && d.confidence >= threshold,
      );
      const text = foundNow
        ? language === 'kn'
          ? `${displayLabel} ಕಾಣಿಸಿದೆ`
          : language === 'hi'
            ? `${displayLabel} दिखा`
            : `${displayLabel} detected`
        : language === 'kn'
          ? `${displayLabel} ಹುಡುಕಲಾಗುತ್ತಿದೆ`
          : language === 'hi'
            ? `${displayLabel} खोज रहे हैं`
            : `Searching for ${displayLabel}`;
      if (foundNow) {
        this.lastSearchAnnouncedMs = nowMs;
      }
      this.speakImmediate('find', text, language, nowMs);
      return {
        handled: true,
        feedbackText: text,
        awaitingStopConfirmation: this.isAwaitingStopConfirmation(nowMs),
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (command.intent === 'CANCEL_SEARCH') {
      this.cancelSearch();
      const text =
        language === 'kn'
          ? 'ಹುಡುಕಾಟ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ'
          : language === 'hi'
            ? 'खोज रद्द की गई'
            : 'Search canceled';
      this.speakImmediate('cancel-search', text, language, nowMs);
      return {
        handled: true,
        feedbackText: text,
        awaitingStopConfirmation: this.isAwaitingStopConfirmation(nowMs),
        activeSearchTarget: null,
      };
    }

    if (command.intent === 'REPEAT_LAST') {
      const last = this.speech.getSnapshot().lastSpokenText;
      const text =
        last ??
        (language === 'kn'
          ? 'ಮರುಹೇಳಲು ಏನೂ ಇಲ್ಲ'
          : language === 'hi'
            ? 'दोहराने के लिए कुछ नहीं है'
            : 'Nothing to repeat yet');
      this.speakImmediate('repeat', text, language, nowMs);
      return {
        handled: true,
        feedbackText: text,
        awaitingStopConfirmation: this.isAwaitingStopConfirmation(nowMs),
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (command.intent === 'START_ASSISTANCE') {
      this.pendingStopConfirmUntilMs = null;
      context.onStartAssistance();
      const text =
        language === 'kn'
          ? 'ಸಹಾಯ ಪ್ರಾರಂಭಿಸಲಾಗುತ್ತಿದೆ'
          : language === 'hi'
            ? 'सहायता शुरू हो रही है'
            : 'Starting assistance';
      this.speakImmediate('start', text, language, nowMs);
      return {
        handled: true,
        feedbackText: text,
        awaitingStopConfirmation: false,
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (command.intent === 'STOP_ASSISTANCE') {
      if (this.isAwaitingStopConfirmation(nowMs)) {
        this.pendingStopConfirmUntilMs = null;
        this.cancelSearch();
        context.onStopAssistance();
        return {
          handled: true,
          feedbackText:
            language === 'kn'
              ? 'ಸಹಾಯ ನಿಲ್ಲಿಸಲಾಗಿದೆ'
              : language === 'hi'
                ? 'सहायता बंद की गई'
                : 'Assistance stopped',
          awaitingStopConfirmation: false,
          activeSearchTarget: null,
        };
      }

      this.pendingStopConfirmUntilMs = nowMs + STOP_CONFIRM_WINDOW_MS;
      const confirmPrompt =
        language === 'kn'
          ? 'ಸಹಾಯ ನಿಲ್ಲಿಸಲು ಮತ್ತೆ ಹೇಳಿ ಅಥವಾ ಬಟನ್ ಒತ್ತಿರಿ'
          : language === 'hi'
            ? 'रोकने की पुष्टि के लिए फिर बोलें या बटन दबाएँ'
            : 'Say confirm stop or tap Stop Assistance to confirm';
      this.speakImmediate('confirm-stop-prompt', confirmPrompt, language, nowMs);
      return {
        handled: true,
        feedbackText: confirmPrompt,
        awaitingStopConfirmation: true,
        activeSearchTarget: this.activeSearchTarget,
      };
    }

    if (command.intent === 'CONFIRM_STOP_ASSISTANCE' && this.isAwaitingStopConfirmation(nowMs)) {
      this.pendingStopConfirmUntilMs = null;
      this.cancelSearch();
      context.onStopAssistance();
      return {
        handled: true,
        feedbackText:
          language === 'kn'
            ? 'ಸಹಾಯ ನಿಲ್ಲಿಸಲಾಗಿದೆ'
            : language === 'hi'
              ? 'सहायता बंद की गई'
              : 'Assistance stopped',
        awaitingStopConfirmation: false,
        activeSearchTarget: null,
      };
    }

    const unknownText =
      language === 'kn'
        ? 'ಆದೇಶ ಗುರುತಿಸಲಾಗಲಿಲ್ಲ'
        : language === 'hi'
          ? 'आदेश समझ नहीं आया'
          : 'Command not recognized';
    this.speakImmediate('unknown', unknownText, language, nowMs);
    return {
      handled: false,
      feedbackText: unknownText,
      awaitingStopConfirmation: this.isAwaitingStopConfirmation(nowMs),
      activeSearchTarget: this.activeSearchTarget,
    };
  }

  /**
   * Checks whether an active search target appears in the latest frame and
   * announces it at most once per `DEFAULT_SEARCH_COOLDOWN_MS`.
   */
  public notifyDetectionFrame(
    detections: readonly Detection[],
    language: SupportedLanguageCode,
    confidenceThreshold: number = DEFAULT_SPEECH_CONFIDENCE_THRESHOLD,
    nowMs: number = Date.now(),
  ): boolean {
    const target = this.activeSearchTarget;
    if (!target) return false;

    const matched = detections.some(
      (d) => d.classId === target.classId && d.confidence >= confidenceThreshold,
    );
    if (!matched) return false;

    if (
      this.lastSearchAnnouncedMs !== null &&
      nowMs - this.lastSearchAnnouncedMs < DEFAULT_SEARCH_COOLDOWN_MS
    ) {
      return false;
    }

    this.lastSearchAnnouncedMs = nowMs;
    const displayLabel = getDisplayObjectLabel(target.label, language);
    const text =
      language === 'kn'
        ? `${displayLabel} ಕಾಣಿಸಿದೆ`
        : language === 'hi'
          ? `${displayLabel} दिखा`
          : `${displayLabel} detected`;
    this.speakImmediate(`found-${target.classId}`, text, language, nowMs);
    return true;
  }
}
