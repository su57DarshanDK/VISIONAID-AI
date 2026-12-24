import {
  HAZARD_CLASS_COUNT,
  HAZARD_CLASS_ORDER,
  type HazardModelConfiguration,
  type HazardModelManifest,
} from './hazardTypes';

export interface ManifestValidationResult {
  readonly valid: boolean;
  readonly isTrained: boolean;
  readonly isValidated: boolean;
  readonly errors: readonly string[];
}

const SHA256_HEX_RE = /^[a-fA-F0-9]{64}$/;

export function validateHazardModelManifest(manifest: unknown): ManifestValidationResult {
  const errors: string[] = [];
  if (!manifest || typeof manifest !== 'object') {
    return {
      valid: false,
      isTrained: false,
      isValidated: false,
      errors: ['Manifest must be a JSON object.'],
    };
  }

  const m = manifest as Partial<HazardModelManifest>;
  if (m.architecture !== 'YOLOX-Tiny') {
    errors.push(`Expected architecture "YOLOX-Tiny", got "${String(m.architecture)}".`);
  }
  if (!m.id || typeof m.id !== 'string') {
    errors.push('Missing manifest id.');
  }
  if (!m.version || typeof m.version !== 'string') {
    errors.push('Missing manifest version.');
  }
  if (!m.modelUrl || typeof m.modelUrl !== 'string') {
    errors.push('Missing manifest modelUrl.');
  }

  if (
    !m.input ||
    m.input.shape?.[0] !== 1 ||
    m.input.shape?.[1] !== 3 ||
    m.input.shape?.[2] !== 416 ||
    m.input.shape?.[3] !== 416
  ) {
    errors.push('Input tensor shape must be [1, 3, 416, 416].');
  }
  if (m.input?.colorOrder !== 'BGR') {
    errors.push('Input colorOrder must be "BGR" for YOLOX-Tiny.');
  }
  if (m.input?.letterboxPadValue !== 114) {
    errors.push('Input letterboxPadValue must be 114.');
  }
  if (!m.input?.valueRange || m.input.valueRange[0] !== 0 || m.input.valueRange[1] !== 255) {
    errors.push('Input valueRange must be [0, 255].');
  }

  if (
    !m.output ||
    m.output.shape?.[0] !== 1 ||
    m.output.shape?.[1] !== 3549 ||
    m.output.shape?.[2] !== 11
  ) {
    errors.push('Output tensor shape must be [1, 3549, 11] for 6-class YOLOX-Tiny.');
  }
  if (m.output?.classes !== HAZARD_CLASS_COUNT) {
    errors.push(`Output classes must be ${HAZARD_CLASS_COUNT}.`);
  }
  if (
    !Array.isArray(m.output?.strides) ||
    m.output.strides[0] !== 8 ||
    m.output.strides[1] !== 16 ||
    m.output.strides[2] !== 32
  ) {
    errors.push('Output strides must be [8, 16, 32].');
  }

  if (
    !Array.isArray(m.output?.classOrder) ||
    m.output.classOrder.length !== HAZARD_CLASS_COUNT ||
    m.output.classOrder.some((cls, idx) => cls !== HAZARD_CLASS_ORDER[idx])
  ) {
    errors.push(
      `Output classOrder must match locked 6-class taxonomy: ${HAZARD_CLASS_ORDER.join(', ')}.`,
    );
  }

  const isTrained =
    m.validationStatus !== 'NOT_TRAINED_TEMPLATE' && Boolean(m.trainingProvenance?.trained);

  if (isTrained && (!m.sha256 || !SHA256_HEX_RE.test(m.sha256))) {
    errors.push('Trained model manifest must include a valid 64-char SHA-256 hex digest.');
  }
  if (m.sha256 !== null && m.sha256 !== undefined && !SHA256_HEX_RE.test(m.sha256)) {
    errors.push('Manifest sha256 must be null or a 64-char hex digest.');
  }

  return {
    valid: errors.length === 0,
    isTrained,
    isValidated: m.validationStatus === 'VALIDATED' && isTrained,
    errors,
  };
}

export function manifestToHazardConfig(manifest: HazardModelManifest): HazardModelConfiguration {
  return {
    modelId: manifest.id,
    modelVersion: manifest.version,
    modelUrl: manifest.modelUrl,
    inputWidth: 416,
    inputHeight: 416,
    inputName: manifest.input.name,
    outputName: manifest.output.name,
    colorOrder: 'BGR',
    valueRange: [0, 255],
    letterboxPadValue: 114,
    strides: [8, 16, 32],
    numClasses: 6,
    confidenceThreshold: manifest.thresholds.confidenceThreshold,
    iouThreshold: manifest.thresholds.iouThreshold,
    maxDetections: manifest.thresholds.maxDetections,
    executionProviders: ['wasm'],
  };
}

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto is unavailable for SHA-256 verification.');
  }
  const digest = await subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export async function verifyBufferSha256(
  buffer: ArrayBuffer,
  expectedHex: string,
): Promise<boolean> {
  if (!SHA256_HEX_RE.test(expectedHex)) {
    return false;
  }
  const actual = await computeSha256Hex(buffer);
  return actual.toUpperCase() === expectedHex.toUpperCase();
}
