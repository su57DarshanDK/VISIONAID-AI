import React from 'react';
import type { CameraSnapshot } from '../services/camera/cameraTypes';
import type { DetectionEngineState } from '../services/detection/detectionTypes';
import type { SpeechStatusSnapshot } from '../services/speech/speechTypes';
import type { MicrophonePermissionState } from '../services/speech/voiceCommandTypes';
import type { TranslationBundle } from '../i18n/translations';

interface SystemStatusScreenProps {
  readonly snapshot: CameraSnapshot;
  readonly detectionState: DetectionEngineState;
  readonly detectionError: string | null;
  readonly speechSnapshot: SpeechStatusSnapshot;
  readonly micPermissionState: MicrophonePermissionState;
  readonly isOnline: boolean;
  readonly hasMediaDevices: boolean;
  readonly isSecureContext: boolean;
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
}

export function SystemStatusScreen({
  snapshot,
  detectionState,
  detectionError,
  speechSnapshot,
  micPermissionState,
  isOnline,
  hasMediaDevices,
  isSecureContext,
  t,
  highContrast,
}: SystemStatusScreenProps): React.ReactElement {
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  const rows = [
    {
      id: 'camera-perm',
      label: t.status.cameraPermission,
      value: `${t.camera.states[snapshot.state]} (${snapshot.state})`,
      tone: snapshot.state === 'CAMERA_ACTIVE' ? 'text-emerald-300' : 'text-cyan-300',
    },
    {
      id: 'mic-perm',
      label: t.status.micPermission,
      value: `${t.assistance.micStates[micPermissionState]} (${micPermissionState})`,
      tone:
        micPermissionState === 'GRANTED'
          ? 'text-emerald-300'
          : micPermissionState === 'DENIED' || micPermissionState === 'ERROR'
            ? 'text-rose-300'
            : 'text-slate-300',
    },
    {
      id: 'browser-compat',
      label: t.status.browserCompat,
      value:
        hasMediaDevices && isSecureContext ? `${t.status.supported} (HTTPS)` : t.status.unsupported,
      tone: hasMediaDevices && isSecureContext ? 'text-emerald-300' : 'text-amber-300',
    },
    {
      id: 'network',
      label: t.status.connectionStatus,
      value: isOnline ? t.status.online : t.status.offline,
      tone: isOnline ? 'text-emerald-300' : 'text-amber-300',
    },
    {
      id: 'detection-state',
      label: t.detection.heading,
      value: detectionError
        ? `${t.detection.states[detectionState]}: ${detectionError}`
        : `${t.detection.states[detectionState]} (${detectionState})`,
      tone:
        detectionState === 'ERROR'
          ? 'text-rose-300'
          : detectionState === 'RUNNING' || detectionState === 'READY'
            ? 'text-emerald-300'
            : 'text-cyan-300',
    },
    {
      id: 'speech-engine',
      label: t.status.speechLabel,
      value: !speechSnapshot.supported
        ? `UNAVAILABLE (${speechSnapshot.activeLocale})`
        : speechSnapshot.voiceAvailable
          ? `${speechSnapshot.state} (${speechSnapshot.activeLocale} — ${speechSnapshot.voiceName})`
          : `${speechSnapshot.state} (${speechSnapshot.activeLocale} — ${t.status.voiceUnavailableNote})`,
      tone:
        !speechSnapshot.supported || speechSnapshot.state === 'ERROR'
          ? 'text-rose-300'
          : speechSnapshot.voiceAvailable
            ? 'text-emerald-300'
            : 'text-amber-300',
    },
    {
      id: 'ai-engine',
      label: t.status.aiEngineLabel,
      value: t.status.aiEngineValue,
      tone: 'text-amber-300',
    },
  ];

  return (
    <section aria-labelledby="status-heading" className="flex flex-col gap-3">
      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <h2 id="status-heading" className="text-lg font-bold text-white">
          {t.status.heading}
        </h2>
      </div>

      {rows.map((row) => (
        <div key={row.id} className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {row.label}
          </p>
          <p className={`mt-1 text-base font-bold ${row.tone}`}>{row.value}</p>
        </div>
      ))}
    </section>
  );
}
