import { describe, expect, it, vi } from 'vitest';
import {
  ObjectDetectionService,
  type OrtRuntimeAdapter,
  type OrtSessionLike,
  type OrtTensorLike,
} from '../services/detection/objectDetectionService';

const EXPECTED_OUTPUT_LENGTH = 3549 * 85;

function createMockSourceCanvas(width = 416, height = 416): HTMLCanvasElement {
  return { width, height } as HTMLCanvasElement;
}

function mockScratchCanvasCreate() {
  const rgba = new Uint8ClampedArray(416 * 416 * 4).fill(114);
  const ctx = {
    fillStyle: '',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn().mockReturnValue({ data: rgba, width: 416, height: 416 }),
  };
  const fakeCanvas = {
    width: 416,
    height: 416,
    getContext: vi.fn().mockReturnValue(ctx),
  } as unknown as HTMLCanvasElement;
  return vi.spyOn(document, 'createElement').mockReturnValue(fakeCanvas);
}

function createMockRuntime(sessionOverrides: Partial<OrtSessionLike> = {}) {
  const release = vi.fn().mockResolvedValue(undefined);
  const inputDispose = vi.fn();
  const outputDispose = vi.fn();

  const defaultOutput = new Float32Array(EXPECTED_OUTPUT_LENGTH);
  const run = vi.fn().mockResolvedValue({
    output: {
      dims: [1, 3549, 85],
      data: defaultOutput,
      dispose: outputDispose,
    } satisfies OrtTensorLike,
  });

  const session: OrtSessionLike = {
    inputNames: ['images'],
    outputNames: ['output'],
    run,
    release,
    ...sessionOverrides,
  };

  const createSession = vi.fn().mockResolvedValue(session);
  const createTensor = vi.fn((_type, data: Float32Array, dims: readonly number[]) => ({
    dims,
    data,
    dispose: inputDispose,
  }));

  const runtime: OrtRuntimeAdapter = {
    env: { wasm: {} },
    createTensor,
    createSession,
  };

  return {
    runtime,
    session,
    run,
    release,
    createSession,
    createTensor,
    inputDispose,
    outputDispose,
  };
}

function createMockFetch(ok = true, status = 200, byteLength = 16): typeof fetch {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(byteLength)),
  } as unknown as Response);
}

describe('ObjectDetectionService (mocked ONNX Runtime — NOT physical device inference)', () => {
  it('initializes with local WASM config, single thread, and validates I/O names', async () => {
    const { runtime, createSession } = createMockRuntime();
    const fetchImpl = createMockFetch();
    const service = new ObjectDetectionService({ runtime, fetchImpl });

    expect(service.getState()).toBe('IDLE');
    await service.initialize();

    expect(service.getState()).toBe('READY');
    expect(fetchImpl).toHaveBeenCalledWith('/models/yolox_nano.onnx', { cache: 'default' });
    expect(runtime.env.wasm.wasmPaths).toBe('/ort/');
    expect(runtime.env.wasm.numThreads).toBe(1);
    expect(runtime.env.wasm.proxy).toBe(false);
    expect(createSession).toHaveBeenCalledTimes(1);

    // Repeated initialize is a no-op
    await service.initialize();
    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('preserves Window receiver when using default browser fetch (iOS Safari regression)', async () => {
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
      const { runtime, createSession } = createMockRuntime();
      // Do NOT inject fetchImpl so the default Window-bound fetch path is exercised.
      const service = new ObjectDetectionService({ runtime });
      await service.initialize();

      expect(service.getState()).toBe('READY');
      expect(strictFetch).toHaveBeenCalledTimes(1);
      expect(strictFetch).toHaveBeenCalledWith('/models/yolox_nano.onnx', { cache: 'default' });
      expect(createSession).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        writable: true,
        value: originalWindowFetch,
      });
    }
  });

  it('transitions to ERROR when model fetch fails or I/O names mismatch', async () => {
    const { runtime } = createMockRuntime();
    const serviceMissing = new ObjectDetectionService({
      runtime,
      fetchImpl: createMockFetch(false, 404),
    });

    await expect(serviceMissing.initialize()).rejects.toThrow(/HTTP 404/);
    expect(serviceMissing.getState()).toBe('ERROR');

    const badIo = createMockRuntime({ inputNames: ['wrong_input'] });
    const serviceBadIo = new ObjectDetectionService({
      runtime: badIo.runtime,
      fetchImpl: createMockFetch(),
    });

    await expect(serviceBadIo.initialize()).rejects.toThrow(/Model input mismatch/);
    expect(serviceBadIo.getState()).toBe('ERROR');
    expect(badIo.release).toHaveBeenCalledTimes(1);
  });

  it('runs single-frame inference, returns detections, and tracks timing metrics', async () => {
    const canvasSpy = mockScratchCanvasCreate();
    const outputData = new Float32Array(EXPECTED_OUTPUT_LENGTH);
    const anchorIndex = 3380 + 6 * 13 + 6;
    const base = anchorIndex * 85;
    outputData[base] = 0.5;
    outputData[base + 1] = 0.5;
    outputData[base + 2] = Math.log(104 / 32);
    outputData[base + 3] = Math.log(104 / 32);
    outputData[base + 4] = 0.9;
    outputData[base + 5 + 0] = 0.8; // person

    const customOutputDispose = vi.fn();
    const { runtime, inputDispose } = createMockRuntime({
      run: vi.fn().mockResolvedValue({
        output: { dims: [1, 3549, 85], data: outputData, dispose: customOutputDispose },
      }),
    });

    let clock = 100;
    const service = new ObjectDetectionService({
      runtime,
      fetchImpl: createMockFetch(),
      now: () => (clock += 10),
    });

    await service.initialize();
    const result = await service.detectFrame(createMockSourceCanvas());
    expect(result).not.toBeNull();
    expect(result?.detections).toHaveLength(1);
    expect(result?.detections[0]?.label).toBe('person');
    expect(result?.inferenceTimeMs).toBe(10);
    expect(service.getMetrics().framesProcessed).toBe(1);
    expect(inputDispose).toHaveBeenCalledTimes(1);
    expect(customOutputDispose).toHaveBeenCalledTimes(1);
    canvasSpy.mockRestore();
  });

  it('returns empty detections for zero output and rejects invalid output tensors', async () => {
    const canvasSpy = mockScratchCanvasCreate();
    const { runtime } = createMockRuntime();
    const service = new ObjectDetectionService({ runtime, fetchImpl: createMockFetch() });
    await service.initialize();

    const empty = await service.detectFrame(createMockSourceCanvas());
    expect(empty?.detections).toEqual([]);

    const badOut = createMockRuntime({
      run: vi.fn().mockResolvedValue({
        output: { dims: [1, 10, 85], data: new Float32Array(850) },
      }),
    });
    const serviceBad = new ObjectDetectionService({
      runtime: badOut.runtime,
      fetchImpl: createMockFetch(),
    });
    await serviceBad.initialize();
    await expect(serviceBad.detectFrame(createMockSourceCanvas())).rejects.toThrow(
      /Unexpected output tensor dims/,
    );
    expect(serviceBad.getState()).toBe('ERROR');
    canvasSpy.mockRestore();
  });

  it('drops overlapping inference calls and handles runtime errors cleanly', async () => {
    const canvasSpy = mockScratchCanvasCreate();
    let resolveRun!: (value: Record<string, OrtTensorLike>) => void;
    const runPromise = new Promise<Record<string, OrtTensorLike>>((resolve) => {
      resolveRun = resolve;
    });

    const { runtime } = createMockRuntime({
      run: vi.fn().mockReturnValue(runPromise),
    });
    const service = new ObjectDetectionService({ runtime, fetchImpl: createMockFetch() });
    await service.initialize();

    const first = service.detectFrame(createMockSourceCanvas());
    const second = await service.detectFrame(createMockSourceCanvas());
    expect(second).toBeNull();
    expect(service.getMetrics().framesDropped).toBe(1);

    resolveRun({ output: { dims: [1, 3549, 85], data: new Float32Array(EXPECTED_OUTPUT_LENGTH) } });
    await first;
    expect(service.getMetrics().framesProcessed).toBe(1);

    const errRt = createMockRuntime({
      run: vi.fn().mockRejectedValue(new Error('WASM boom')),
    });
    const serviceErr = new ObjectDetectionService({
      runtime: errRt.runtime,
      fetchImpl: createMockFetch(),
    });
    await serviceErr.initialize();
    await expect(serviceErr.detectFrame(createMockSourceCanvas())).rejects.toThrow(/WASM boom/);
    expect(serviceErr.getState()).toBe('ERROR');
    canvasSpy.mockRestore();
  });

  it('supports pause, resume, and safe disposal during active inference', async () => {
    const canvasSpy = mockScratchCanvasCreate();
    let resolveRun!: (value: Record<string, OrtTensorLike>) => void;
    const runPromise = new Promise<Record<string, OrtTensorLike>>((resolve) => {
      resolveRun = resolve;
    });
    const { runtime, release } = createMockRuntime({
      run: vi.fn().mockReturnValue(runPromise),
    });
    const service = new ObjectDetectionService({ runtime, fetchImpl: createMockFetch() });
    await service.initialize();

    service.pause();
    expect(service.getState()).toBe('PAUSED');
    expect(await service.detectFrame(createMockSourceCanvas())).toBeNull();

    service.resume();
    expect(service.getState()).toBe('READY');

    const active = service.detectFrame(createMockSourceCanvas());
    await service.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    expect(service.getState()).toBe('IDLE');

    resolveRun({ output: { dims: [1, 3549, 85], data: new Float32Array(EXPECTED_OUTPUT_LENGTH) } });
    expect(await active).toBeNull();
    canvasSpy.mockRestore();
  });
});
