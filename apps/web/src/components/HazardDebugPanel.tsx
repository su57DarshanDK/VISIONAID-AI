import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ShieldAlert } from 'lucide-react';
import type { CameraState } from '../services/camera/cameraTypes';
import type { DepthEngineState } from '../services/depth/depthTypes';
import type { DetectionEngineState } from '../services/detection/detectionTypes';
import type { HazardDetectionResult, HazardEngineStatus } from '../services/hazards/hazardTypes';
import type { RuntimePerformanceSnapshot } from '../services/runtime/runtimePerformanceMonitor';
import type { SpeechStatusSnapshot } from '../services/speech/speechTypes';

export interface HazardDebugPanelProps {
  readonly status: HazardEngineStatus;
  readonly result: HazardDetectionResult | null;
  readonly depthAvailable: boolean;
  readonly metricCalibrated: boolean;
  readonly warningsEnabled: boolean;
  readonly highContrast: boolean;
  readonly cameraState?: CameraState;
  readonly detectionState?: DetectionEngineState;
  readonly depthState?: DepthEngineState;
  readonly speechSnapshot?: SpeechStatusSnapshot | null;
  readonly runtimePerf?: RuntimePerformanceSnapshot | null;
}

/**
 * Expandable developer-only diagnostics panel for the Phase 5.7/5.8 runtime.
 * Collapsed by default so normal pedestrian assistance remains uncluttered.
 * Never displays fabricated detections or invented iPhone metrics.
 */
export function HazardDebugPanel({
  status,
  result,
  depthAvailable,
  metricCalibrated,
  warningsEnabled,
  highContrast,
  cameraState,
  detectionState,
  depthState,
  speechSnapshot,
  runtimePerf,
}: HazardDebugPanelProps): React.ReactElement {
  const [expanded, setExpanded] = useState(false);
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  return (
    <section
      aria-labelledby="hazard-debug-heading"
      className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-3`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h3
            id="hazard-debug-heading"
            className="text-sm font-bold uppercase tracking-wide text-cyan-300"
          >
            Road Hazard & Runtime Diagnostics (Dev View)
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/30">
            {status.availability}
          </span>
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="flex flex-col gap-2 text-xs text-slate-200">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/10">
              <span className="block text-[10px] uppercase text-slate-400">
                Camera / Object / Depth
              </span>
              <span className="font-bold text-white">
                {cameraState ?? 'UNKNOWN'} / {detectionState ?? 'UNKNOWN'} /{' '}
                {depthState ?? 'UNKNOWN'}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/10">
              <span className="block text-[10px] uppercase text-slate-400">Validation Status</span>
              <span className="font-bold text-amber-300">{status.validationStatus}</span>
            </div>
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/10">
              <span className="block text-[10px] uppercase text-slate-400">Inference Latency</span>
              <span className="font-bold text-white">
                Obj {runtimePerf ? `${runtimePerf.objectInferenceMs.toFixed(1)}ms` : 'N/A'} | Depth{' '}
                {runtimePerf ? `${runtimePerf.depthInferenceMs.toFixed(1)}ms` : 'N/A'} | Haz{' '}
                {status.framesProcessed > 0 ? `${status.lastInferenceMs.toFixed(1)}ms` : 'N/A'}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/10">
              <span className="block text-[10px] uppercase text-slate-400">
                Stale / Dropped / Memory
              </span>
              <span className="font-bold text-white">
                {runtimePerf?.staleResults ?? status.staleResultsDropped} stale /{' '}
                {runtimePerf?.droppedFrames ?? status.framesDropped} drop /{' '}
                {runtimePerf?.memoryUsedMb != null ? `${runtimePerf.memoryUsedMb} MB` : 'N/A'}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/10">
              <span className="block text-[10px] uppercase text-slate-400">
                Depth & Calibration
              </span>
              <span className="font-bold text-white">
                {depthAvailable ? 'Relative Depth' : 'Unavailable'} |{' '}
                {metricCalibrated ? 'Calibrated' : 'Not Validated'}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/10">
              <span className="block text-[10px] uppercase text-slate-400">Speech & Warnings</span>
              <span className="font-bold text-white">
                {speechSnapshot?.state ?? 'IDLE'} (q={speechSnapshot?.queueLength ?? 0}) |{' '}
                {warningsEnabled && status.validationStatus === 'VALIDATED' ? 'Armed' : 'Gated'}
              </span>
            </div>
          </div>

          {status.lastError && (
            <p className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-200">
              {status.lastError}
            </p>
          )}

          {status.validationStatus !== 'VALIDATED' ? (
            <p className="text-[11px] text-slate-400">
              No validated 6-class YOLOX-Tiny model is loaded. General YOLOX-Nano object detection
              continues unaffected.
            </p>
          ) : result && result.hazards.length > 0 ? (
            <ul className="flex flex-col gap-1.5" aria-label="Validated hazard detections">
              {result.hazards.map((h) => (
                <li
                  key={h.id}
                  className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2 ring-1 ring-white/10"
                >
                  <span className="font-bold text-white">{h.label}</span>
                  <span className="text-slate-300">{Math.round(h.confidence * 100)}%</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-slate-400">No active hazard detections.</p>
          )}
        </div>
      )}
    </section>
  );
}
