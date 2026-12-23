import type { ObjectSpatialEstimate } from '../spatial/spatialTypes';
import type {
  CalibrationSample,
  CalibrationSampleSplit,
  CameraConfiguration,
} from './calibrationTypes';

export const MIN_GROUND_TRUTH_METERS = 0.2;
export const MAX_GROUND_TRUTH_METERS = 20.0;
export const DEFAULT_PREPROCESSING_VERSION = 'dav2-rgb-imagenet-letterbox-252-v1' as const;

export interface CaptureSampleInput {
  readonly estimate: ObjectSpatialEstimate;
  readonly groundTruthDistanceMeters: number;
  readonly split: CalibrationSampleSplit;
  readonly cameraConfig: CameraConfiguration;
  readonly sampleId?: string;
  readonly collectedAtIso?: string;
  readonly verifiedByResearcher?: boolean;
}

export interface SampleValidationResult {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

export function validateGroundTruthDistance(meters: number): SampleValidationResult {
  const reasons: string[] = [];
  if (!Number.isFinite(meters)) {
    reasons.push('Ground-truth distance must be a finite number.');
  } else if (meters < MIN_GROUND_TRUTH_METERS || meters > MAX_GROUND_TRUTH_METERS) {
    reasons.push(
      `Ground-truth distance must be within [${MIN_GROUND_TRUTH_METERS}, ${MAX_GROUND_TRUTH_METERS}] m.`,
    );
  }
  return { valid: reasons.length === 0, reasons };
}

export function validateCalibrationSample(sample: CalibrationSample): SampleValidationResult {
  const reasons: string[] = [];
  const gtCheck = validateGroundTruthDistance(sample.groundTruthDistanceMeters);
  reasons.push(...gtCheck.reasons);

  if (!sample.id || sample.id.trim().length === 0) {
    reasons.push('Sample ID must be non-empty.');
  }
  if (!Number.isFinite(sample.relativeDepthMedian)) {
    reasons.push('relativeDepthMedian must be finite.');
  }
  if (!Number.isFinite(sample.relativeDepthIqr) || sample.relativeDepthIqr < 0) {
    reasons.push('relativeDepthIqr must be finite and non-negative.');
  }
  if (
    !Number.isFinite(sample.validPixelRatio) ||
    sample.validPixelRatio <= 0 ||
    sample.validPixelRatio > 1
  ) {
    reasons.push('validPixelRatio must be in (0, 1].');
  }
  if (sample.depthKind !== 'relative-inverse') {
    reasons.push(`Unsupported depthKind: ${sample.depthKind}.`);
  }
  if (sample.cameraConfig.videoWidth <= 0 || sample.cameraConfig.videoHeight <= 0) {
    reasons.push('Camera video dimensions must be positive.');
  }

  return { valid: reasons.length === 0, reasons };
}

/**
 * Creates a `CalibrationSample` from an `ObjectSpatialEstimate` and a manually
 * measured ground-truth distance. Raw camera frames are never stored.
 *
 * `verifiedByResearcher` defaults to `false` so manually entered values are
 * never automatically treated as verified ground truth.
 */
export function createCalibrationSample(input: CaptureSampleInput): CalibrationSample | null {
  const { estimate, groundTruthDistanceMeters, split, cameraConfig } = input;
  const gtCheck = validateGroundTruthDistance(groundTruthDistanceMeters);
  if (!gtCheck.valid) {
    return null;
  }

  if (
    estimate.relativeDepthMedian === null ||
    !Number.isFinite(estimate.relativeDepthMedian) ||
    estimate.qualityStatus === 'STALE' ||
    estimate.qualityStatus === 'UNAVAILABLE'
  ) {
    return null;
  }

  const id =
    input.sampleId ??
    `cal-${split}-${estimate.classId}-${Math.round(estimate.depthTimestampMs)}-${Math.random().toString(36).slice(2, 7)}`;

  const sample: CalibrationSample = {
    id,
    split,
    label: estimate.label,
    classId: estimate.classId,
    relativeDepthMedian: estimate.relativeDepthMedian,
    relativeDepthIqr: estimate.relativeDepthIqr ?? 0,
    depthKind: estimate.depthKind,
    roi: {
      boxX: estimate.box.x,
      boxY: estimate.box.y,
      boxWidth: estimate.box.width,
      boxHeight: estimate.box.height,
      validPixelCount: estimate.validPixelCount,
      totalRoiPixels: estimate.totalRoiPixels,
    },
    groundTruthDistanceMeters,
    sourceFrameTimestampMs: estimate.detectionTimestampMs,
    depthTimestampMs: estimate.depthTimestampMs,
    cameraConfig,
    validPixelRatio: estimate.validPixelRatio,
    detectionConfidence: estimate.detectionConfidence,
    collectedAtIso: input.collectedAtIso ?? new Date().toISOString(),
    verifiedByResearcher: input.verifiedByResearcher ?? false,
    accepted: true,
  };

  return validateCalibrationSample(sample).valid ? sample : null;
}

/**
 * In-memory collector separating `'calibration'` and `'validation'` samples.
 */
export class CalibrationDataCollector {
  private readonly samples: CalibrationSample[] = [];

  public getAllSamples(): readonly CalibrationSample[] {
    return [...this.samples];
  }

  public getSamplesBySplit(split: CalibrationSampleSplit): readonly CalibrationSample[] {
    return this.samples.filter((s) => s.split === split);
  }

  public addSample(sample: CalibrationSample): boolean {
    if (!validateCalibrationSample(sample).valid) {
      return false;
    }
    if (this.samples.some((s) => s.id === sample.id)) {
      return false;
    }
    this.samples.push(sample);
    return true;
  }

  public setSampleAccepted(sampleId: string, accepted: boolean, rejectionNote?: string): boolean {
    const idx = this.samples.findIndex((s) => s.id === sampleId);
    if (idx < 0) return false;
    const current = this.samples[idx]!;
    this.samples[idx] = {
      ...current,
      accepted,
      ...(rejectionNote !== undefined ? { rejectionNote } : {}),
    };
    return true;
  }

  public setSampleVerified(sampleId: string, verified: boolean): boolean {
    const idx = this.samples.findIndex((s) => s.id === sampleId);
    if (idx < 0) return false;
    this.samples[idx] = {
      ...this.samples[idx]!,
      verifiedByResearcher: verified,
    };
    return true;
  }

  public removeSample(sampleId: string): boolean {
    const idx = this.samples.findIndex((s) => s.id === sampleId);
    if (idx < 0) return false;
    this.samples.splice(idx, 1);
    return true;
  }

  public clear(): void {
    this.samples.length = 0;
  }

  public loadSamples(samples: readonly CalibrationSample[]): void {
    this.samples.length = 0;
    for (const s of samples) {
      this.addSample(s);
    }
  }
}
