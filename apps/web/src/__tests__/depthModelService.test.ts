import { describe, expect, it, vi } from 'vitest';
import {
  DepthModelService,
  type DepthOrtRuntimeAdapter,
  type DepthOrtSessionLike,
  type DepthOrtTensorLike,
} from '../services/depth/depthModelService';
import { objectDetectionService } from '../services/detection/objectDetectionService';

function createMockSourceCanvas(width = 252, height = 252): HTMLCanvasElement {
  return { width, height } as HTMLCanvasElement;
}

function mockScratchCanvasCreate() {
  const rgba = new Uint8ClampedArray(252 * 252 * 4).fill(128);
  const ctx = {
    fillStyle: '',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn().mockReturnValue({ data: rgba, width: 252, height: 252 }),
  };
  const fakeCanvas = {
    width: 252,
    height: 252,
    getContext: vi.fn().mockReturnValue(ctx),
  } as unknown as HTMLCanvasElement;
  return vi.spyOn(document, 'createElement').mockReturnValue(fakeCanvas);
}

function createMockRuntime(sessionOverrides: Partial<DepthOrtSessionLike> = {}) {
  const release = vi.fn().mockResolvedValue(undefined);
  const inputDispose = vi.fn();
  const outputDispose = vi.fn();
  const defaultOut = new Float32Array(252 * 252).fill(2.5);

  const session: DepthOrtSessionLike = {
    inputNames: ['pixel_values'],
    outputNames: ['predicted_depth'],
    run: vi.fn().mockResolvedValue({
      predicted_depth: { dims: [1, 252, 252], data: defaultOut, dispose: outputDispose },
    }),
    release,
    ...sessionOverrides,
  };

  const runtime: DepthOrtRuntimeAdapter = {
    env: { wasm: {} },
    createTensor: vi.fn((_type, data: Float32Array, dims: readonly number[]) => ({
      dims,
      data,
      dispose: inputDispose,
    })),
    createSession: vi.fn().mockResolvedValue(session),
  };

  return { runtime, release, inputDispose, outputDispose };
}

function createMockFetch(ok = true, status = 200): typeof fetch {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(16)),
  } as unknown as Response);
}

describe('DepthModelService (mocked ONNX Runtime — NOT physical iPhone test)', () => {
  it('rejects invalid non-multiple-of-14 model configuration', () => {
    expect(() => new DepthModelService({ config: { inputWidth: 250 } })).toThrow(RangeError);
  });

  it('initializes with local WASM single-thread config and remains independent of YOLOX', async () => {
    const { runtime } = createMockRuntime();
    const service = new DepthModelService({ runtime, fetchImpl: createMockFetch() });

    await service.initialize();
    expect(service.getState()).toBe('READY');
    expect(runtime.env.wasm.wasmPaths).toBe('/ort/');
    expect(runtime.env.wasm.numThreads).toBe(1);
    expect(runtime.env.wasm.proxy).toBe(false);
    expect(objectDetectionService.getState()).toBe('IDLE');
  });

  it('prevents overlapping inference, drops stale results on pause, and cleans up on dispose', async () => {
    const spy = mockScratchCanvasCreate();
    let resolveRun!: (v: Record<string, DepthOrtTensorLike>) => void;
    const runPromise = new Promise<Record<string, DepthOrtTensorLike>>((resolve) => {
      resolveRun = resolve;
    });

    const { runtime, release } = createMockRuntime({
      run: vi.fn().mockReturnValue(runPromise),
    });
    const service = new DepthModelService({ runtime, fetchImpl: createMockFetch() });
    await service.initialize();

    const first = service.inferFrame(createMockSourceCanvas());
    const second = await service.inferFrame(createMockSourceCanvas());
    expect(second).toBeNull();
    expect(service.getMetrics().framesDropped).toBe(1);

    // Pause while first inference is in flight -> result must be dropped as stale
    service.pause();
    expect(service.getState()).toBe('PAUSED');
    resolveRun({
      predicted_depth: { dims: [1, 252, 252], data: new Float32Array(252 * 252).fill(1.5) },
    });
    expect(await first).toBeNull();
    expect(service.getMetrics().staleResultsDropped).toBe(1);

    service.resume();
    expect(service.getState()).toBe('READY');

    await service.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    expect(service.getState()).toBe('IDLE');
    spy.mockRestore();
  });

  it('preserves Window receiver when fetching default local model URL (Safari safety)', async () => {
    const originalWindowFetch = window.fetch;
    const strictFetch = vi.fn(function (this: unknown) {
      if (this !== window) {
        throw new TypeError('Can only call Window.fetch on instances of Window');
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)),
      } as unknown as Response);
    });
    Object.defineProperty(window, 'fetch', {
      configurable: true,
      writable: true,
      value: strictFetch,
    });

    try {
      const { runtime } = createMockRuntime();
      const service = new DepthModelService({ runtime });
      await service.initialize();
      expect(service.getState()).toBe('READY');
      expect(strictFetch).toHaveBeenCalledWith('/models/depth_anything_v2_small_q8.onnx', {
        cache: 'default',
      });
    } finally {
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        writable: true,
        value: originalWindowFetch,
      });
    }
  });
});
