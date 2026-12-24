import type { HazardModelService } from './hazardModelService';
import type { HazardDetectionResult, HazardEngineStatus } from './hazardTypes';

export interface HazardOrchestratorOptions {
  readonly maxFrameAgeMs?: number;
  readonly minIntervalMs?: number;
  readonly nowFn?: () => number;
}

export class HazardOrchestrator {
  private readonly service: HazardModelService;
  private readonly maxFrameAgeMs: number;
  private readonly minIntervalMs: number;
  private readonly nowFn: () => number;

  private enabled = false;
  private inFlight = false;
  private lastRunAtMs = 0;
  private framesProcessed = 0;
  private framesDropped = 0;
  private staleResultsDropped = 0;
  private lastInferenceMs = 0;
  private fps = 0;

  constructor(service: HazardModelService, options: HazardOrchestratorOptions = {}) {
    this.service = service;
    this.maxFrameAgeMs = options.maxFrameAgeMs ?? 600;
    this.minIntervalMs = options.minIntervalMs ?? 200;
    this.nowFn = options.nowFn ?? (() => performance.now());
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.service.pause();
    } else {
      this.service.resume();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getStatus(): HazardEngineStatus {
    return {
      state: this.service.getState(),
      availability: this.service.getAvailability(),
      validationStatus: this.service.getValidationStatus(),
      lastError: this.service.getLastError(),
      framesProcessed: this.framesProcessed,
      framesDropped: this.framesDropped,
      staleResultsDropped: this.staleResultsDropped,
      lastInferenceMs: this.lastInferenceMs,
      fps: this.fps,
    };
  }

  /**
   * Processes a shared RGBA frame asynchronously without blocking general
   * object detection or creating a second camera stream.
   */
  public async processSharedFrame(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    frameId: number,
    frameTimestampMs: number,
  ): Promise<HazardDetectionResult | null> {
    if (!this.enabled || !this.service.isReadyForInference()) {
      return null;
    }

    const now = this.nowFn();
    if (now - frameTimestampMs > this.maxFrameAgeMs) {
      this.staleResultsDropped += 1;
      return null;
    }

    if (this.inFlight || (this.lastRunAtMs > 0 && now - this.lastRunAtMs < this.minIntervalMs)) {
      this.framesDropped += 1;
      return null;
    }

    this.inFlight = true;
    this.lastRunAtMs = now;

    try {
      const result = await this.service.detectRgbaFrame(
        rgba,
        width,
        height,
        frameId,
        frameTimestampMs,
      );
      if (!result) {
        return null;
      }

      const finishedAt = this.nowFn();
      if (finishedAt - frameTimestampMs > this.maxFrameAgeMs) {
        this.staleResultsDropped += 1;
        return null;
      }

      this.framesProcessed += 1;
      this.lastInferenceMs = result.inferenceTimeMs;
      const elapsedSec = Math.max(0.001, result.totalTimeMs / 1000);
      this.fps = Math.round((1 / elapsedSec) * 10) / 10;
      return result;
    } finally {
      this.inFlight = false;
    }
  }

  public async dispose(): Promise<void> {
    this.enabled = false;
    await this.service.dispose();
  }
}
