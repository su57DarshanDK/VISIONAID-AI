import { COCO_CLASS_COUNT } from './cocoLabels';
import type {
  DetectionEngineState,
  DetectionMetrics,
  DetectionResult,
  ModelColorOrder,
  ModelConfiguration,
} from './detectionTypes';
import {
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_IOU_THRESHOLD,
  DEFAULT_MAX_DETECTIONS,
  DEFAULT_STRIDES,
  computeExpectedPredictions,
  decodeYoloxOutput,
} from './postprocess';
import {
  DEFAULT_INPUT_HEIGHT,
  DEFAULT_INPUT_WIDTH,
  DEFAULT_LETTERBOX_PAD_VALUE,
  preprocessCanvas,
} from './preprocess';

export const DEFAULT_ORT_WASM_PATHS = '/ort/';
export const DEFAULT_ORT_NUM_THREADS = 1;

/**
 * Default configuration matching the audited `models/manifests/yolox_nano.json`.
 *
 * NOTE: `colorOrder` defaults to `'BGR'` per the manifest, and remains
 * configurable via `setColorOrder()` until verified against a labeled
 * reference image.
 */
export const DEFAULT_YOLOX_NANO_CONFIG: ModelConfiguration = {
  modelId: 'yolox-nano-coco-onnx',
  modelUrl: '/models/yolox_nano.onnx',
  inputWidth: DEFAULT_INPUT_WIDTH,
  inputHeight: DEFAULT_INPUT_HEIGHT,
  inputName: 'images',
  outputName: 'output',
  colorOrder: 'BGR',
  valueRange: [0, 255],
  letterboxPadValue: DEFAULT_LETTERBOX_PAD_VALUE,
  strides: DEFAULT_STRIDES,
  numClasses: COCO_CLASS_COUNT,
  confidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
  iouThreshold: DEFAULT_IOU_THRESHOLD,
  maxDetections: DEFAULT_MAX_DETECTIONS,
  executionProviders: ['wasm'],
};

/**
 * Minimal structural interface over an ONNX Runtime tensor so the service
 * can be deterministically unit tested with mocked runtimes.
 */
export interface OrtTensorLike {
  readonly dims: readonly number[];
  readonly data: unknown;
  dispose?: () => void;
}

/**
 * Minimal structural interface over an ONNX Runtime InferenceSession.
 */
export interface OrtSessionLike {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(feeds: Record<string, OrtTensorLike>): Promise<Record<string, OrtTensorLike>>;
  release?: () => Promise<void> | void;
}

/**
 * Minimal structural interface over the `onnxruntime-web` module surface.
 */
export interface OrtRuntimeAdapter {
  env: {
    wasm: {
      wasmPaths?: string | Record<string, string>;
      numThreads?: number;
      proxy?: boolean;
    };
  };
  createTensor(type: 'float32', data: Float32Array, dims: readonly number[]): OrtTensorLike;
  createSession(
    modelBytes: ArrayBuffer,
    options: {
      executionProviders: readonly string[];
      graphOptimizationLevel: 'all';
    },
  ): Promise<OrtSessionLike>;
}

export interface ObjectDetectionServiceOptions {
  readonly config?: Partial<ModelConfiguration>;
  readonly wasmPaths?: string;
  readonly numThreads?: number;
  readonly runtime?: OrtRuntimeAdapter;
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
}

export type DetectionStateListener = (state: DetectionEngineState, error: string | null) => void;

function createInitialMetrics(): DetectionMetrics {
  return {
    framesProcessed: 0,
    framesDropped: 0,
    fps: 0,
    lastInferenceMs: 0,
    averageInferenceMs: 0,
    averageTotalTimeMs: 0,
    lastDetectionCount: 0,
  };
}

async function createDefaultOrtAdapter(): Promise<OrtRuntimeAdapter> {
  const ort = await import('onnxruntime-web');
  return {
    env: ort.env as unknown as OrtRuntimeAdapter['env'],
    createTensor(type, data, dims) {
      return new ort.Tensor(type, data, [...dims]) as unknown as OrtTensorLike;
    },
    async createSession(modelBytes, options) {
      const session = await ort.InferenceSession.create(new Uint8Array(modelBytes), {
        executionProviders: [...options.executionProviders],
        graphOptimizationLevel: options.graphOptimizationLevel,
      });
      return session as unknown as OrtSessionLike;
    },
  };
}

function defaultFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
    return window.fetch(input, init);
  }
  if (typeof globalThis.fetch === 'function') {
    return globalThis.fetch(input, init);
  }
  return Promise.reject(new Error('Fetch API is unavailable; cannot load local ONNX model.'));
}

function defaultNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function isWebAssemblySupported(): boolean {
  return (
    typeof WebAssembly === 'object' &&
    WebAssembly !== null &&
    typeof WebAssembly.instantiate === 'function'
  );
}

/**
 * Reusable on-device YOLOX object detection service backed by ONNX Runtime Web
 * using local WASM assets (`/ort/`) and local model bytes (`/models/...`).
 *
 * Explicitly configures single-threaded WASM by default so it does not assume
 * `SharedArrayBuffer`, COOP/COEP headers, or WebGPU support on iPhone Safari.
 */
export class ObjectDetectionService {
  private config: ModelConfiguration;
  private readonly wasmPaths: string;
  private readonly numThreads: number;
  private readonly injectedRuntime: OrtRuntimeAdapter | null;
  private readonly fetchImpl: typeof fetch | null;
  private readonly now: () => number;

  private state: DetectionEngineState = 'IDLE';
  private lastError: string | null = null;
  private metrics: DetectionMetrics = createInitialMetrics();

  private session: OrtSessionLike | null = null;
  private runtime: OrtRuntimeAdapter | null = null;
  private inputBuffer: Float32Array | null = null;
  private scratchCanvas: HTMLCanvasElement | null = null;

  private initPromise: Promise<void> | null = null;
  private inFlight = false;
  private lifecycleToken = 0;
  private frameCounter = 0;
  private inferenceTimeSumMs = 0;
  private totalTimeSumMs = 0;
  private fpsWindowStartMs: number | null = null;
  private fpsWindowFrames = 0;

  private readonly listeners = new Set<DetectionStateListener>();

  constructor(options: ObjectDetectionServiceOptions = {}) {
    this.config = {
      ...DEFAULT_YOLOX_NANO_CONFIG,
      ...options.config,
    };
    this.wasmPaths = options.wasmPaths ?? DEFAULT_ORT_WASM_PATHS;
    this.numThreads = options.numThreads ?? DEFAULT_ORT_NUM_THREADS;
    this.injectedRuntime = options.runtime ?? null;
    this.fetchImpl = options.fetchImpl ?? null;
    this.now = options.now ?? defaultNow;

    if (!Number.isInteger(this.numThreads) || this.numThreads < 1) {
      throw new RangeError(`numThreads must be a positive integer, received ${this.numThreads}.`);
    }
  }

  public getState(): DetectionEngineState {
    return this.state;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public getMetrics(): DetectionMetrics {
    return this.metrics;
  }

  public getConfig(): ModelConfiguration {
    return this.config;
  }

  public setColorOrder(colorOrder: ModelColorOrder): void {
    this.config = {
      ...this.config,
      colorOrder,
    };
  }

  public subscribe(listener: DetectionStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(nextState: DetectionEngineState, error: string | null = null): void {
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

  /**
   * Loads the local ONNX model and initializes the WASM execution session.
   * Idempotent when already initialized or currently loading.
   */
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
    if (!isWebAssemblySupported()) {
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
          `Failed to load model from ${this.config.modelUrl} (HTTP ${response.status}).`,
        );
      }
      modelBytes = await response.arrayBuffer();
      if (modelBytes.byteLength === 0) {
        throw new Error(`Model file at ${this.config.modelUrl} is empty.`);
      }
    } catch (error) {
      if (token !== this.lifecycleToken) return;
      const msg =
        error instanceof Error
          ? error.message
          : `Failed to fetch model from ${this.config.modelUrl}.`;
      throw this.setError(msg);
    }

    if (token !== this.lifecycleToken) {
      return;
    }

    let runtime: OrtRuntimeAdapter;
    try {
      runtime = this.injectedRuntime ?? (await createDefaultOrtAdapter());
      runtime.env.wasm.wasmPaths = this.wasmPaths;
      runtime.env.wasm.numThreads = this.numThreads;
      runtime.env.wasm.proxy = false;
    } catch (error) {
      if (token !== this.lifecycleToken) return;
      const msg =
        error instanceof Error
          ? `ONNX Runtime initialization failed: ${error.message}`
          : 'ONNX Runtime initialization failed.';
      throw this.setError(msg);
    }

    if (token !== this.lifecycleToken) {
      return;
    }

    let session: OrtSessionLike;
    try {
      session = await runtime.createSession(modelBytes, {
        executionProviders: this.config.executionProviders,
        graphOptimizationLevel: 'all',
      });
    } catch (error) {
      if (token !== this.lifecycleToken) return;
      const msg =
        error instanceof Error
          ? `Failed to create ONNX inference session: ${error.message}`
          : 'Failed to create ONNX inference session.';
      throw this.setError(msg);
    }

    if (token !== this.lifecycleToken) {
      await session.release?.();
      return;
    }

    if (!session.inputNames.includes(this.config.inputName)) {
      await session.release?.();
      throw this.setError(
        `Model input mismatch: expected '${this.config.inputName}', found [${session.inputNames.join(', ')}].`,
      );
    }

    if (!session.outputNames.includes(this.config.outputName)) {
      await session.release?.();
      throw this.setError(
        `Model output mismatch: expected '${this.config.outputName}', found [${session.outputNames.join(', ')}].`,
      );
    }

    const expectedTensorLength = 3 * this.config.inputWidth * this.config.inputHeight;
    this.runtime = runtime;
    this.session = session;
    this.inputBuffer = new Float32Array(expectedTensorLength);
    this.metrics = createInitialMetrics();
    this.frameCounter = 0;
    this.inferenceTimeSumMs = 0;
    this.totalTimeSumMs = 0;
    this.fpsWindowStartMs = null;
    this.fpsWindowFrames = 0;

    this.setState('READY', null);
  }

  /**
   * Executes single-frame local object detection on an `HTMLCanvasElement`.
   *
   * Returns `null` when paused, when another inference call is already in
   * flight, or when disposed during execution. Never returns fabricated data.
   */
  public async detectFrame(source: HTMLCanvasElement): Promise<DetectionResult | null> {
    if (this.state === 'PAUSED') {
      return null;
    }

    if (this.state === 'IDLE' || this.state === 'LOADING_MODEL' || this.state === 'ERROR') {
      throw new Error(`Detection engine is not ready (current state: ${this.state}).`);
    }

    if (this.inFlight) {
      this.metrics = {
        ...this.metrics,
        framesDropped: this.metrics.framesDropped + 1,
      };
      return null;
    }

    if (!this.session || !this.runtime || !this.inputBuffer) {
      throw this.setError('Detection session resources are unavailable.');
    }

    const token = this.lifecycleToken;
    const totalStartMs = this.now();
    this.inFlight = true;
    this.setState('RUNNING', null);

    let inputTensor: OrtTensorLike | null = null;
    let outputTensor: OrtTensorLike | null = null;

    try {
      const preprocessed = preprocessCanvas(source, {
        colorOrder: this.config.colorOrder,
        inputWidth: this.config.inputWidth,
        inputHeight: this.config.inputHeight,
        padValue: this.config.letterboxPadValue,
        targetBuffer: this.inputBuffer,
        scratchCanvas: this.scratchCanvas ?? undefined,
      });

      const expectedTensorLength = 3 * this.config.inputWidth * this.config.inputHeight;
      if (preprocessed.tensorData.length !== expectedTensorLength) {
        throw new Error(
          `Invalid preprocessed tensor length: expected ${expectedTensorLength}, received ${preprocessed.tensorData.length}.`,
        );
      }

      inputTensor = this.runtime.createTensor('float32', preprocessed.tensorData, [
        1,
        3,
        this.config.inputHeight,
        this.config.inputWidth,
      ]);

      const inferStartMs = this.now();
      const outputs = await this.session.run({ [this.config.inputName]: inputTensor });
      const inferEndMs = this.now();

      if (token !== this.lifecycleToken) {
        return null;
      }

      outputTensor = outputs[this.config.outputName] ?? null;
      if (!outputTensor) {
        throw new Error(`Model output tensor '${this.config.outputName}' is missing.`);
      }

      if (!(outputTensor.data instanceof Float32Array)) {
        throw new Error(`Model output '${this.config.outputName}' must be a Float32Array.`);
      }

      const expectedPredictions = computeExpectedPredictions(
        this.config.inputWidth,
        this.config.inputHeight,
        this.config.strides,
      );
      const expectedRowWidth = 5 + this.config.numClasses;
      if (
        outputTensor.dims.length !== 3 ||
        outputTensor.dims[0] !== 1 ||
        outputTensor.dims[1] !== expectedPredictions ||
        outputTensor.dims[2] !== expectedRowWidth
      ) {
        throw new Error(
          `Unexpected output tensor dims: expected [1, ${expectedPredictions}, ${expectedRowWidth}], received [${outputTensor.dims.join(', ')}].`,
        );
      }

      const detections = decodeYoloxOutput(outputTensor.data, preprocessed.letterbox, {
        numClasses: this.config.numClasses,
        strides: this.config.strides,
        confidenceThreshold: this.config.confidenceThreshold,
        iouThreshold: this.config.iouThreshold,
        maxDetections: this.config.maxDetections,
      });

      const totalEndMs = this.now();
      const inferenceTimeMs = Math.max(0, inferEndMs - inferStartMs);
      const totalTimeMs = Math.max(0, totalEndMs - totalStartMs);

      this.frameCounter += 1;
      this.inferenceTimeSumMs += inferenceTimeMs;
      this.totalTimeSumMs += totalTimeMs;

      if (this.fpsWindowStartMs === null) {
        this.fpsWindowStartMs = totalEndMs;
        this.fpsWindowFrames = 1;
      } else {
        this.fpsWindowFrames += 1;
      }

      const elapsedWindowSec = (totalEndMs - this.fpsWindowStartMs) / 1000;
      const fps = elapsedWindowSec > 0 ? this.fpsWindowFrames / elapsedWindowSec : this.metrics.fps;
      if (elapsedWindowSec >= 2) {
        this.fpsWindowStartMs = totalEndMs;
        this.fpsWindowFrames = 0;
      }

      this.metrics = {
        framesProcessed: this.frameCounter,
        framesDropped: this.metrics.framesDropped,
        fps,
        lastInferenceMs: inferenceTimeMs,
        averageInferenceMs: this.inferenceTimeSumMs / this.frameCounter,
        averageTotalTimeMs: this.totalTimeSumMs / this.frameCounter,
        lastDetectionCount: detections.length,
      };

      const nextState: DetectionEngineState = this.getState() === 'PAUSED' ? 'PAUSED' : 'READY';
      this.setState(nextState, null);

      return {
        frameId: this.frameCounter,
        timestampMs: totalEndMs,
        frameWidth: source.width,
        frameHeight: source.height,
        detections,
        inferenceTimeMs,
        totalTimeMs,
        modelId: this.config.modelId,
      };
    } catch (error) {
      if (token !== this.lifecycleToken) {
        return null;
      }
      const msg =
        error instanceof Error ? error.message : 'Object detection inference execution failed.';
      throw this.setError(msg);
    } finally {
      inputTensor?.dispose?.();
      outputTensor?.dispose?.();
      if (token === this.lifecycleToken) {
        this.inFlight = false;
      }
    }
  }

  public pause(): void {
    if (this.state === 'READY' || this.state === 'RUNNING') {
      this.setState('PAUSED', null);
    }
  }

  public resume(): void {
    if (this.state === 'PAUSED') {
      this.setState('READY', null);
    }
  }

  /**
   * Releases the ONNX session, clears reusable buffers, and resets lifecycle to `IDLE`.
   */
  public async dispose(): Promise<void> {
    this.lifecycleToken += 1;
    this.inFlight = false;
    this.initPromise = null;

    const sessionToRelease = this.session;
    this.session = null;
    this.runtime = null;
    this.inputBuffer = null;
    this.scratchCanvas = null;
    this.metrics = createInitialMetrics();
    this.frameCounter = 0;
    this.inferenceTimeSumMs = 0;
    this.totalTimeSumMs = 0;
    this.fpsWindowStartMs = null;
    this.fpsWindowFrames = 0;

    try {
      await sessionToRelease?.release?.();
    } finally {
      this.setState('IDLE', null);
    }
  }
}

export const objectDetectionService = new ObjectDetectionService();
