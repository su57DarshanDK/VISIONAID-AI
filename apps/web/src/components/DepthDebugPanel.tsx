import React, { useEffect, useRef } from 'react';
import { AlertCircle, Layers, Loader2, Pause, Play, Square } from 'lucide-react';
import { normalizeDepthMapTo01, relativeDepthToRgb } from '../services/depth/depthMapUtils';
import type {
  DepthConfidenceReport,
  DepthEngineState,
  DepthMap,
  DepthMetrics,
} from '../services/depth/depthTypes';

interface DepthDebugPanelProps {
  readonly cameraActive: boolean;
  readonly depthState: DepthEngineState;
  readonly isLoopEnabled: boolean;
  readonly depthMap: DepthMap | null;
  readonly sourceFrameDataUrl: string | null;
  readonly confidenceReport: DepthConfidenceReport | null;
  readonly metrics: DepthMetrics;
  readonly errorMessage: string | null;
  readonly highContrast: boolean;
  readonly onStartDepth: () => void;
  readonly onPauseDepth: () => void;
  readonly onResumeDepth: () => void;
  readonly onStopDepth: () => void;
}

/**
 * Developer-only visualization panel for monocular relative inverse depth.
 * Strictly NEVER displays fabricated or metric distance values in meters.
 */
export function DepthDebugPanel({
  cameraActive,
  depthState,
  isLoopEnabled,
  depthMap,
  sourceFrameDataUrl,
  confidenceReport,
  metrics,
  errorMessage,
  highContrast,
  onStartDepth,
  onPauseDepth,
  onResumeDepth,
  onStopDepth,
}: DepthDebugPanelProps): React.ReactElement {
  const depthCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';
  const isLoading = depthState === 'LOADING_MODEL';
  const isPaused = depthState === 'PAUSED';
  const isError = depthState === 'ERROR';

  useEffect(() => {
    const canvas = depthCanvasRef.current;
    if (!canvas || !depthMap) return;

    canvas.width = depthMap.width;
    canvas.height = depthMap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const normalized = normalizeDepthMapTo01(depthMap);
    const imgData = ctx.createImageData(depthMap.width, depthMap.height);
    const pixels = imgData.data;
    const total = depthMap.width * depthMap.height;

    for (let i = 0; i < total; i++) {
      const valid = depthMap.validMask[i] === 1;
      const [r, g, b] = relativeDepthToRgb(normalized[i] ?? 0, valid);
      const offset = i * 4;
      pixels[offset] = r;
      pixels[offset + 1] = g;
      pixels[offset + 2] = b;
      pixels[offset + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);
  }, [depthMap]);

  const statusTone = isError
    ? 'bg-rose-500/20 text-rose-300 ring-rose-400/40'
    : isLoading
      ? 'bg-cyan-500/20 text-cyan-200 ring-cyan-400/40'
      : isLoopEnabled && (depthState === 'RUNNING' || depthState === 'READY')
        ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40'
        : isPaused
          ? 'bg-amber-500/20 text-amber-200 ring-amber-400/40'
          : 'bg-slate-800 text-slate-300 ring-slate-600';

  return (
    <section
      aria-labelledby="depth-debug-heading"
      className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h3
            id="depth-debug-heading"
            className="text-sm font-bold uppercase tracking-wide text-cyan-300"
          >
            Developer Depth View (Relative Only)
          </h3>
        </div>
        <span
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${statusTone}`}
        >
          {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          {isError && <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{depthState}</span>
        </span>
      </div>

      <p
        role="note"
        className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] leading-relaxed text-amber-200"
      >
        Relative inverse depth only (amber = relatively closer, navy = relatively farther within
        this frame). NOT physical meters or safety guidance.
      </p>

      {isError && errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
        >
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {isPaused && cameraActive ? (
          <button
            type="button"
            onClick={onResumeDepth}
            aria-label="Resume Depth"
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-300"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Resume Depth</span>
          </button>
        ) : !isLoopEnabled || isError || depthState === 'IDLE' || isLoading ? (
          <button
            type="button"
            onClick={onStartDepth}
            disabled={!cameraActive || isLoading}
            aria-label={isError ? 'Retry Depth Model' : 'Start Depth'}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>{isError ? 'Retry Depth Model' : 'Start Depth'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onPauseDepth}
            aria-label="Pause Depth"
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            <span>Pause Depth</span>
          </button>
        )}

        <button
          type="button"
          onClick={onStopDepth}
          disabled={!isLoopEnabled && !isPaused && !depthMap}
          aria-label="Stop Depth"
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 sm:col-span-2"
        >
          <Square className="h-4 w-4" aria-hidden="true" />
          <span>Stop Depth</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="overflow-hidden rounded-xl bg-slate-950 ring-1 ring-white/10">
          <p className="border-b border-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
            Source Frame
          </p>
          {sourceFrameDataUrl ? (
            <img
              src={sourceFrameDataUrl}
              alt="Captured source camera frame for depth view"
              className="h-36 w-full object-contain"
            />
          ) : (
            <div className="flex h-36 items-center justify-center px-2 text-center text-xs text-slate-500">
              No frame captured
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl bg-slate-950 ring-1 ring-white/10">
          <p className="border-b border-white/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300">
            Relative Depth Map
          </p>
          <canvas
            ref={depthCanvasRef}
            aria-label="Relative inverse depth heatmap"
            className="h-36 w-full object-contain"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-slate-950/70 p-2 text-center ring-1 ring-white/5">
          <p className="text-[10px] font-semibold uppercase text-slate-400">Latency</p>
          <p className="mt-0.5 text-sm font-extrabold text-cyan-300">
            {metrics.framesProcessed > 0 ? `${Math.round(metrics.lastInferenceMs)} ms` : '—'}
          </p>
        </div>
        <div className="rounded-xl bg-slate-950/70 p-2 text-center ring-1 ring-white/5">
          <p className="text-[10px] font-semibold uppercase text-slate-400">FPS</p>
          <p className="mt-0.5 text-sm font-extrabold text-emerald-300">
            {metrics.framesProcessed > 0 ? metrics.fps.toFixed(2) : '—'}
          </p>
        </div>
        <div className="rounded-xl bg-slate-950/70 p-2 text-center ring-1 ring-white/5">
          <p className="text-[10px] font-semibold uppercase text-slate-400">Validity</p>
          <p className="mt-0.5 text-sm font-extrabold text-white">
            {confidenceReport ? `${Math.round(confidenceReport.validPixelRatio * 100)}%` : '—'}
          </p>
        </div>
      </div>

      {confidenceReport && (
        <p className="text-[11px] text-slate-400">
          Confidence: {(confidenceReport.score * 100).toFixed(0)}% |{' '}
          {confidenceReport.isLowConfidence
            ? `Low (${confidenceReport.reasons.join(' ')})`
            : 'Nominal relative distribution'}
        </p>
      )}
    </section>
  );
}
