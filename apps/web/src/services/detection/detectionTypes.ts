/**
 * Axis-aligned bounding box expressed in normalized coordinates relative to the
 * source frame dimensions, with the origin at the top-left corner.
 *
 * Each value lies in the closed interval [0, 1]:
 * - `x`: left edge offset as a fraction of frame width
 * - `y`: top edge offset as a fraction of frame height
 * - `width`: box span as a fraction of frame width
 * - `height`: box span as a fraction of frame height
 */
export interface BoundingBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Single object detection returned after confidence filtering and suppression.
 */
export interface Detection {
  readonly id: string;
  readonly classId: number;
  readonly label: string;
  readonly confidence: number;
  readonly box: BoundingBox;
}

/**
 * Aggregated detection output produced for one processed video frame.
 */
export interface DetectionResult {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly detections: readonly Detection[];
  readonly inferenceTimeMs: number;
  readonly totalTimeMs: number;
  readonly modelId: string;
}

/**
 * Runtime performance telemetry tracked by the detection engine.
 */
export interface DetectionMetrics {
  readonly framesProcessed: number;
  readonly framesDropped: number;
  readonly fps: number;
  readonly lastInferenceMs: number;
  readonly averageInferenceMs: number;
  readonly averageTotalTimeMs: number;
  readonly lastDetectionCount: number;
}

/**
 * Lifecycle state of the on-device detection engine.
 */
export type DetectionEngineState =
  'IDLE' | 'LOADING_MODEL' | 'READY' | 'RUNNING' | 'PAUSED' | 'ERROR';

/**
 * Color channel ordering expected by a detection model's input tensor.
 */
export type ModelColorOrder = 'RGB' | 'BGR';

/**
 * Supported browser execution backends for on-device inference.
 */
export type ModelExecutionProvider = 'wasm' | 'webgl' | 'webgpu';

/**
 * Configuration describing model assets, tensor contract, preprocessing, and
 * postprocessing thresholds for an on-device object detection model.
 */
export interface ModelConfiguration {
  readonly modelId: string;
  readonly modelUrl: string;
  readonly inputWidth: number;
  readonly inputHeight: number;
  readonly inputName: string;
  readonly outputName: string;
  readonly colorOrder: ModelColorOrder;
  readonly valueRange: readonly [number, number];
  readonly letterboxPadValue: number;
  readonly strides: readonly number[];
  readonly numClasses: number;
  readonly confidenceThreshold: number;
  readonly iouThreshold: number;
  readonly maxDetections: number;
  readonly executionProviders: readonly ModelExecutionProvider[];
}
