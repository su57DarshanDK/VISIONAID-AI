export interface SharedFrameDescriptor {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly width: number;
  readonly height: number;
  readonly canvas: HTMLCanvasElement;
  readonly videoTimeSec: number;
}

export interface SharedFrameManagerOptions {
  readonly maxFrameAgeMs?: number;
  readonly nowFn?: () => number;
}

/**
 * Coordinates single-camera-stream frame capture across object detection,
 * depth estimation, and future road-hazard detection.
 *
 * - Never opens a second camera stream.
 * - Reuses a single offscreen HTMLCanvasElement to avoid duplicate full-frame
 *   allocations and redundant `drawImage` calls when video time has not advanced.
 * - Assigns monotonic `frameId` and `timestampMs` for cross-model sync.
 */
export class SharedFrameManager {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private nextFrameId = 1;
  private lastVideoTimeSec = -1;
  private lastCaptureMs = 0;
  private lastDescriptor: SharedFrameDescriptor | null = null;
  private readonly maxFrameAgeMs: number;
  private readonly nowFn: () => number;

  constructor(options: SharedFrameManagerOptions = {}) {
    this.maxFrameAgeMs = options.maxFrameAgeMs ?? 500;
    this.nowFn = options.nowFn ?? (() => performance.now());
  }

  public captureFromVideo(videoEl: HTMLVideoElement | null): SharedFrameDescriptor | null {
    if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0) {
      return null;
    }

    const nowMs = this.nowFn();
    const videoTime = Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : -1;

    // Reuse existing descriptor if video frame has not changed and is still fresh
    if (
      this.lastDescriptor &&
      videoTime >= 0 &&
      videoTime === this.lastVideoTimeSec &&
      nowMs - this.lastCaptureMs <= this.maxFrameAgeMs &&
      this.lastDescriptor.width === videoEl.videoWidth &&
      this.lastDescriptor.height === videoEl.videoHeight
    ) {
      return this.lastDescriptor;
    }

    if (!this.canvas && typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
    }
    if (!this.canvas) {
      return null;
    }

    if (this.canvas.width !== videoEl.videoWidth) {
      this.canvas.width = videoEl.videoWidth;
    }
    if (this.canvas.height !== videoEl.videoHeight) {
      this.canvas.height = videoEl.videoHeight;
    }

    if (!this.ctx) {
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    }
    if (!this.ctx) {
      return null;
    }

    this.ctx.drawImage(videoEl, 0, 0, this.canvas.width, this.canvas.height);

    const descriptor: SharedFrameDescriptor = {
      frameId: this.nextFrameId++,
      timestampMs: nowMs,
      width: this.canvas.width,
      height: this.canvas.height,
      canvas: this.canvas,
      videoTimeSec: videoTime,
    };

    this.lastVideoTimeSec = videoTime;
    this.lastCaptureMs = nowMs;
    this.lastDescriptor = descriptor;
    return descriptor;
  }

  public isFrameFresh(frameTimestampMs: number): boolean {
    return this.nowFn() - frameTimestampMs <= this.maxFrameAgeMs;
  }

  public getLastCaptureIntervalMs(previousTimestampMs: number | null): number | null {
    if (previousTimestampMs === null || !this.lastDescriptor) {
      return null;
    }
    return Math.max(0, this.lastDescriptor.timestampMs - previousTimestampMs);
  }

  public reset(): void {
    this.lastVideoTimeSec = -1;
    this.lastCaptureMs = 0;
    this.lastDescriptor = null;
  }

  public dispose(): void {
    this.reset();
    if (this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
    }
    this.ctx = null;
    this.canvas = null;
  }
}
