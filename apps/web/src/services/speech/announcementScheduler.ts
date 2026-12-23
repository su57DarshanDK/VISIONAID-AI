import {
  PRIORITY_RANK,
  type AnnouncementRequest,
  type AnnouncementSchedulerConfig,
} from './speechTypes';

export const DEFAULT_SPEECH_CONFIDENCE_THRESHOLD = 0.5;
export const DEFAULT_ANNOUNCEMENT_COOLDOWN_MS = 4500;
export const DEFAULT_MAX_QUEUE_SIZE = 3;

export const DEFAULT_SCHEDULER_CONFIG: AnnouncementSchedulerConfig = {
  confidenceThreshold: DEFAULT_SPEECH_CONFIDENCE_THRESHOLD,
  cooldownMs: DEFAULT_ANNOUNCEMENT_COOLDOWN_MS,
  maxQueueSize: DEFAULT_MAX_QUEUE_SIZE,
};

/**
 * Priority-based announcement queue with duplicate suppression and cooldown
 * tracking so detection frames never flood the user with overlapping speech.
 */
export class AnnouncementScheduler {
  private readonly config: AnnouncementSchedulerConfig;
  private readonly queue: AnnouncementRequest[] = [];
  private readonly lastAnnouncedAt = new Map<string, number>();

  constructor(config: Partial<AnnouncementSchedulerConfig> = {}) {
    this.config = {
      ...DEFAULT_SCHEDULER_CONFIG,
      ...config,
    };

    if (
      !Number.isFinite(this.config.confidenceThreshold) ||
      this.config.confidenceThreshold < 0 ||
      this.config.confidenceThreshold > 1
    ) {
      throw new RangeError(
        `confidenceThreshold must be in [0, 1], received ${this.config.confidenceThreshold}.`,
      );
    }

    if (!Number.isFinite(this.config.cooldownMs) || this.config.cooldownMs < 0) {
      throw new RangeError(`cooldownMs must be >= 0, received ${this.config.cooldownMs}.`);
    }

    if (!Number.isInteger(this.config.maxQueueSize) || this.config.maxQueueSize < 1) {
      throw new RangeError(
        `maxQueueSize must be a positive integer, received ${this.config.maxQueueSize}.`,
      );
    }
  }

  public getConfig(): AnnouncementSchedulerConfig {
    return this.config;
  }

  public getQueueLength(): number {
    return this.queue.length;
  }

  public getPending(): readonly AnnouncementRequest[] {
    return [...this.queue];
  }

  /**
   * Attempts to enqueue an announcement request.
   * Returns `true` if queued, or `false` if suppressed as duplicate/cooldown.
   */
  public enqueue(request: AnnouncementRequest, nowMs: number = request.createdAtMs): boolean {
    const lastTime = this.lastAnnouncedAt.get(request.key);
    if (lastTime !== undefined && nowMs - lastTime < this.config.cooldownMs) {
      return false;
    }

    if (this.queue.some((item) => item.key === request.key)) {
      return false;
    }

    this.queue.push(request);
    this.queue.sort((a, b) => {
      const priorityDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return a.createdAtMs - b.createdAtMs;
    });

    while (this.queue.length > this.config.maxQueueSize) {
      this.queue.pop();
    }

    return this.queue.includes(request);
  }

  /**
   * Dequeues the highest-priority pending announcement and records its
   * cooldown timestamp. Returns `null` when the queue is empty.
   */
  public dequeueNext(nowMs: number = Date.now()): AnnouncementRequest | null {
    const next = this.queue.shift() ?? null;
    if (!next) {
      return null;
    }
    this.lastAnnouncedAt.set(next.key, nowMs);
    return next;
  }

  /**
   * Clears pending queued announcements without erasing cooldown history.
   */
  public clearQueue(): void {
    this.queue.length = 0;
  }

  /**
   * Clears both pending queue and cooldown history (e.g. when assistance stops).
   */
  public reset(): void {
    this.queue.length = 0;
    this.lastAnnouncedAt.clear();
  }
}
