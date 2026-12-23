import { postprocessDepthOutput } from './depthPostprocessor';
import {
  DEFAULT_DEPTH_INPUT_SIZE,
  DEFAULT_DEPTH_MULTIPLE_OF,
  DEFAULT_DEPTH_PAD_RGB,
  IMAGENET_MEAN,
  IMAGENET_STD,
  preprocessDepthCanvas,
} from './depthPreprocessor';
import type {
  DepthEngineState,
  DepthMap,
  DepthMetrics,
  DepthModelConfiguration,
} from './depthTypes';

export const DEFAULT_DEPTH_MODEL_CONFIG: DepthModelConfiguration = {
  modelId: 'depth-anything-v2-small-q8-onnx',
  modelUrl: '/models/depth_anything_v2_small_q8.onnx',
  inputWidth: DEFAULT_DEPTH_INPUT_SIZE,
  inputHeight: DEFAULT_DEPTH_INPUT_SIZE,
  multipleOf: DEFAULT_DEPTH_MULTIPLE_OF,
  inputName: 'pixel_values',
  outputName: 'predicted_depth',
  imageMean: IMAGENET_MEAN,
  imageStd: IMAGENET_STD,
  padValueRgb: DEFAULT_DEPTH_PAD_RGB,
  kind: 'relative-inverse',
  executionProviders: ['wasm'],
};

export interface DepthOrtTensorLike {
  readonly dims: readonly number[];
  readonly data: unknown;
  dispose?: () => void;
}

export interface DepthOrtSessionLike {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(feeds: Record<string, DepthOrtTensorLike>): Promise<Record<string, DepthOrtTensorLike>>;
  release?: () => Promise<void> | void;
}

export interface DepthOrtRuntimeAdapter {
  env: {
    wasm: {
      wasmPaths?: string | Record<string, string>;
      numThreads?: number;
      proxy?: boolean;
    };
  };
  createTensor(type: 'float32', data: Float32Array, dims: readonly number[]): DepthOrtTensorLike;
  createSession(
    modelBytes: ArrayBuffer,
    options: { executionProviders: readonly string[]; graphOptimizationLevel: 'all' },
  ): Promise<DepthOrtSessionLike>;
}

export interface DepthModelServiceOptions {
  readonly config?: Partial<DepthModelConfiguration>;
  readonly wasmPaths?: string;
  readonly numThreads?: number;
  readonly runtime?: DepthOrtRuntimeAdapter;
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
}

export type DepthStateListener = (state: DepthEngineState, error: string | null) => void;

function createInitialMetrics(): DepthMetrics {
  return {
    framesProcessed: 0,
    framesDropped: 0,
    staleResultsDropped: 0,
    fps: 0,
    lastInferenceMs: 0,
    averageInferenceMs: 0,
  };
}

function defaultFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
    return window.fetch(input, init);
  }
  if (typeof globalThis.fetch === 'function') {
    return globalThis.fetch(input, init);
  }
  return Promise.reject(new Error('Fetch API is unavailable; cannot load local depth model.'));
}

function defaultNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

async function createDefaultOrtAdapter(): Promise<DepthOrtRuntimeAdapter> {
  const ort = await import('onnxruntime-web');
  return {
    env: ort.env as unknown as DepthOrtRuntimeAdapter['env'],
    createTensor(type, data, dims) {
      return new ort.Tensor(type, data, [...dims]) as unknown as DepthOrtTensorLike;
    },
    async createSession(modelBytes, options) {
      const session = await ort.InferenceSession.create(new Uint8Array(modelBytes), {
        executionProviders: [...options.executionProviders],
        graphOptimizationLevel: options.graphOptimizationLevel,
      });
      return session as unknown as DepthOrtSessionLike;
    },
  };
}

function validateConfig(config: DepthModelConfiguration): void {
  if (!config.modelUrl || !config.inputName || !config.outputName) {
    throw new RangeError('Invalid depth model configuration: missing url or tensor names.');
  }
  if (!Number.isInteger(config.multipleOf) || config.multipleOf <= 0) {
    throw new RangeError(`multipleOf must be a positive integer, received ${config.multipleOf}.`);
  }
  if (
    !Number.isInteger(config.inputWidth) ||
    config.inputWidth <= 0 ||
    config.inputWidth % config.multipleOf !== 0
  ) {
    throw new RangeError(
      `inputWidth (${config.inputWidth}) must be a positive multiple of ${config.multipleOf}.`,
    );
  }
  if (
    !Number.isInteger(config.inputHeight) ||
    config.inputHeight <= 0 ||
    config.inputHeight % config.multipleOf !== 0
  ) {
    throw new RangeError(
      `inputHeight (${config.inputHeight}) must be a positive multiple of ${config.multipleOf}.`,
    );
  }
}

/**
 * Independent, on-device monocular relative depth estimation service using
 * local ONNX Runtime Web single-threaded WASM (`/ort/` + `/models/...`).
 */
export class DepthModelService {
  private readonly config: DepthModelConfiguration;
  private readonly wasmPaths: string;
  private readonly numThreads: number;
  private readonly injectedRuntime: DepthOrtRuntimeAdapter | null;
  private readonly fetchImpl: typeof fetch | null;
  private readonly now: () => number;

  private state: DepthEngineState = 'IDLE';
  private lastError: string | null = null;
  private metrics: DepthMetrics = createInitialMetrics();

  private session: DepthOrtSessionLike | null = null;
  private runtime: DepthOrtRuntimeAdapter | null = null;
  private inputBuffer: Float32Array | null = null;
  private scratchCanvas: HTMLCanvasElement | null = null;

  private initPromise: Promise<void> | null = null;
  private inFlight = false;
  private lifecycleToken = 0;
  private frameCounter = 0;
  private inferenceTimeSumMs = 0;
  private fpsWindowStartMs: number | null = null;
  private fpsWindowFrames = 0;

  private readonly listeners = new Set<DepthStateListener>();

  constructor(options: DepthModelServiceOptions = {}) {
    this.config = { ...DEFAULT_DEPTH_MODEL_CONFIG, ...options.config };
    validateConfig(this.config);

    this.wasmPaths = options.wasmPaths ?? '/ort/';
    this.numThreads = options.numThreads ?? 1;
    this.injectedRuntime = options.runtime ?? null;
    this.fetchImpl = options.fetchImpl ?? null;
    this.now = options.now ?? defaultNow;
  }

  public getState(): DepthEngineState {
    return this.state;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public getMetrics(): DepthMetrics {
    return this.metrics;
  }

  public getConfig(): DepthModelConfiguration {
    return this.config;
  }

  public subscribe(listener: DepthStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(nextState: DepthEngineState, error: string | null = null): void {
    this.state = nextState;
    this.lastError = error;
    for (const listener of this.listeners) {
      listener(nextState, error);
    }
  }

  private setError(message: string): Error {
    this.setState('ERROR', message);
    return new Error(message);
  }

  public async initialize(): Promise<void> {
    if (this.state === 'READY' || this.state === 'RUNNING' || this.state === 'PAUSED') {
      return;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    const token = ++this.lifecycleToken;
    this.setState('LOADING_MODEL', null);

    const task = this.performInitialize(token);
    this.initPromise = task;
    try {
      await task;
    } finally {
      if (this.initPromise === task) {
        this.initPromise = null;
      }
    }
  }

  private async performInitialize(token: number): Promise<void> {
    if (typeof WebAssembly !== 'object' || typeof WebAssembly.instantiate !== 'function') {
      throw this.setError('WebAssembly is not supported in this browser environment.');
    }

    let modelBytes: ArrayBuffer;
    try {
      const customFetch = this.fetchImpl;
      const response = customFetch
        ? await customFetch(this.config.modelUrl, { cache: 'default' })
        : await defaultFetch(this.config.modelUrl, { cache: 'default' });
      if (!response.ok) {
        throw new Error(
          `Failed to load depth model from ${this.config.modelUrl} (HTTP ${response.status}).`,
        );
      }
      modelBytes = await response.arrayBuffer();
      if (modelBytes.byteLength === 0) {
        throw new Error(`Depth model file at ${this.config.modelUrl} is empty.`);
      }
    } catch (error) {
      if (token !== this.lifecycleToken) return;
      throw this.setError(
        error instanceof Error ? error.message : 'Failed to fetch local depth model.',
      );
    }

    if (token !== this.lifecycleToken) return;

    let runtime: DepthOrtRuntimeAdapter;
    try {
      runtime = this.injectedRuntime ?? (await createDefaultOrtAdapter());
      runtime.env.wasm.wasmPaths = this.wasmPaths;
      runtime.env.wasm.numThreads = this.numThreads;
      runtime.env.wasm.proxy = false;
    } catch (error) {
      if (token !== this.lifecycleToken) return;
      throw this.setError(
        error instanceof Error
          ? `ONNX Runtime initialization failed: ${error.message}`
          : 'ONNX Runtime initialization failed.',
      );
    }

    if (token !== this.lifecycleToken) return;

    let session: DepthOrtSessionLike;
    try {
      session = await runtime.createSession(modelBytes, {
        executionProviders: this.config.executionProviders,
        graphOptimizationLevel: 'all',
      });
    } catch (error) {
      if (token !== this.lifecycleToken) return;
      throw this.setError(
        error instanceof Error
          ? `Failed to create depth session: ${error.message}`
          : 'Failed to create depth session.',
      );
    }

    if (token !== this.lifecycleToken) {
      await session.release?.();
      return;
    }

    if (!session.inputNames.includes(this.config.inputName)) {
      await session.release?.();
      throw this.setError(
        `Depth model input mismatch: expected '${this.config.inputName}', found [${session.inputNames.join(', ')}].`,
      );
    }

    if (!session.outputNames.includes(this.config.outputName)) {
      await session.release?.();
      throw this.setError(
        `Depth model output mismatch: expected '${this.config.outputName}', found [${session.outputNames.join(', ')}].`,
      );
    }

    this.runtime = runtime;
    this.session = session;
    this.inputBuffer = new Float32Array(3 * this.config.inputWidth * this.config.inputHeight);
    this.metrics = createInitialMetrics();
    this.frameCounter = 0;
    this.inferenceTimeSumMs = 0;
    this.fpsWindowStartMs = null;
    this.fpsWindowFrames = 0;
    this.setState('READY', null);
  }

  public async inferFrame(source: HTMLCanvasElement): Promise<DepthMap | null> {
    if (this.state === 'PAUSED') {
      return null;
    }
    if (this.state === 'IDLE' || this.state === 'LOADING_MODEL' || this.state === 'ERROR') {
      throw new Error(`Depth engine is not ready (current state: ${this.state}).`);
    }
    if (this.inFlight) {
      this.metrics = { ...this.metrics, framesDropped: this.metrics.framesDropped + 1 };
      return null;
    }
    if (!this.session || !this.runtime || !this.inputBuffer) {
      throw this.setError('Depth session resources are unavailable.');
    }

    const token = this.lifecycleToken;
    this.inFlight = true;
    this.setState('RUNNING', null);

    let inputTensor: DepthOrtTensorLike | null = null;
    let outputTensor: DepthOrtTensorLike | null = null;

    try {
      const preprocessed = preprocessDepthCanvas(source, {
        inputWidth: this.config.inputWidth,
        inputHeight: this.config.inputHeight,
        multipleOf: this.config.multipleOf,
        imageMean: this.config.imageMean,
        imageStd: this.config.imageStd,
        padValueRgb: this.config.padValueRgb,
        targetBuffer: this.inputBuffer,
        scratchCanvas: this.scratchCanvas ?? undefined,
      });

      inputTensor = this.runtime.createTensor('float32', preprocessed.tensorData, [
        1,
        3,
        this.config.inputHeight,
        this.config.inputWidth,
      ]);

      const inferStart = this.now();
      const outputs = await this.session.run({ [this.config.inputName]: inputTensor });
      const inferEnd = this.now();

      // Drop stale async results if paused, stopped, or disposed while running.
      if (token !== this.lifecycleToken || this.getState() === 'PAUSED') {
        this.metrics = {
          ...this.metrics,
          staleResultsDropped: this.metrics.staleResultsDropped + 1,
        };
        return null;
      }

      outputTensor = outputs[this.config.outputName] ?? null;
      if (!outputTensor) {
        throw new Error(`Depth output tensor '${this.config.outputName}' is missing.`);
      }

      const inferenceTimeMs = Math.max(0, inferEnd - inferStart);
      const nextFrameId = this.frameCounter + 1;
      const depthMap = postprocessDepthOutput(
        outputTensor.data,
        outputTensor.dims,
        preprocessed.transform,
        {
          frameId: nextFrameId,
          timestampMs: inferEnd,
          modelId: this.config.modelId,
          inferenceTimeMs,
          kind: this.config.kind,
        },
      );

      this.frameCounter = nextFrameId;
      this.inferenceTimeSumMs += inferenceTimeMs;

      if (this.fpsWindowStartMs === null) {
        this.fpsWindowStartMs = inferEnd;
        this.fpsWindowFrames = 1;
      } else {
        this.fpsWindowFrames += 1;
      }
      const elapsedSec = (inferEnd - this.fpsWindowStartMs) / 1000;
      const fps = elapsedSec > 0 ? this.fpsWindowFrames / elapsedSec : this.metrics.fps;
      if (elapsedSec >= 4) {
        this.fpsWindowStartMs = inferEnd;
        this.fpsWindowFrames = 0;
      }

      this.metrics = {
        framesProcessed: this.frameCounter,
        framesDropped: this.metrics.framesDropped,
        staleResultsDropped: this.metrics.staleResultsDropped,
        fps,
        lastInferenceMs: inferenceTimeMs,
        averageInferenceMs: this.inferenceTimeSumMs / this.frameCounter,
      };

      const nextState: DepthEngineState = this.getState() === 'PAUSED' ? 'PAUSED' : 'READY';
      this.setState(nextState, null);
      return depthMap;
    } catch (error) {
      if (token !== this.lifecycleToken) {
        return null;
      }
      throw this.setError(
        error instanceof Error ? error.message : 'Depth inference execution failed.',
      );
    } finally {
      inputTensor?.dispose?.();
      outputTensor?.dispose?.();
      this.inFlight = false;
    }
  }

  public pause(): void {
    if (this.state === 'READY' || this.state === 'RUNNING') {
      this.lifecycleToken += 1;
      this.setState('PAUSED', null);
    }
  }

  public resume(): void {
    if (this.state === 'PAUSED') {
      this.setState('READY', null);
    }
  }

  public async dispose(): Promise<void> {
    this.lifecycleToken += 1;
    this.inFlight = false;
    this.initPromise = null;

    const toRelease = this.session;
    this.session = null;
    this.runtime = null;
    this.inputBuffer = null;
    this.scratchCanvas = null;
    this.metrics = createInitialMetrics();
    this.frameCounter = 0;
    this.inferenceTimeSumMs = 0;
    this.fpsWindowStartMs = null;
    this.fpsWindowFrames = 0;

    try {
      await toRelease?.release?.();
    } finally {
      this.setState('IDLE', null);
    }
  }
}

export const depthModelService = new DepthModelService();
