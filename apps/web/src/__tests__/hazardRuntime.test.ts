import { describe, expect, it, vi } from 'vitest';
import type { DepthMap } from '../services/depth/depthTypes';
import type {
  OrtRuntimeAdapter,
  OrtSessionLike,
} from '../services/detection/objectDetectionService';
import { associateHazardsWithDepth } from '../services/hazards/hazardDepthAssociation';
import {
  computeSha256Hex,
  validateHazardModelManifest,
  verifyBufferSha256,
} from '../services/hazards/hazardManifest';
import { HazardModelService } from '../services/hazards/hazardModelService';
import { HazardOrchestrator } from '../services/hazards/hazardOrchestrator';
import {
  HAZARD_PREDICTION_ROWS,
  HAZARD_ROW_WIDTH,
  decodeHazardYoloxOutput,
} from '../services/hazards/hazardPostprocess';
import {
  HAZARD_PAD_VALUE,
  computeHazardLetterbox,
  preprocessRgbaForHazardModel,
} from '../services/hazards/hazardPreprocess';
import { assessHazardRisk } from '../services/hazards/hazardRiskAssessment';
import {
  HAZARD_CLASS_ORDER,
  type HazardDetection,
  type HazardDetectionResult,
  type HazardModelManifest,
} from '../services/hazards/hazardTypes';
import { HazardWarningAdapter } from '../services/hazards/hazardWarningAdapter';

function makeValidManifest(overrides: Partial<HazardModelManifest> = {}): HazardModelManifest {
  return {
    schemaVersion: '0.3.0',
    id: 'yolox-tiny-road-hazard-6class',
    name: 'YOLOX-Tiny Indian Road Hazard Detector',
    architecture: 'YOLOX-Tiny',
    version: '1.0.0-test',
    validationStatus: 'VALIDATED',
    license: 'Apache-2.0',
    modelUrl: '/models/yolox_tiny_road_hazard.onnx',
    sha256: 'A'.repeat(64),
    trainingProvenance: { trained: true },
    runtime: 'onnxruntime-web (wasm)',
    input: {
      name: 'images',
      shape: [1, 3, 416, 416],
      dtype: 'float32',
      colorOrder: 'BGR',
      valueRange: [0, 255],
      letterboxPadValue: 114,
    },
    output: {
      name: 'output',
      shape: [1, 3549, 11],
      dtype: 'float32',
      strides: [8, 16, 32],
      classes: 6,
      classOrder: HAZARD_CLASS_ORDER,
    },
    thresholds: {
      confidenceThreshold: 0.45,
      iouThreshold: 0.45,
      maxDetections: 20,
    },
    ...overrides,
  };
}

describe('Phase 5.7 Road Hazard Runtime (Synthetic Contract Tests)', () => {
  it('validates manifest schema and distinguishes NOT_TRAINED_TEMPLATE from trained models', () => {
    const template = makeValidManifest({
      validationStatus: 'NOT_TRAINED_TEMPLATE',
      sha256: null,
      trainingProvenance: { trained: false },
    });
    const resTpl = validateHazardModelManifest(template);
    expect(resTpl.valid).toBe(true);
    expect(resTpl.isTrained).toBe(false);
    expect(resTpl.isValidated).toBe(false);

    const badOrder = makeValidManifest({
      output: {
        name: 'output',
        shape: [1, 3549, 11],
        dtype: 'float32',
        strides: [8, 16, 32],
        classes: 6,
        classOrder: ['POTHOLE', 'POTHOLE', 'POTHOLE', 'POTHOLE', 'POTHOLE', 'POTHOLE'],
      },
    });
    const resBad = validateHazardModelManifest(badOrder);
    expect(resBad.valid).toBe(false);
    expect(resBad.errors.some((e) => e.includes('classOrder'))).toBe(true);
  });

  it('verifies SHA-256 checksums and rejects mismatches', async () => {
    const payload = new TextEncoder().encode('synthetic-onnx-bytes').buffer;
    const digest = await computeSha256Hex(payload);
    expect(await verifyBufferSha256(payload, digest)).toBe(true);
    expect(await verifyBufferSha256(payload, '0'.repeat(64))).toBe(false);
  });

  it('preprocesses RGBA into [1, 3, 416, 416] BGR [0, 255] with 114 letterbox padding', () => {
    const rgba = new Uint8ClampedArray(200 * 100 * 4);
    for (let i = 0; i < 200 * 100; i++) {
      rgba[i * 4] = 200; // R
      rgba[i * 4 + 1] = 100; // G
      rgba[i * 4 + 2] = 50; // B
      rgba[i * 4 + 3] = 255;
    }

    const pre = preprocessRgbaForHazardModel(rgba, 200, 100);
    expect(pre.dims).toEqual([1, 3, 416, 416]);
    expect(pre.metadata.padTop).toBe(104);
    expect(pre.metadata.padLeft).toBe(0);
    // Top padded row should be 114
    expect(pre.tensor[0]).toBe(HAZARD_PAD_VALUE);

    // Center pixel in BGR order
    const plane = 416 * 416;
    const centerIdx = 208 * 416 + 208;
    expect(pre.tensor[centerIdx]).toBe(50); // B
    expect(pre.tensor[plane + centerIdx]).toBe(100); // G
    expect(pre.tensor[2 * plane + centerIdx]).toBe(200); // R
  });

  it('decodes [1, 3549, 11] YOLOX-Tiny output with class-aware NMS and inverse letterbox', () => {
    const meta = computeHazardLetterbox(416, 416);
    const out = new Float32Array(HAZARD_PREDICTION_ROWS * HAZARD_ROW_WIDTH);

    // Row 0 (stride 8, gx=0, gy=0): POTHOLE (class 0)
    out[0] = 26; // centerX = 26 * 8 = 208
    out[1] = 26; // centerY = 26 * 8 = 208
    out[2] = Math.log(10); // w = 80
    out[3] = Math.log(10); // h = 80
    out[4] = 0.9; // obj
    out[5 + 0] = 0.95; // POTHOLE

    // Row 1 (overlapping same class POTHOLE -> suppressed by NMS)
    const r1 = HAZARD_ROW_WIDTH;
    out[r1] = 25;
    out[r1 + 1] = 26;
    out[r1 + 2] = Math.log(10);
    out[r1 + 3] = Math.log(10);
    out[r1 + 4] = 0.85;
    out[r1 + 5 + 0] = 0.9;

    // Row 2 (overlapping DIFFERENT class OPEN_DRAIN -> preserved)
    const r2 = 2 * HAZARD_ROW_WIDTH;
    out[r2] = 24;
    out[r2 + 1] = 26;
    out[r2 + 2] = Math.log(10);
    out[r2 + 3] = Math.log(10);
    out[r2 + 4] = 0.88;
    out[r2 + 5 + 1] = 0.9;

    const decoded = decodeHazardYoloxOutput(out, meta, {
      confidenceThreshold: 0.45,
      iouThreshold: 0.45,
      maxDetections: 10,
    });

    expect(decoded).toHaveLength(2);
    const first = decoded[0]!;
    const second = decoded[1]!;
    expect(first.label).toBe('POTHOLE');
    expect(second.label).toBe('OPEN_DRAIN');
    expect(first.box.x).toBeGreaterThanOrEqual(0);
    expect(first.box.x + first.box.width).toBeLessThanOrEqual(1);
  });

  it('handles MODEL_NOT_TRAINED, MODEL_UNAVAILABLE, checksum mismatch, and disposal safely', async () => {
    const svc = new HazardModelService();
    const okTpl = await svc.initializeFromManifest(
      makeValidManifest({
        validationStatus: 'NOT_TRAINED_TEMPLATE',
        sha256: null,
        trainingProvenance: { trained: false },
      }),
    );
    expect(okTpl).toBe(false);
    expect(svc.getAvailability()).toBe('MODEL_NOT_TRAINED');

    // Missing model HTTP 404
    const svc404 = new HazardModelService({
      fetchFn: (async () => new Response(null, { status: 404 })) as typeof fetch,
    });
    expect(await svc404.initializeFromManifest(makeValidManifest())).toBe(false);
    expect(svc404.getAvailability()).toBe('MODEL_UNAVAILABLE');

    // Checksum mismatch
    const bytes = new TextEncoder().encode('real-bytes').buffer;
    const svcBadHash = new HazardModelService({
      fetchFn: (async () => new Response(bytes, { status: 200 })) as typeof fetch,
    });
    expect(await svcBadHash.initializeFromManifest(makeValidManifest())).toBe(false);
    expect(svcBadHash.getAvailability()).toBe('ERROR');
    expect(svcBadHash.getLastError()).toContain('SHA-256');

    // Valid mocked ORT session + disposal
    const realHash = await computeSha256Hex(bytes);
    const releaseMock = vi.fn();
    const mockSession: OrtSessionLike = {
      inputNames: ['images'],
      outputNames: ['output'],
      run: async () => ({
        output: {
          dims: [1, 3549, 11],
          data: new Float32Array(3549 * 11),
          dispose: vi.fn(),
        },
      }),
      release: releaseMock,
    };
    const mockAdapter: OrtRuntimeAdapter = {
      env: { wasm: {} },
      createTensor: (_t, data, dims) => ({ dims, data, dispose: vi.fn() }),
      createSession: async () => mockSession,
    };
    const svcOk = new HazardModelService({
      runtimeAdapter: mockAdapter,
      fetchFn: (async () => new Response(bytes, { status: 200 })) as typeof fetch,
    });
    expect(await svcOk.initializeFromManifest(makeValidManifest({ sha256: realHash }))).toBe(true);
    expect(svcOk.getAvailability()).toBe('READY');
    await svcOk.dispose();
    expect(releaseMock).toHaveBeenCalledTimes(1);
    expect(svcOk.isReadyForInference()).toBe(false);
  });

  it('rejects stale frames in HazardOrchestrator without overlapping inference', async () => {
    const bytes = new TextEncoder().encode('orch-bytes').buffer;
    const realHash = await computeSha256Hex(bytes);
    const mockAdapter: OrtRuntimeAdapter = {
      env: { wasm: {} },
      createTensor: (_t, data, dims) => ({ dims, data, dispose: vi.fn() }),
      createSession: async () => ({
        inputNames: ['images'],
        outputNames: ['output'],
        run: async () => ({
          output: {
            dims: [1, 3549, 11],
            data: new Float32Array(3549 * 11),
          },
        }),
      }),
    };
    const svc = new HazardModelService({
      runtimeAdapter: mockAdapter,
      fetchFn: (async () => new Response(bytes, { status: 200 })) as typeof fetch,
    });
    await svc.initializeFromManifest(makeValidManifest({ sha256: realHash }));

    const now = 2000;
    const orch = new HazardOrchestrator(svc, { maxFrameAgeMs: 500, nowFn: () => now });
    orch.setEnabled(true);

    const rgba = new Uint8ClampedArray(64 * 64 * 4);
    // Stale frame (2000 - 1000 = 1000 > 500)
    const staleRes = await orch.processSharedFrame(rgba, 64, 64, 1, 1000);
    expect(staleRes).toBeNull();
    expect(orch.getStatus().staleResultsDropped).toBe(1);

    // Fresh frame
    const freshRes = await orch.processSharedFrame(rgba, 64, 64, 2, 1800);
    expect(freshRes).not.toBeNull();
    expect(orch.getStatus().framesProcessed).toBe(1);

    await orch.dispose();
  });

  it('associates relative depth without fabricating meters and assesses UNKNOWN when evidence is missing', () => {
    const baseHazard: HazardDetection = {
      id: 'h1',
      classId: 2,
      label: 'UNCOVERED_MANHOLE',
      confidence: 0.9,
      consecutiveHits: 3,
      isTemporallyConfirmed: true,
      box: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
      frameId: 10,
      timestampMs: 5000,
      modelVersion: '1.0.0',
      validity: 'VALID',
      relativeDepthMedian: null,
      depthQualityStatus: 'UNAVAILABLE',
      depthConfidence: 0,
      calibratedDistanceMeters: null,
      isMetricCalibrated: false,
    };

    // Without depth -> UNKNOWN risk
    const unknownRisk = assessHazardRisk(baseHazard);
    expect(unknownRisk.riskLevel).toBe('UNKNOWN');
    expect(unknownRisk.isActionableForVoice).toBe(false);

    // With valid depth map (no metric calibration) -> relative depth populated, meters remain null
    const depthData = new Float32Array(32 * 32).fill(0.75);
    const validMask = new Uint8Array(32 * 32).fill(1);
    const depthMap: DepthMap = {
      frameId: 10,
      timestampMs: 5050,
      width: 32,
      height: 32,
      kind: 'relative-inverse',
      values: depthData,
      validMask,
      validPixelCount: 32 * 32,
      minValue: 0.1,
      maxValue: 0.9,
      modelId: 'depth-anything-v2-small-q8',
      inferenceTimeMs: 40,
      transform: {
        sourceWidth: 640,
        sourceHeight: 480,
        inputWidth: 32,
        inputHeight: 32,
        scale: 32 / 640,
        resizedWidth: 32,
        resizedHeight: 24,
        padX: 0,
        padY: 4,
      },
    };
    const detResult: HazardDetectionResult = {
      frameId: 10,
      timestampMs: 5000,
      frameWidth: 640,
      frameHeight: 480,
      hazards: [baseHazard],
      inferenceTimeMs: 12,
      totalTimeMs: 15,
      modelId: 'yolox-tiny-road-hazard-6class',
      modelVersion: '1.0.0',
      validationStatus: 'VALIDATED',
    };

    const assoc = associateHazardsWithDepth(detResult, depthMap, { nowMs: 5100 });
    const h = assoc.hazards[0]!;
    expect(h.relativeDepthMedian).toBeCloseTo(0.75, 3);
    expect(h.calibratedDistanceMeters).toBeNull();
    expect(h.isMetricCalibrated).toBe(false);

    const risk = assessHazardRisk(h);
    expect(['HIGH', 'CRITICAL']).toContain(risk.riskLevel);
    expect(risk.isActionableForVoice).toBe(true);

    // Voice warning adapter: gates unvalidated models, enforces cooldown, prioritizes HIGH/CRITICAL
    const adapter = new HazardWarningAdapter({ cooldownMs: 5000 });
    expect(adapter.buildWarning(h, risk, 'NOT_TRAINED_TEMPLATE', 'en-IN', 5100)).toBeNull();

    const w1 = adapter.buildWarning(h, risk, 'VALIDATED', 'en-IN', 5100);
    expect(w1?.priority).toBe('high');
    expect(w1?.text).toContain('uncovered manhole');
    expect(w1?.text).not.toContain('m)');

    // Cooldown suppresses duplicate
    expect(adapter.buildWarning(h, risk, 'VALIDATED', 'en-IN', 6000)).toBeNull();
  });
});
