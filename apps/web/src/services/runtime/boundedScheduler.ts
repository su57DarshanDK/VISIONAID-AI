import type { RuntimePerformanceMonitor } from './runtimePerformanceMonitor';

export interface BoundedTaskConfig {
  readonly taskId: string;
  readonly minIntervalMs: number;
  readonly maxFrameAgeMs: number;
}

/**
 * Centralized bounded inference scheduler preventing overlapping runs for the
 * same model session, rejecting stale frames, and prioritizing stop/cleanup.
 */
export class BoundedInferenceScheduler {
  private readonly inFlight = new Set<string>();
  private readonly lastRunAtMs = new Map<string, number>();
  private stopped = false;
  private readonly nowFn: () => number;
  private readonly monitor?: RuntimePerformanceMonitor;

  constructor(
    options: {
      readonly nowFn?: () => number;
      readonly monitor?: RuntimePerformanceMonitor;
    } = {},
  ) {
    this.nowFn = options.nowFn ?? (() => performance.now());
    this.monitor = options.monitor;
  }

  public stop(): void {
    this.stopped = true;
    this.inFlight.clear();
    this.monitor?.setQueueDepth(0);
  }

  public resume(): void {
    this.stopped = false;
  }

  public isStopped(): boolean {
    return this.stopped;
  }

  public isTaskRunning(taskId: string): boolean {
    return this.inFlight.has(taskId);
  }

  public async runBounded<T>(
    config: BoundedTaskConfig,
    frameTimestampMs: number,
    fn: () => Promise<T>,
  ): Promise<{ readonly executed: boolean; readonly value: T | null; readonly reason?: string }> {
    if (this.stopped) {
      return { executed: false, value: null, reason: 'stopped' };
    }

    const now = this.nowFn();
    if (now - frameTimestampMs > config.maxFrameAgeMs) {
      this.monitor?.recordStaleResult();
      return { executed: false, value: null, reason: 'stale_frame' };
    }

    if (this.inFlight.has(config.taskId)) {
      this.monitor?.recordOverlapPrevented();
      this.monitor?.recordDroppedFrame();
      return { executed: false, value: null, reason: 'overlap_prevented' };
    }

    const lastAt = this.lastRunAtMs.get(config.taskId);
    if (lastAt !== undefined && now - lastAt < config.minIntervalMs) {
      this.monitor?.recordDroppedFrame();
      return { executed: false, value: null, reason: 'throttled' };
    }

    this.inFlight.add(config.taskId);
    this.lastRunAtMs.set(config.taskId, now);
    this.monitor?.setQueueDepth(this.inFlight.size);

    try {
      const value = await fn();
      if (this.stopped || this.nowFn() - frameTimestampMs > config.maxFrameAgeMs) {
        this.monitor?.recordStaleResult();
        return { executed: false, value: null, reason: 'stale_result' };
      }
      return { executed: true, value };
    } finally {
      this.inFlight.delete(config.taskId);
      this.monitor?.setQueueDepth(this.inFlight.size);
    }
  }
}
