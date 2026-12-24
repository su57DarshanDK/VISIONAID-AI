import {
  DEFAULT_ORT_NUM_THREADS,
  DEFAULT_ORT_WASM_PATHS,
  type OrtRuntimeAdapter,
  type OrtSessionLike,
  type OrtTensorLike,
} from '../detection/objectDetectionService';
import type { DetectionEngineState } from '../detection/detectionTypes';
import {
  manifestToHazardConfig,
  validateHazardModelManifest,
  verifyBufferSha256,
} from './hazardManifest';
import {
  HAZARD_PREDICTION_ROWS,
  HAZARD_ROW_WIDTH,
  decodeHazardYoloxOutput,
} from './hazardPostprocess';
import { preprocessRgbaForHazardModel } from './hazardPreprocess';
import type {
  HazardAvailabilityStatus,
  HazardDetection,
  HazardDetectionResult,
  HazardModelConfiguration,
  HazardModelManifest,
  HazardModelValidationStatus,
} from './hazardTypes';

export interface HazardModelServiceOptions {
  readonly runtimeAdapter?: OrtRuntimeAdapter;
  readonly fetchFn?: typeof fetch;
  readonly wasmPaths?: string;
  readonly numThreads?: number;
}

function getSafariSafeFetch(customFetch?: typeof fetch): typeof fetch {
  if (customFetch) return customFetch;
  if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
    return window.fetch.bind(window);
  }
  return globalThis.fetch.bind(globalThis);
}

async function loadDefaultOrtAdapter(): Promise<OrtRuntimeAdapter> {
  const ort = await import('onnxruntime-web');
  return {
    env: ort.env as unknown as OrtRuntimeAdapter['env'],
    createTensor: (type, data, dims) =>
      new ort.Tensor(type, data, dims as number[]) as unknown as OrtTensorLike,
    createSession: async (bytes, options) =>
      (await ort.InferenceSession.create(bytes, {
        executionProviders: [...options.executionProviders],
        graphOptimizationLevel: options.graphOptimizationLevel,
      })) as unknown as OrtSessionLike,
  };
}

export class HazardModelService {
  private state: DetectionEngineState = 'IDLE';
  private availability: HazardAvailabilityStatus = 'MODEL_UNAVAILABLE';
  private validationStatus: HazardModelValidationStatus = 'NOT_TRAINED_TEMPLATE';
  private lastError: string | null = null;
  private config: HazardModelConfiguration | null = null;
  private session: OrtSessionLike | null = null;
  private adapter: OrtRuntimeAdapter | null = null;
  private initPromise: Promise<void> | null = null;
  private isInferring = false;
  private reusableInputBuffer: Float32Array | undefined;
  private disposed = false;

  private readonly customAdapter?: OrtRuntimeAdapter;
  private readonly fetchFn: typeof fetch;
  private readonly wasmPaths: string;
  private readonly numThreads: number;

  constructor(options: HazardModelServiceOptions = {}) {
    this.customAdapter = options.runtimeAdapter;
    this.fetchFn = getSafariSafeFetch(options.fetchFn);
    this.wasmPaths = options.wasmPaths ?? DEFAULT_ORT_WASM_PATHS;
    this.numThreads = options.numThreads ?? DEFAULT_ORT_NUM_THREADS;
  }

  public getState(): DetectionEngineState {
    return this.state;
  }

  public getAvailability(): HazardAvailabilityStatus {
    return this.availability;
  }

  public getValidationStatus(): HazardModelValidationStatus {
    return this.validationStatus;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public isReadyForInference(): boolean {
    return (
      !this.disposed &&
      this.session !== null &&
      this.config !== null &&
      (this.state === 'READY' || this.state === 'RUNNING')
    );
  }

  public async initializeFromManifest(manifest: HazardModelManifest): Promise<boolean> {
    if (this.disposed) {
      throw new Error('Cannot initialize disposed HazardModelService.');
    }
    if (this.initPromise) {
      await this.initPromise;
      return this.isReadyForInference();
    }
    if (this.session && this.config?.modelId === manifest.id) {
      return true;
    }

    this.initPromise = this._doInitialize(manifest);
    try {
      await this.initPromise;
      return this.isReadyForInference();
    } finally {
      this.initPromise = null;
    }
  }

  private async _doInitialize(manifest: HazardModelManifest): Promise<void> {
    this.lastError = null;
    this.validationStatus = manifest.validationStatus;

    const manifestCheck = validateHazardModelManifest(manifest);
    if (!manifestCheck.valid) {
      this.state = 'ERROR';
      this.availability = 'ERROR';
      this.lastError = manifestCheck.errors.join(' ');
      return;
    }

    if (!manifestCheck.isTrained) {
      this.state = 'IDLE';
      this.availability = 'MODEL_NOT_TRAINED';
      this.lastError =
        'Road hazard model is NOT_TRAINED_TEMPLATE; inference disabled until a trained model is provided.';
      return;
    }

    this.state = 'LOADING_MODEL';

    try {
      const response = await this.fetchFn(manifest.modelUrl);
      if (!response.ok) {
        this.state = 'IDLE';
        this.availability = 'MODEL_UNAVAILABLE';
        this.lastError = `Hazard model file unavailable (HTTP ${response.status}).`;
        return;
      }

      const modelBytes = await response.arrayBuffer();
      if (manifest.sha256) {
        const checksumOk = await verifyBufferSha256(modelBytes, manifest.sha256);
        if (!checksumOk) {
          this.state = 'ERROR';
          this.availability = 'ERROR';
          this.lastError = 'Hazard model SHA-256 checksum mismatch.';
          return;
        }
      }

      const adapter = this.customAdapter ?? (await loadDefaultOrtAdapter());
      adapter.env.wasm.wasmPaths = this.wasmPaths;
      adapter.env.wasm.numThreads = this.numThreads;
      adapter.env.wasm.proxy = false;

      const cfg = manifestToHazardConfig(manifest);
      const session = await adapter.createSession(modelBytes, {
        executionProviders: cfg.executionProviders,
        graphOptimizationLevel: 'all',
      });

      if (!session.inputNames.includes(cfg.inputName)) {
        await session.release?.();
        this.state = 'ERROR';
        this.availability = 'ERROR';
        this.lastError = `Missing expected input tensor "${cfg.inputName}".`;
        return;
      }
      if (!session.outputNames.includes(cfg.outputName)) {
        await session.release?.();
        this.state = 'ERROR';
        this.availability = 'ERROR';
        this.lastError = `Missing expected output tensor "${cfg.outputName}".`;
        return;
      }

      if (this.disposed) {
        await session.release?.();
        return;
      }

      this.adapter = adapter;
      this.config = cfg;
      this.session = session;
      this.state = 'READY';
      this.availability = manifestCheck.isValidated ? 'READY' : 'MODEL_UNVALIDATED';
    } catch (err) {
      this.state = 'ERROR';
      this.availability = 'ERROR';
      this.lastError = err instanceof Error ? err.message : String(err);
    }
  }

  public async detectRgbaFrame(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    frameId: number,
    timestampMs: number,
  ): Promise<HazardDetectionResult | null> {
    if (
      !this.isReadyForInference() ||
      this.isInferring ||
      !this.session ||
      !this.adapter ||
      !this.config
    ) {
      return null;
    }

    this.isInferring = true;
    const t0 = performance.now();
    let inputTensor: OrtTensorLike | null = null;
    let outputTensor: OrtTensorLike | null = null;

    try {
      this.state = 'RUNNING';
      const pre = preprocessRgbaForHazardModel(rgba, width, height, this.reusableInputBuffer);
      this.reusableInputBuffer = pre.tensor;

      inputTensor = this.adapter.createTensor('float32', pre.tensor, pre.dims);
      const tInf0 = performance.now();
      const outputs = await this.session.run({
        [this.config.inputName]: inputTensor,
      });
      const inferenceTimeMs = performance.now() - tInf0;

      outputTensor = outputs[this.config.outputName] ?? null;
      if (!outputTensor || !(outputTensor.data instanceof Float32Array)) {
        throw new Error('Hazard model output tensor is missing or not Float32Array.');
      }

      if (
        outputTensor.dims[0] !== 1 ||
        outputTensor.dims[1] !== HAZARD_PREDICTION_ROWS ||
        outputTensor.dims[2] !== HAZARD_ROW_WIDTH
      ) {
        throw new Error(
          `Unexpected hazard output dims [${outputTensor.dims.join(', ')}]; expected [1, 3549, 11].`,
        );
      }

      const decoded = decodeHazardYoloxOutput(outputTensor.data, pre.metadata, {
        confidenceThreshold: this.config.confidenceThreshold,
        iouThreshold: this.config.iouThreshold,
        maxDetections: this.config.maxDetections,
      });

      const hazards: HazardDetection[] = decoded.map((cand, idx) => ({
        id: `hazard-${frameId}-${cand.classId}-${idx}`,
        classId: cand.classId,
        label: cand.label,
        confidence: cand.confidence,
        consecutiveHits: 1,
        isTemporallyConfirmed: false,
        box: cand.box,
        frameId,
        timestampMs,
        modelVersion: this.config!.modelVersion,
        validity:
          cand.confidence >= this.config!.confidenceThreshold
            ? 'VALID'
            : 'LOW_CONFIDENCE_CANDIDATE',
        relativeDepthMedian: null,
        depthQualityStatus: 'UNAVAILABLE',
        depthConfidence: 0,
        calibratedDistanceMeters: null,
        isMetricCalibrated: false,
      }));

      if (!this.disposed) {
        this.state = 'READY';
      }

      return {
        frameId,
        timestampMs,
        frameWidth: width,
        frameHeight: height,
        hazards,
        inferenceTimeMs,
        totalTimeMs: performance.now() - t0,
        modelId: this.config.modelId,
        modelVersion: this.config.modelVersion,
        validationStatus: this.validationStatus,
      };
    } catch (err) {
      this.state = 'ERROR';
      this.availability = 'ERROR';
      this.lastError = err instanceof Error ? err.message : String(err);
      return null;
    } finally {
      inputTensor?.dispose?.();
      outputTensor?.dispose?.();
      this.isInferring = false;
    }
  }

  public pause(): void {
    if (this.state === 'READY' || this.state === 'RUNNING') {
      this.state = 'PAUSED';
      if (this.availability === 'READY' || this.availability === 'RUNNING') {
        this.availability = 'PAUSED';
      }
    }
  }

  public resume(): void {
    if (this.state === 'PAUSED' && this.session) {
      this.state = 'READY';
      this.availability = this.validationStatus === 'VALIDATED' ? 'READY' : 'MODEL_UNVALIDATED';
    }
  }

  public async dispose(): Promise<void> {
    this.disposed = true;
    const sess = this.session;
    this.session = null;
    this.adapter = null;
    this.config = null;
    this.reusableInputBuffer = undefined;
    this.state = 'IDLE';
    this.availability = 'MODEL_UNAVAILABLE';
    if (sess?.release) {
      await sess.release();
    }
  }
}
