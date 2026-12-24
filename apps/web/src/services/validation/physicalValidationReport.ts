import type { CameraState } from '../camera/cameraTypes';
import type { DepthEngineState } from '../depth/depthTypes';
import type { DetectionEngineState } from '../detection/detectionTypes';
import type { RuntimePerformanceSnapshot } from '../runtime/runtimePerformanceMonitor';

export type ValidationTestStatus =
  | 'AUTOMATED_PASSED'
  | 'PHYSICAL_PASSED'
  | 'PHYSICAL_PENDING'
  | 'PHYSICAL_FAILED'
  | 'MEASUREMENT_UNAVAILABLE';

export type ValidationCategory =
  | 'camera_lifecycle'
  | 'yolox_nano'
  | 'depth_anything_v2'
  | 'spatial_association'
  | 'performance_stability'
  | 'safari_lifecycle'
  | 'speech_voice';

export interface PhysicalValidationRecord {
  readonly testId: string;
  readonly testName: string;
  readonly category: ValidationCategory;
  readonly deviceInfo: string;
  readonly browserInfo: string;
  readonly startedAtIso: string | null;
  readonly endedAtIso: string | null;
  readonly measuredLatencyMs: number | null;
  readonly runtimeState: string;
  readonly status: ValidationTestStatus;
  readonly observedIssues: string;
  readonly reviewerNotes: string;
}

export interface PhysicalValidationReport {
  readonly schemaVersion: '1.0.0';
  readonly generatedAtIso: string;
  readonly deviceInfo: string;
  readonly browserInfo: string;
  readonly containsRawMedia: false;
  readonly summary: Record<ValidationTestStatus, number>;
  readonly records: readonly PhysicalValidationRecord[];
}

const DEFAULT_PROTOCOL_ITEMS: ReadonlyArray<{
  readonly testId: string;
  readonly testName: string;
  readonly category: ValidationCategory;
}> = [
  {
    testId: 'cam-lifecycle-1',
    testName: 'Rear camera permission, start, stop, restart, and tab ownership',
    category: 'camera_lifecycle',
  },
  {
    testId: 'yolox-nano-1',
    testName: 'YOLOX-Nano indoor object detection (laptop, chair, cup, person, backpack, bottle)',
    category: 'yolox_nano',
  },
  {
    testId: 'depth-v2-1',
    testName: 'Depth Anything V2 relative-depth loading, heatmap, and movement stability',
    category: 'depth_anything_v2',
  },
  {
    testId: 'spatial-assoc-1',
    testName: 'Object-to-depth ROI mapping, timestamp matching, and stale rejection',
    category: 'spatial_association',
  },
  {
    testId: 'stability-5m',
    testName: 'Long-running stability stage (5 min)',
    category: 'performance_stability',
  },
  {
    testId: 'stability-10m',
    testName: 'Long-running stability stage (10 min)',
    category: 'performance_stability',
  },
  {
    testId: 'stability-20m',
    testName: 'Long-running stability stage (20 min)',
    category: 'performance_stability',
  },
  {
    testId: 'safari-lifecycle-1',
    testName: 'Safari background/foreground, lock/unlock, and Wi-Fi reconnect recovery',
    category: 'safari_lifecycle',
  },
  {
    testId: 'speech-voice-1',
    testName: 'Multilingual speech (en-IN, kn-IN, hi-IN), cancellation, and priority',
    category: 'speech_voice',
  },
];

export function createDefaultIPhone14Checklist(
  deviceInfo = 'iPhone 14 (unverified)',
  browserInfo = 'iOS Safari (unverified)',
): PhysicalValidationRecord[] {
  return DEFAULT_PROTOCOL_ITEMS.map((item) => ({
    testId: item.testId,
    testName: item.testName,
    category: item.category,
    deviceInfo,
    browserInfo,
    startedAtIso: null,
    endedAtIso: null,
    measuredLatencyMs: null,
    runtimeState: 'NOT_RUN',
    status: 'PHYSICAL_PENDING',
    observedIssues: '',
    reviewerNotes: '',
  }));
}

export function formatRuntimeStateSummary(
  cameraState: CameraState,
  detectionState: DetectionEngineState,
  depthState: DepthEngineState,
  perf: RuntimePerformanceSnapshot | null,
): string {
  const fps = perf ? `${perf.processingFps}fps` : 'fps=N/A';
  const stale = perf ? `${perf.staleResults}` : 'N/A';
  return `cam=${cameraState}, det=${detectionState}, depth=${depthState}, ${fps}, stale=${stale}`;
}

export function buildPhysicalValidationReport(
  records: readonly PhysicalValidationRecord[],
  deviceInfo: string,
  browserInfo: string,
  nowIso: string = new Date().toISOString(),
): PhysicalValidationReport {
  const summary: Record<ValidationTestStatus, number> = {
    AUTOMATED_PASSED: 0,
    PHYSICAL_PASSED: 0,
    PHYSICAL_PENDING: 0,
    PHYSICAL_FAILED: 0,
    MEASUREMENT_UNAVAILABLE: 0,
  };
  for (const r of records) {
    summary[r.status] += 1;
  }

  return {
    schemaVersion: '1.0.0',
    generatedAtIso: nowIso,
    deviceInfo,
    browserInfo,
    containsRawMedia: false,
    summary,
    records,
  };
}

export function formatValidationReportJson(report: PhysicalValidationReport): string {
  return JSON.stringify(report, null, 2);
}

export function formatValidationReportMarkdown(report: PhysicalValidationReport): string {
  const lines: string[] = [
    '# VISIONAID AI — iPhone 14 Physical Validation Report',
    '',
    `- **Generated:** ${report.generatedAtIso}`,
    `- **Device:** ${report.deviceInfo}`,
    `- **Browser:** ${report.browserInfo}`,
    `- **Contains Raw Media:** ${report.containsRawMedia ? 'Yes' : 'No'}`,
    '',
    '## Summary',
    `- Physical Passed: ${report.summary.PHYSICAL_PASSED}`,
    `- Physical Pending: ${report.summary.PHYSICAL_PENDING}`,
    `- Physical Failed: ${report.summary.PHYSICAL_FAILED}`,
    `- Measurement Unavailable: ${report.summary.MEASUREMENT_UNAVAILABLE}`,
    `- Automated Passed: ${report.summary.AUTOMATED_PASSED}`,
    '',
    '## Test Records',
    '',
    '| ID | Test | Status | Latency (ms) | Runtime State | Issues | Notes |',
    '|---|---|---|---|---|---|---|',
  ];

  for (const r of report.records) {
    const latency =
      r.measuredLatencyMs !== null && Number.isFinite(r.measuredLatencyMs)
        ? r.measuredLatencyMs.toFixed(1)
        : 'Measurement unavailable';
    lines.push(
      `| ${r.testId} | ${r.testName} | ${r.status} | ${latency} | ${r.runtimeState} | ${r.observedIssues || '-'} | ${r.reviewerNotes || '-'} |`,
    );
  }

  return lines.join('\n');
}
