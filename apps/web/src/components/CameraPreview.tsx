import React, { useEffect, useRef } from 'react';
import { AlertTriangle, Camera, CameraOff, Loader2, ShieldAlert } from 'lucide-react';
import type { CameraSnapshot } from '../services/camera/cameraTypes';
import type { TranslationBundle } from '../i18n/translations';

interface CameraPreviewProps {
  readonly snapshot: CameraSnapshot;
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
  readonly compact?: boolean;
}

export function CameraPreview({
  snapshot,
  t,
  highContrast,
  compact = false,
}: CameraPreviewProps): React.ReactElement {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (snapshot.stream && snapshot.state === 'CAMERA_ACTIVE') {
      videoEl.srcObject = snapshot.stream;
      const playPromise = videoEl.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch(() => {
          // Safari autoplay with muted+playsInline is standard; ignore transient play promise errors.
        });
      }
    } else {
      videoEl.srcObject = null;
    }

    return () => {
      videoEl.srcObject = null;
    };
  }, [snapshot.stream, snapshot.state]);

  const isLive = snapshot.state === 'CAMERA_ACTIVE' && snapshot.stream !== null;
  const heightClass = compact ? 'h-72 sm:h-80' : 'h-96 sm:h-[28rem]';
  const borderClass = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden rounded-2xl bg-slate-950 ${borderClass} shadow-lg`}
      aria-label={t.camera.stateLabel + ': ' + t.camera.states[snapshot.state]}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-label="Live camera preview"
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          isLive ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {!isLive && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
          {snapshot.state === 'REQUESTING_PERMISSION' && (
            <>
              <Loader2 className="h-10 w-10 animate-spin text-cyan-400" aria-hidden="true" />
              <p className="text-base font-semibold text-cyan-200">
                {t.camera.states.REQUESTING_PERMISSION}
              </p>
            </>
          )}

          {snapshot.state === 'PERMISSION_DENIED' && (
            <>
              <ShieldAlert className="h-10 w-10 text-amber-400" aria-hidden="true" />
              <p className="text-base font-semibold text-amber-300">
                {t.camera.states.PERMISSION_DENIED}
              </p>
              {snapshot.errorMessage && (
                <p className="max-w-xs text-sm text-slate-300">{snapshot.errorMessage}</p>
              )}
            </>
          )}

          {(snapshot.state === 'CAMERA_UNAVAILABLE' || snapshot.state === 'CAMERA_ERROR') && (
            <>
              <AlertTriangle className="h-10 w-10 text-rose-400" aria-hidden="true" />
              <p className="text-base font-semibold text-rose-300">
                {t.camera.states[snapshot.state]}
              </p>
              {snapshot.errorMessage && (
                <p className="max-w-xs text-sm text-slate-300">{snapshot.errorMessage}</p>
              )}
            </>
          )}

          {(snapshot.state === 'NOT_STARTED' || snapshot.state === 'STOPPED') && (
            <>
              {snapshot.state === 'STOPPED' ? (
                <CameraOff className="h-10 w-10 text-slate-400" aria-hidden="true" />
              ) : (
                <Camera className="h-10 w-10 text-cyan-400" aria-hidden="true" />
              )}
              <p className="text-base font-semibold text-slate-200">
                {t.camera.states[snapshot.state]}
              </p>
              <p className="max-w-xs text-sm text-slate-400">{t.assistance.previewPlaceholder}</p>
            </>
          )}
        </div>
      )}

      <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-slate-950/85 px-3 py-1.5 text-xs font-semibold text-slate-100 ring-1 ring-white/15">
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            isLive
              ? 'bg-emerald-400'
              : snapshot.state === 'REQUESTING_PERMISSION'
                ? 'bg-cyan-400'
                : snapshot.state === 'PERMISSION_DENIED' ||
                    snapshot.state === 'CAMERA_ERROR' ||
                    snapshot.state === 'CAMERA_UNAVAILABLE'
                  ? 'bg-rose-400'
                  : 'bg-slate-400'
          }`}
          aria-hidden="true"
        />
        <span>{t.camera.states[snapshot.state]}</span>
      </div>
    </div>
  );
}
