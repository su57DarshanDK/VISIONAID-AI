import { describe, expect, it } from 'vitest';
import {
  buildPhysicalValidationReport,
  createDefaultIPhone14Checklist,
  formatRuntimeStateSummary,
  formatValidationReportJson,
  formatValidationReportMarkdown,
} from '../services/validation/physicalValidationReport';

describe('Phase 5.9 iPhone 14 Physical Validation Schema & Lifecycle (Synthetic)', () => {
  it('initializes all physical tests as PHYSICAL_PENDING and never auto-marks passed', () => {
    const checklist = createDefaultIPhone14Checklist('iPhone 14 (iOS 18)', 'Safari');
    expect(checklist.length).toBeGreaterThanOrEqual(9);
    expect(checklist.every((item) => item.status === 'PHYSICAL_PENDING')).toBe(true);
    expect(checklist.every((item) => item.measuredLatencyMs === null)).toBe(true);
  });

  it('handles missing measurements honestly and exports JSON + Markdown without raw media', () => {
    const checklist = createDefaultIPhone14Checklist('iPhone 14', 'iOS Safari');
    const updated = checklist.map((item) =>
      item.testId === 'cam-lifecycle-1'
        ? {
            ...item,
            status: 'MEASUREMENT_UNAVAILABLE' as const,
            measuredLatencyMs: null,
            runtimeState: formatRuntimeStateSummary('CAMERA_ACTIVE', 'READY', 'IDLE', null),
            observedIssues: 'Performance memory API not exposed by Safari',
            reviewerNotes: 'Verified camera start/stop manually',
          }
        : item,
    );

    const report = buildPhysicalValidationReport(
      updated,
      'iPhone 14',
      'iOS Safari',
      '2026-12-24T19:20:00.000Z',
    );
    expect(report.containsRawMedia).toBe(false);
    expect(report.summary.MEASUREMENT_UNAVAILABLE).toBe(1);
    expect(report.summary.PHYSICAL_PENDING).toBe(checklist.length - 1);
    expect(report.summary.PHYSICAL_PASSED).toBe(0);

    const jsonText = formatValidationReportJson(report);
    const parsed = JSON.parse(jsonText);
    expect(parsed.containsRawMedia).toBe(false);
    expect(parsed.summary.PHYSICAL_PASSED).toBe(0);

    const mdText = formatValidationReportMarkdown(report);
    expect(mdText).toContain('Measurement unavailable');
    expect(mdText).toContain('Contains Raw Media:** No');
  });
});
