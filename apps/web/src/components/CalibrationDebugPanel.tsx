import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Ruler, Trash2, XCircle } from 'lucide-react';
import type { SpatialResult } from '../services/spatial/spatialTypes';
import {
  DEFAULT_PREPROCESSING_VERSION,
  createCalibrationSample,
} from '../services/calibration/calibrationDataCollector';
import { fitCalibrationModel } from '../services/calibration/calibrationFitter';
import {
  buildCalibrationProfile,
  checkProfileCompatibility,
} from '../services/calibration/calibrationProfile';
import { validateCalibrationModel } from '../services/calibration/calibrationValidator';
import { estimateMetricDistance } from '../services/calibration/metricDistanceEstimator';
import {
  SUGGESTED_CALIBRATION_DISTANCES_M,
  type CalibrationModelKind,
  type CalibrationProfile,
  type CalibrationProfileStatus,
  type CalibrationSample,
  type CalibrationSampleSplit,
  type CameraConfiguration,
} from '../services/calibration/calibrationTypes';

interface CalibrationDebugPanelProps {
  readonly spatialResult: SpatialResult | null;
  readonly cameraConfig: CameraConfiguration;
  readonly profile: CalibrationProfile | null;
  readonly samples: readonly CalibrationSample[];
  readonly highContrast: boolean;
  readonly onAddSample: (sample: CalibrationSample) => void;
  readonly onToggleSampleAccepted: (sampleId: string, accepted: boolean) => void;
  readonly onRemoveSample: (sampleId: string) => void;
  readonly onClearAll: () => void;
  readonly onProfileUpdated: (profile: CalibrationProfile) => void;
}

const PROFILE_BADGE_CLASSES: Record<CalibrationProfileStatus, string> = {
  UNVALIDATED: 'bg-amber-500/20 text-amber-200 ring-amber-400/40',
  PRELIMINARY: 'bg-cyan-500/20 text-cyan-200 ring-cyan-400/40',
  VALIDATED: 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40',
  RECALIBRATION_REQUIRED: 'bg-rose-500/20 text-rose-300 ring-rose-400/40',
  INVALID: 'bg-rose-500/20 text-rose-300 ring-rose-400/40',
};

/**
 * Developer/researcher metric distance calibration dashboard.
 *
 * Displays UNVALIDATED CALIBRATION until backed by real held-out validation
 * data. Never claims physical accuracy from synthetic tests and never feeds
 * unvalidated distances into spoken warnings.
 */
export function CalibrationDebugPanel({
  spatialResult,
  cameraConfig,
  profile,
  samples,
  highContrast,
  onAddSample,
  onToggleSampleAccepted,
  onRemoveSample,
  onClearAll,
  onProfileUpdated,
}: CalibrationDebugPanelProps): React.ReactElement {
  const [selectedDetectionId, setSelectedDetectionId] = useState<string>('');
  const [distanceInput, setDistanceInput] = useState<string>('1.0');
  const [split, setSplit] = useState<CalibrationSampleSplit>('calibration');
  const [modelKind, setModelKind] = useState<CalibrationModelKind>('inverse-linear');
  const [feedback, setFeedback] = useState<string | null>(null);

  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  const estimates = spatialResult?.estimates ?? [];
  const selectedEstimate =
    estimates.find((e) => e.detectionId === selectedDetectionId) ?? estimates[0] ?? null;

  const compat = useMemo(
    () => checkProfileCompatibility(profile, cameraConfig),
    [profile, cameraConfig],
  );

  const calCount = samples.filter((s) => s.split === 'calibration' && s.accepted).length;
  const valCount = samples.filter((s) => s.split === 'validation' && s.accepted).length;
  const rejectedCount = samples.filter((s) => !s.accepted).length;

  const liveMetricEstimate = useMemo(() => {
    if (!selectedEstimate) return null;
    return estimateMetricDistance(selectedEstimate, profile, cameraConfig);
  }, [selectedEstimate, profile, cameraConfig]);

  const statusLabel = compat.status === 'UNVALIDATED' ? 'UNVALIDATED CALIBRATION' : compat.status;

  const handleCapture = () => {
    if (!selectedEstimate) {
      setFeedback('No active object spatial estimate available to capture.');
      return;
    }
    const parsedMeters = Number(distanceInput);
    const sample = createCalibrationSample({
      estimate: selectedEstimate,
      groundTruthDistanceMeters: parsedMeters,
      split,
      cameraConfig: {
        ...cameraConfig,
        preprocessingVersion: cameraConfig.preprocessingVersion || DEFAULT_PREPROCESSING_VERSION,
      },
    });

    if (!sample) {
      setFeedback(
        'Sample rejected: enter a valid distance (0.2–20 m) while the object has a fresh, valid relative depth.',
      );
      return;
    }
    onAddSample(sample);
    setFeedback(
      `Captured ${split} sample (${sample.label}, rel=${sample.relativeDepthMedian.toFixed(2)}, GT=${sample.groundTruthDistanceMeters.toFixed(2)} m). Mark as verified after physical check.`,
    );
  };

  const handleFitAndValidate = () => {
    const fit = fitCalibrationModel(samples, modelKind);
    if (!fit.ok || !fit.parameters || !fit.relativeDepthDomain) {
      const invalidProfile = buildCalibrationProfile(
        `Local ${modelKind}`,
        cameraConfig,
        fit,
        samples,
        null,
      );
      onProfileUpdated(invalidProfile);
      setFeedback(fit.reason ?? 'Calibration fitting failed.');
      return;
    }

    const calSamples = samples.filter((s) => s.split === 'calibration');
    const valSamples = samples.filter((s) => s.split === 'validation');
    const metrics = validateCalibrationModel(
      calSamples,
      valSamples,
      fit.parameters,
      fit.relativeDepthDomain,
      fit.validatedDistanceRange,
    );

    const updated = buildCalibrationProfile(
      `Local ${modelKind}`,
      cameraConfig,
      fit,
      samples,
      metrics,
    );
    onProfileUpdated(updated);
    setFeedback(
      `Fitted ${modelKind} (${fit.sampleCountUsed} cal samples). Status: ${updated.status}.` +
        (metrics.maeMeters !== null
          ? ` Held-out MAE: ${metrics.maeMeters.toFixed(2)} m, RMSE: ${metrics.rmseMeters?.toFixed(2) ?? '—'} m.`
          : ' Collect held-out validation samples for error metrics.'),
    );
  };

  const validationMetrics = profile?.validationMetrics ?? null;

  return (
    <section
      aria-labelledby="calibration-debug-heading"
      className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Ruler className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h3
            id="calibration-debug-heading"
            className="text-sm font-bold uppercase tracking-wide text-cyan-300"
          >
            Calibration Research (Phase 4.4)
          </h3>
        </div>
        <span
          role="status"
          aria-live="polite"
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${PROFILE_BADGE_CLASSES[compat.status]}`}
        >
          {statusLabel}
        </span>
      </div>

      <p
        role="note"
        className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] leading-relaxed text-amber-200"
      >
        Research tool only. Manually entered distances are NOT automatically verified ground truth.
        No iPhone 14 metric calibration accuracy has been validated yet. Never used for spoken
        safety warnings.
      </p>

      {!compat.compatible && compat.details.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{compat.details.join(' ')}</span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-xl bg-slate-950/70 p-2 ring-1 ring-white/5">
          <p className="text-[10px] text-slate-400">Cal / Val</p>
          <p className="font-bold text-white">
            {calCount} / {valCount}
          </p>
        </div>
        <div className="rounded-xl bg-slate-950/70 p-2 ring-1 ring-white/5">
          <p className="text-[10px] text-slate-400">Rejected</p>
          <p className="font-bold text-amber-300">{rejectedCount}</p>
        </div>
        <div className="rounded-xl bg-slate-950/70 p-2 ring-1 ring-white/5">
          <p className="text-[10px] text-slate-400">Range</p>
          <p className="font-bold text-cyan-300">
            {profile?.validatedDistanceRange
              ? `${profile.validatedDistanceRange.minMeters.toFixed(1)}–${profile.validatedDistanceRange.maxMeters.toFixed(1)} m`
              : '—'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-center text-xs">
        <div className="rounded-xl bg-slate-950/70 p-2 ring-1 ring-white/5">
          <p className="text-[10px] text-slate-400">MAE / RMSE (Held-Out)</p>
          <p className="font-bold text-white">
            {validationMetrics?.maeMeters !== null && validationMetrics?.maeMeters !== undefined
              ? `${validationMetrics.maeMeters.toFixed(2)} m / ${validationMetrics.rmseMeters?.toFixed(2) ?? '—'} m`
              : '—'}
          </p>
        </div>
        <div className="rounded-xl bg-slate-950/70 p-2 ring-1 ring-white/5">
          <p className="text-[10px] text-slate-400">Live Est. (If Valid)</p>
          <p className="font-bold text-emerald-300">
            {liveMetricEstimate?.estimatedDistanceMeters !== null &&
            liveMetricEstimate?.estimatedDistanceMeters !== undefined
              ? `~${liveMetricEstimate.estimatedDistanceMeters.toFixed(2)} m`
              : 'Unavailable'}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-slate-950/60 p-3 ring-1 ring-white/10 flex flex-col gap-2.5 text-xs">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase text-slate-400">
              Detected Object
            </span>
            <select
              value={selectedEstimate?.detectionId ?? ''}
              onChange={(e) => setSelectedDetectionId(e.target.value)}
              className="min-h-[40px] rounded-lg bg-slate-900 px-2.5 text-xs text-white ring-1 ring-slate-700"
            >
              {estimates.length === 0 ? (
                <option value="">No object available</option>
              ) : (
                estimates.map((e) => (
                  <option key={e.detectionId} value={e.detectionId}>
                    {e.label} (rel:{' '}
                    {e.relativeDepthMedian !== null ? e.relativeDepthMedian.toFixed(2) : '—'})
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase text-slate-400">
              Measured Distance (m)
            </span>
            <input
              type="number"
              step="0.05"
              min="0.2"
              max="20"
              value={distanceInput}
              onChange={(e) => setDistanceInput(e.target.value)}
              className="min-h-[40px] rounded-lg bg-slate-900 px-2.5 text-xs text-white ring-1 ring-slate-700"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_CALIBRATION_DISTANCES_M.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDistanceInput(String(d))}
              className="rounded-md bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              {d}m
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase text-slate-400">Split</span>
            <select
              value={split}
              onChange={(e) => setSplit(e.target.value as CalibrationSampleSplit)}
              className="min-h-[40px] rounded-lg bg-slate-900 px-2.5 text-xs text-white ring-1 ring-slate-700"
            >
              <option value="calibration">Calibration (Fit)</option>
              <option value="validation">Validation (Held-Out)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase text-slate-400">Model</span>
            <select
              value={modelKind}
              onChange={(e) => setModelKind(e.target.value as CalibrationModelKind)}
              className="min-h-[40px] rounded-lg bg-slate-900 px-2.5 text-xs text-white ring-1 ring-slate-700"
            >
              <option value="inverse-linear">Inverse-Linear (1/d = a·r + b)</option>
              <option value="monotonic-piecewise">Monotonic Piecewise</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={handleCapture}
            disabled={!selectedEstimate}
            className="min-h-[44px] rounded-xl bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            Capture Sample
          </button>

          <button
            type="button"
            onClick={handleFitAndValidate}
            disabled={calCount === 0}
            className="min-h-[44px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            Fit & Validate
          </button>

          <button
            type="button"
            onClick={onClearAll}
            disabled={samples.length === 0 && !profile}
            className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-rose-300 ring-1 ring-slate-600 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        {feedback && <p className="text-[11px] text-cyan-200">{feedback}</p>}
      </div>

      {samples.length > 0 && (
        <ul
          className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1"
          aria-label="Captured calibration samples"
        >
          {samples.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-[11px] ring-1 ring-white/5"
            >
              <div className="min-w-0">
                <span className="font-bold text-white">{s.label}</span>{' '}
                <span className="text-slate-400">
                  [{s.split}] rel={s.relativeDepthMedian.toFixed(2)} | GT=
                  {s.groundTruthDistanceMeters.toFixed(2)}m
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onToggleSampleAccepted(s.id, !s.accepted)}
                  aria-label={s.accepted ? 'Reject sample' : 'Accept sample'}
                  className="rounded p-1 text-slate-300 hover:bg-slate-800"
                >
                  {s.accepted ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 text-amber-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveSample(s.id)}
                  aria-label="Delete sample"
                  className="rounded p-1 text-rose-400 hover:bg-slate-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
