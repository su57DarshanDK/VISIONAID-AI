import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ClipboardCheck, Download } from 'lucide-react';
import type { CameraState } from '../services/camera/cameraTypes';
import type { DepthEngineState } from '../services/depth/depthTypes';
import type { DetectionEngineState } from '../services/detection/detectionTypes';
import type { RuntimePerformanceSnapshot } from '../services/runtime/runtimePerformanceMonitor';
import {
  buildPhysicalValidationReport,
  createDefaultIPhone14Checklist,
  formatRuntimeStateSummary,
  formatValidationReportJson,
  formatValidationReportMarkdown,
  type PhysicalValidationRecord,
  type ValidationTestStatus,
} from '../services/validation/physicalValidationReport';

export interface PhysicalValidationPanelProps {
  readonly cameraState: CameraState;
  readonly detectionState: DetectionEngineState;
  readonly depthState: DepthEngineState;
  readonly runtimePerf: RuntimePerformanceSnapshot | null;
  readonly highContrast: boolean;
}

const VALIDATION_STATUSES: readonly ValidationTestStatus[] = [
  'PHYSICAL_PENDING',
  'PHYSICAL_PASSED',
  'PHYSICAL_FAILED',
  'MEASUREMENT_UNAVAILABLE',
];

function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Developer-only iPhone 14 physical validation checklist and local report
 * exporter. All physical tests default to PHYSICAL_PENDING and are never
 * auto-marked as passed.
 */
export function PhysicalValidationPanel({
  cameraState,
  detectionState,
  depthState,
  runtimePerf,
  highContrast,
}: PhysicalValidationPanelProps): React.ReactElement {
  const [expanded, setExpanded] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState('iPhone 14 (iOS version pending)');
  const [browserInfo, setBrowserInfo] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.userAgent : 'iOS Safari',
  );
  const [records, setRecords] = useState<PhysicalValidationRecord[]>(() =>
    createDefaultIPhone14Checklist('iPhone 14 (iOS version pending)', 'iOS Safari'),
  );

  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  const updateRecord = (testId: string, patch: Partial<PhysicalValidationRecord>): void => {
    const nowIso = new Date().toISOString();
    const stateSummary = formatRuntimeStateSummary(
      cameraState,
      detectionState,
      depthState,
      runtimePerf,
    );
    setRecords((prev) =>
      prev.map((rec) =>
        rec.testId === testId
          ? {
              ...rec,
              ...patch,
              deviceInfo,
              browserInfo,
              startedAtIso: rec.startedAtIso ?? nowIso,
              endedAtIso: nowIso,
              runtimeState: stateSummary,
            }
          : rec,
      ),
    );
  };

  const handleExport = (kind: 'json' | 'md'): void => {
    const report = buildPhysicalValidationReport(records, deviceInfo, browserInfo);
    if (kind === 'json') {
      triggerDownload(
        'visionaid-iphone14-validation.json',
        formatValidationReportJson(report),
        'application/json',
      );
    } else {
      triggerDownload(
        'visionaid-iphone14-validation.md',
        formatValidationReportMarkdown(report),
        'text/markdown',
      );
    }
  };

  return (
    <section
      aria-labelledby="physical-validation-heading"
      className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-3`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h3
            id="physical-validation-heading"
            className="text-sm font-bold uppercase tracking-wide text-cyan-300"
          >
            iPhone 14 Physical Validation (Dev View)
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-bold text-slate-200 ring-1 ring-slate-600">
            {records.filter((r) => r.status === 'PHYSICAL_PASSED').length}/{records.length} passed
          </span>
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="flex flex-col gap-3 text-xs text-slate-200">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase text-slate-400">Device Info</span>
              <input
                type="text"
                value={deviceInfo}
                onChange={(e) => setDeviceInfo(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase text-slate-400">Browser Info</span>
              <input
                type="text"
                value={browserInfo}
                onChange={(e) => setBrowserInfo(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExport('json')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-500"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => handleExport('md')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-600"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Markdown
            </button>
          </div>

          <ul className="flex flex-col gap-2">
            {records.map((rec) => (
              <li
                key={rec.testId}
                className="flex flex-col gap-1.5 rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/10"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-white">{rec.testName}</span>
                  <select
                    aria-label={`Status for ${rec.testName}`}
                    value={rec.status}
                    onChange={(e) =>
                      updateRecord(rec.testId, {
                        status: e.target.value as ValidationTestStatus,
                        measuredLatencyMs: runtimePerf?.objectInferenceMs ?? null,
                      })
                    }
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white"
                  >
                    {VALIDATION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Observed issues"
                    value={rec.observedIssues}
                    onChange={(e) => updateRecord(rec.testId, { observedIssues: e.target.value })}
                    className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                  />
                  <input
                    type="text"
                    placeholder="Reviewer notes"
                    value={rec.reviewerNotes}
                    onChange={(e) => updateRecord(rec.testId, { reviewerNotes: e.target.value })}
                    className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
