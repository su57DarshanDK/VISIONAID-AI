import React from 'react';
import { AlertTriangle, Crosshair } from 'lucide-react';
import type { DepthQualityStatus, SpatialResult } from '../services/spatial/spatialTypes';

interface SpatialDebugPanelProps {
  readonly spatialResult: SpatialResult | null;
  readonly highContrast: boolean;
}

const STATUS_BADGE_CLASSES: Record<DepthQualityStatus, string> = {
  GOOD: 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40',
  LOW_CONFIDENCE: 'bg-amber-500/20 text-amber-200 ring-amber-400/40',
  INSUFFICIENT_SAMPLES: 'bg-amber-500/20 text-amber-200 ring-amber-400/40',
  STALE: 'bg-rose-500/20 text-rose-300 ring-rose-400/40',
  UNAVAILABLE: 'bg-slate-800 text-slate-300 ring-slate-600',
};

/**
 * Developer-only visualization of object-to-relative-depth association.
 *
 * Strictly displays RELATIVE inverse-depth values only — never meters, never
 * physical distance accuracy claims, and never walking-path safety claims.
 */
export function SpatialDebugPanel({
  spatialResult,
  highContrast,
}: SpatialDebugPanelProps): React.ReactElement {
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';
  const deltaMs = spatialResult
    ? Math.round(Math.abs(spatialResult.detectionTimestampMs - spatialResult.depthTimestampMs))
    : null;

  return (
    <section
      aria-labelledby="spatial-debug-heading"
      className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Crosshair className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h3
            id="spatial-debug-heading"
            className="text-sm font-bold uppercase tracking-wide text-cyan-300"
          >
            Spatial Association (Dev View)
          </h3>
        </div>
        {deltaMs !== null && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
              spatialResult?.isStale
                ? 'bg-rose-500/20 text-rose-300 ring-rose-400/40'
                : 'bg-slate-800 text-slate-200 ring-slate-600'
            }`}
          >
            Δt {deltaMs} ms
          </span>
        )}
      </div>

      <p
        role="note"
        className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] font-bold tracking-wide text-amber-200"
      >
        RELATIVE DEPTH ONLY — NOT METERS. Higher inverse-depth numbers indicate relatively closer
        surfaces within the same frame; depth quality is NOT physical distance accuracy.
      </p>

      {spatialResult?.isStale && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Stale or timestamp-mismatched depth association; depth values suppressed.</span>
        </div>
      )}

      {!spatialResult || spatialResult.estimates.length === 0 ? (
        <p className="text-xs text-slate-400">
          Start both Object Detection and Depth View to inspect object-to-depth associations.
        </p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Object relative depth associations">
          {spatialResult.estimates.map((item) => (
            <li
              key={item.detectionId}
              className="rounded-xl bg-slate-950/70 p-3 text-xs ring-1 ring-white/10"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">
                  {item.label}{' '}
                  <span className="text-xs font-medium text-slate-400">
                    (det {Math.round(item.detectionConfidence * 100)}%)
                  </span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${STATUS_BADGE_CLASSES[item.qualityStatus]}`}
                >
                  {item.qualityStatus}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-900/90 p-1.5">
                  <p className="text-[10px] text-slate-400">Rel. Median</p>
                  <p className="font-bold text-cyan-300">
                    {item.relativeDepthMedian !== null ? item.relativeDepthMedian.toFixed(2) : '—'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 p-1.5">
                  <p className="text-[10px] text-slate-400">IQR Spread</p>
                  <p className="font-bold text-slate-200">
                    {item.relativeDepthIqr !== null ? item.relativeDepthIqr.toFixed(2) : '—'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 p-1.5">
                  <p className="text-[10px] text-slate-400">Valid ROI</p>
                  <p className="font-bold text-emerald-300">
                    {Math.round(item.validPixelRatio * 100)}% ({item.validPixelCount})
                  </p>
                </div>
              </div>

              <p className="mt-1.5 text-[10px] text-slate-400">
                Depth Quality: {Math.round(item.depthConfidence * 100)}% | Freshness:{' '}
                {Math.round(item.freshnessMs)} ms
                {item.reasons.length > 0 ? ` | ${item.reasons.join(' ')}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
