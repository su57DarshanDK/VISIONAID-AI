import { describe, expect, it, vi } from 'vitest';
import { BoundedInferenceScheduler } from '../services/runtime/boundedScheduler';
import { RuntimePerformanceMonitor } from '../services/runtime/runtimePerformanceMonitor';
import { SharedFrameManager } from '../services/runtime/sharedFrameManager';

describe('Phase 5.8 Runtime Integration & Optimization (Synthetic Tests)', () => {
  it('reuses a single canvas in SharedFrameManager and caches unchanged videoTimeSec', () => {
    let now = 1000;
    const drawImage = vi.fn();
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage }),
    } as unknown as HTMLCanvasElement;
    const createElSpy = vi
      .spyOn(document, 'createElement')
      .mockReturnValue(fakeCanvas as unknown as HTMLElement);

    try {
      const mgr = new SharedFrameManager({ maxFrameAgeMs: 500, nowFn: () => now });
      const videoEl = {
        readyState: 4,
        videoWidth: 640,
        videoHeight: 480,
        currentTime: 1.5,
      } as unknown as HTMLVideoElement;

      const f1 = mgr.captureFromVideo(videoEl);
      expect(f1).not.toBeNull();
      expect(f1?.frameId).toBe(1);
      expect(drawImage).toHaveBeenCalledTimes(1);

      // Same videoTimeSec within maxFrameAgeMs -> reuses cached descriptor without drawImage
      now = 1100;
      const f2 = mgr.captureFromVideo(videoEl);
      expect(f2?.frameId).toBe(1);
      expect(drawImage).toHaveBeenCalledTimes(1);

      // New videoTimeSec -> captures new frameId
      (videoEl as { currentTime: number }).currentTime = 1.6;
      now = 1200;
      const f3 = mgr.captureFromVideo(videoEl);
      expect(f3?.frameId).toBe(2);
      expect(drawImage).toHaveBeenCalledTimes(2);

      mgr.dispose();
      expect(fakeCanvas.width).toBe(0);
      expect(fakeCanvas.height).toBe(0);
    } finally {
      createElSpy.mockRestore();
    }
  });

  it('enforces bounded scheduling, overlap prevention, stale rejection, and stop priority', async () => {
    let now = 2000;
    const monitor = new RuntimePerformanceMonitor();
    const scheduler = new BoundedInferenceScheduler({ nowFn: () => now, monitor });

    // Stale frame rejected
    const stale = await scheduler.runBounded(
      { taskId: 'obj', minIntervalMs: 100, maxFrameAgeMs: 300 },
      1500,
      async () => 'ok',
    );
    expect(stale.executed).toBe(false);
    expect(stale.reason).toBe('stale_frame');

    // Overlapping call prevented
    let resolveFirst!: (val: string) => void;
    const p1 = scheduler.runBounded(
      { taskId: 'obj', minIntervalMs: 100, maxFrameAgeMs: 500 },
      now,
      () =>
        new Promise<string>((res) => {
          resolveFirst = res;
        }),
    );
    const overlap = await scheduler.runBounded(
      { taskId: 'obj', minIntervalMs: 100, maxFrameAgeMs: 500 },
      now,
      async () => 'second',
    );
    expect(overlap.executed).toBe(false);
    expect(overlap.reason).toBe('overlap_prevented');

    resolveFirst('first');
    const r1 = await p1;
    expect(r1.executed).toBe(true);
    expect(r1.value).toBe('first');

    // Throttled within minIntervalMs
    now = 2050;
    const throttled = await scheduler.runBounded(
      { taskId: 'obj', minIntervalMs: 100, maxFrameAgeMs: 500 },
      now,
      async () => 'too-soon',
    );
    expect(throttled.executed).toBe(false);
    expect(throttled.reason).toBe('throttled');

    // Stop blocks new runs immediately and clears queue depth
    scheduler.stop();
    const stopped = await scheduler.runBounded(
      { taskId: 'obj', minIntervalMs: 0, maxFrameAgeMs: 500 },
      now,
      async () => 'blocked',
    );
    expect(stopped.executed).toBe(false);
    expect(stopped.reason).toBe('stopped');

    const snap = monitor.getSnapshot();
    expect(snap.staleResults).toBe(1);
    expect(snap.overlapPreventedCount).toBe(1);
    expect(snap.droppedFrames).toBe(2);
    expect(snap.queueDepth).toBe(0);
  });

  it('tracks performance metrics accurately across repeated start/stop cycles', () => {
    const monitor = new RuntimePerformanceMonitor();
    monitor.recordFrameArrival(100);
    monitor.recordFrameArrival(133);
    monitor.recordObjectInference(18.5, 30);
    monitor.recordDepthInference(42.0);
    monitor.recordHazardInference(0);
    monitor.recordModelInitTime('yolox-nano', 210);
    monitor.recordSpeechActivity(2, 1);

    const snap = monitor.getSnapshot();
    expect(snap.frameArrivalIntervalMs).toBe(33);
    expect(snap.objectInferenceMs).toBe(18.5);
    expect(snap.depthInferenceMs).toBe(42.0);
    expect(snap.processingFps).toBe(30);
    expect(snap.modelInitTimeMs['yolox-nano']).toBe(210);
    expect(snap.speechQueueLength).toBe(2);
    expect(snap.warningsEmitted).toBe(1);

    monitor.reset();
    const afterReset = monitor.getSnapshot();
    expect(afterReset.objectInferenceMs).toBe(0);
    expect(afterReset.frameArrivalIntervalMs).toBeNull();
  });
});
