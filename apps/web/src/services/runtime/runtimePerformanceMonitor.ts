export interface RuntimePerformanceSnapshot {
  readonly frameArrivalIntervalMs: number | null;
  readonly objectInferenceMs: number;
  readonly depthInferenceMs: number;
  readonly hazardInferenceMs: number;
  readonly processingFps: number;
  readonly droppedFrames: number;
  readonly staleResults: number;
  readonly queueDepth: number;
  readonly overlapPreventedCount: number;
  readonly modelInitTimeMs: Record<string, number>;
  readonly memoryUsedMb: number | null;
  readonly speechQueueLength: number;
  readonly warningsEmitted: number;
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
  };
}

export class RuntimePerformanceMonitor {
  private lastFrameTimestampMs: number | null = null;
  private frameArrivalIntervalMs: number | null = null;
  private objectInferenceMs = 0;
  private depthInferenceMs = 0;
  private hazardInferenceMs = 0;
  private processingFps = 0;
  private droppedFrames = 0;
  private staleResults = 0;
  private queueDepth = 0;
  private overlapPreventedCount = 0;
  private modelInitTimeMs: Record<string, number> = {};
  private speechQueueLength = 0;
  private warningsEmitted = 0;

  public recordFrameArrival(timestampMs: number): void {
    if (this.lastFrameTimestampMs !== null) {
      this.frameArrivalIntervalMs = Math.max(0, timestampMs - this.lastFrameTimestampMs);
    }
    this.lastFrameTimestampMs = timestampMs;
  }

  public recordObjectInference(latencyMs: number, fps: number): void {
    this.objectInferenceMs = latencyMs;
    this.processingFps = fps;
  }

  public recordDepthInference(latencyMs: number): void {
    this.depthInferenceMs = latencyMs;
  }

  public recordHazardInference(latencyMs: number): void {
    this.hazardInferenceMs = latencyMs;
  }

  public recordDroppedFrame(count = 1): void {
    this.droppedFrames += count;
  }

  public recordStaleResult(count = 1): void {
    this.staleResults += count;
  }

  public recordOverlapPrevented(count = 1): void {
    this.overlapPreventedCount += count;
  }

  public setQueueDepth(depth: number): void {
    this.queueDepth = Math.max(0, depth);
  }

  public recordModelInitTime(modelId: string, durationMs: number): void {
    this.modelInitTimeMs = { ...this.modelInitTimeMs, [modelId]: durationMs };
  }

  public recordSpeechActivity(queueLength: number, warningsEmittedDelta = 0): void {
    this.speechQueueLength = Math.max(0, queueLength);
    this.warningsEmitted += Math.max(0, warningsEmittedDelta);
  }

  public getMemoryUsedMb(): number | null {
    const perf = globalThis.performance as PerformanceWithMemory | undefined;
    const used = perf?.memory?.usedJSHeapSize;
    if (typeof used === 'number' && Number.isFinite(used)) {
      return Math.round((used / (1024 * 1024)) * 10) / 10;
    }
    return null;
  }

  public getSnapshot(): RuntimePerformanceSnapshot {
    return {
      frameArrivalIntervalMs: this.frameArrivalIntervalMs,
      objectInferenceMs: this.objectInferenceMs,
      depthInferenceMs: this.depthInferenceMs,
      hazardInferenceMs: this.hazardInferenceMs,
      processingFps: this.processingFps,
      droppedFrames: this.droppedFrames,
      staleResults: this.staleResults,
      queueDepth: this.queueDepth,
      overlapPreventedCount: this.overlapPreventedCount,
      modelInitTimeMs: { ...this.modelInitTimeMs },
      memoryUsedMb: this.getMemoryUsedMb(),
      speechQueueLength: this.speechQueueLength,
      warningsEmitted: this.warningsEmitted,
    };
  }

  public reset(): void {
    this.lastFrameTimestampMs = null;
    this.frameArrivalIntervalMs = null;
    this.objectInferenceMs = 0;
    this.depthInferenceMs = 0;
    this.hazardInferenceMs = 0;
    this.processingFps = 0;
    this.droppedFrames = 0;
    this.staleResults = 0;
    this.queueDepth = 0;
    this.overlapPreventedCount = 0;
    this.speechQueueLength = 0;
    this.warningsEmitted = 0;
  }
}
