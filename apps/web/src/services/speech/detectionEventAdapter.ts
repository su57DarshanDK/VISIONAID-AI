import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import type { DetectionResult } from '../detection/detectionTypes';
import { formatDetectionAnnouncements } from './announcementFormatter';
import {
  LANGUAGE_TO_LOCALE,
  PRIORITY_RANK,
  type AnnouncementRequest,
  type SpeechPriority,
} from './speechTypes';

export interface DetectionEventAdapterConfig {
  readonly confidenceThreshold: number;
  readonly absenceResetMs: number;
  readonly absenceResetFrames: number;
  readonly minGlobalIntervalMs: number;
  readonly maxItemsPerMessage: number;
}

export const DEFAULT_ADAPTER_CONFIG: DetectionEventAdapterConfig = {
  confidenceThreshold: 0.5,
  absenceResetMs: 2500,
  absenceResetFrames: 4,
  minGlobalIntervalMs: 1800,
  maxItemsPerMessage: 2,
};

interface ClassPresenceState {
  lastSeenMs: number;
  lastSeenFrame: number;
  announced: boolean;
}

/**
 * Stateful adapter converting continuous `DetectionResult` frames into
 * meaningful, concise `AnnouncementRequest` events.
 *
 * - Announces newly appearing object classes.
 * - Suppresses persistent objects that stay in view across frames.
 * - Detects disappearance (via both frame-gap and time-gap thresholds) so
 *   reappearing objects can be announced again.
 * - Groups simultaneous new objects into short messages (`maxItemsPerMessage`).
 * - Limits global announcement frequency while never letting low-priority
 *   throttling block high-priority events.
 */
export class DetectionEventAdapter {
  private readonly config: DetectionEventAdapterConfig;
  private readonly presenceByClass = new Map<number, ClassPresenceState>();
  private frameIndex = 0;
  private lastEmitMs: number | null = null;
  private lastLanguage: SupportedLanguageCode | null = null;

  constructor(config: Partial<DetectionEventAdapterConfig> = {}) {
    this.config = {
      ...DEFAULT_ADAPTER_CONFIG,
      ...config,
    };
  }

  public getConfig(): DetectionEventAdapterConfig {
    return this.config;
  }

  public getTrackedClassIds(): readonly number[] {
    return [...this.presenceByClass.keys()];
  }

  public reset(): void {
    this.presenceByClass.clear();
    this.frameIndex = 0;
    this.lastEmitMs = null;
    this.lastLanguage = null;
  }

  /**
   * Adapts a single frame's `DetectionResult` into zero or more prioritized
   * `AnnouncementRequest` items (typically one grouped concise message).
   */
  public adapt(
    result: DetectionResult,
    language: SupportedLanguageCode,
    nowMs: number = Date.now(),
  ): AnnouncementRequest[] {
    if (this.lastLanguage !== null && this.lastLanguage !== language) {
      // Language changed: reset presence so active objects can be announced in the new language.
      this.presenceByClass.clear();
      this.lastEmitMs = null;
    }
    this.lastLanguage = language;

    this.frameIndex += 1;

    const grouped = formatDetectionAnnouncements(
      result.detections,
      language,
      this.config.confidenceThreshold,
      nowMs,
    );

    const presentClassIds = new Set<number>();
    const newlyDetected: AnnouncementRequest[] = [];

    for (const item of grouped) {
      if (item.classId === undefined) continue;
      presentClassIds.add(item.classId);

      const existing = this.presenceByClass.get(item.classId);
      if (!existing) {
        this.presenceByClass.set(item.classId, {
          lastSeenMs: nowMs,
          lastSeenFrame: this.frameIndex,
          announced: true,
        });
        newlyDetected.push(item);
      } else {
        existing.lastSeenMs = nowMs;
        existing.lastSeenFrame = this.frameIndex;
        if (!existing.announced) {
          existing.announced = true;
          newlyDetected.push(item);
        }
      }
    }

    // Prune classes that have remained absent long enough to count as disappeared.
    for (const [classId, state] of this.presenceByClass.entries()) {
      if (presentClassIds.has(classId)) continue;
      const missingFrames = this.frameIndex - state.lastSeenFrame;
      const missingMs = nowMs - state.lastSeenMs;
      if (
        missingFrames >= this.config.absenceResetFrames ||
        missingMs >= this.config.absenceResetMs
      ) {
        this.presenceByClass.delete(classId);
      }
    }

    if (newlyDetected.length === 0) {
      return [];
    }

    const hasHighPriority = newlyDetected.some((item) => item.priority === 'high');
    const withinGlobalInterval =
      this.lastEmitMs !== null && nowMs - this.lastEmitMs < this.config.minGlobalIntervalMs;

    // Never let the global frequency throttle block high-priority events.
    if (withinGlobalInterval && !hasHighPriority) {
      // Mark non-emitted classes back as unannounced so they can speak once the interval clears.
      for (const item of newlyDetected) {
        if (item.classId !== undefined) {
          const entry = this.presenceByClass.get(item.classId);
          if (entry) {
            entry.announced = false;
          }
        }
      }
      return [];
    }

    newlyDetected.sort((a, b) => {
      const priorityDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return (b.confidence ?? 0) - (a.confidence ?? 0);
    });

    const selected = newlyDetected.slice(0, this.config.maxItemsPerMessage);
    // Any overflow classes remain tracked as seen; keep announced=true only for emitted ones.
    for (let i = this.config.maxItemsPerMessage; i < newlyDetected.length; i++) {
      const skipped = newlyDetected[i];
      if (skipped?.classId !== undefined) {
        const entry = this.presenceByClass.get(skipped.classId);
        if (entry) {
          entry.announced = false;
        }
      }
    }

    this.lastEmitMs = nowMs;

    if (selected.length === 1) {
      return selected;
    }

    const highestPriority: SpeechPriority = selected.reduce<SpeechPriority>(
      (acc, cur) => (PRIORITY_RANK[cur.priority] > PRIORITY_RANK[acc] ? cur.priority : acc),
      'low',
    );
    const highestConfidence = selected.reduce((max, cur) => Math.max(max, cur.confidence ?? 0), 0);
    const groupKey = selected
      .map((item) => item.key)
      .sort()
      .join('+');

    return [
      {
        id: `ann-group-${nowMs}`,
        key: groupKey,
        text: selected.map((item) => item.text).join(', '),
        locale: LANGUAGE_TO_LOCALE[language],
        priority: highestPriority,
        createdAtMs: nowMs,
        confidence: highestConfidence,
      },
    ];
  }
}
