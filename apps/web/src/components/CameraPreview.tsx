import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, Loader2, ShieldAlert } from 'lucide-react';
import type { CameraSnapshot } from '../services/camera/cameraTypes';
import type { Detection } from '../services/detection/detectionTypes';
import { mapBoxToObjectCover } from '../services/detection/overlayMapping';
import type { TranslationBundle } from '../i18n/translations';

interface CameraPreviewProps {
  readonly snapshot: CameraSnapshot;
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
  readonly compact?: boolean;
  readonly immersive?: boolean;
  readonly detections?: readonly Detection[];
  readonly frameWidth?: number;
  readonly frameHeight?: number;
  readonly onVideoElement?: (videoEl: HTMLVideoElement | null) => void;
  readonly topOverlay?: React.ReactNode;
  readonly bottomOverlay?: React.ReactNode;
}

export function CameraPreview({
  snapshot,
  t,
  highContrast,
  compact = false,
  immersive = false,
  detections = [],
  frameWidth = 0,
  frameHeight = 0,
  onVideoElement,
  topOverlay,
  bottomOverlay,
}: CameraPreviewProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    const videoEl = videoRef.current;
    onVideoElement?.(videoEl);
    return () => {
      onVideoElement?.(null);
    };
  }, [onVideoElement]);

  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl) return;

    const updateSize = () => {
      const rect = containerEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(containerEl);
      return () => {
        observer.disconnect();
      };
    }

    window.addEventListener('resize', updateSize);
    return () => {
      window.removeEventListener('resize', updateSize);
    };
  }, []);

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
  const heightClass = immersive
    ? 'h-[58dvh] min-h-[340px] sm:h-[62dvh]'
    : compact
      ? 'h-72 sm:h-80'
      : 'h-96 sm:h-[28rem]';
  const borderClass = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  const effectiveSourceW = frameWidth > 0 ? frameWidth : (videoRef.current?.videoWidth ?? 0);
  const effectiveSourceH = frameHeight > 0 ? frameHeight : (videoRef.current?.videoHeight ?? 0);
  const effectiveContainerW = containerSize.width > 0 ? containerSize.width : effectiveSourceW;
  const effectiveContainerH = containerSize.height > 0 ? containerSize.height : effectiveSourceH;

  return (
    <div
      ref={containerRef}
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

      {isLive && detections.length > 0 && effectiveSourceW > 0 && effectiveSourceH > 0 && (
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          aria-label={`Detected objects overlay: ${detections.length}`}
        >
          {detections.map((detection) => {
            const rect = mapBoxToObjectCover(
              detection.box,
              effectiveSourceW,
              effectiveSourceH,
              effectiveContainerW,
              effectiveContainerH,
            );
            if (!rect) return null;
            const confidencePct = Math.round(detection.confidence * 100);
            return (
              <div
                key={detection.id}
                data-testid="detection-box"
                style={{
                  left: `${rect.left}%`,
                  top: `${rect.top}%`,
                  width: `${rect.width}%`,
                  height: `${rect.height}%`,
                }}
                className={`absolute rounded-lg border-2 ${
                  highContrast
                    ? 'border-yellow-300 bg-yellow-300/10'
                    : 'border-cyan-400 bg-cyan-400/10'
                }`}
              >
                <span
                  className={`absolute left-0 top-0 -translate-y-full rounded-t-md px-2 py-0.5 text-xs font-bold whitespace-nowrap shadow ${
                    highContrast ? 'bg-yellow-300 text-slate-950' : 'bg-cyan-400 text-slate-950'
                  }`}
                >
                  {detection.label} {confidencePct}%
                </span>
              </div>
            );
          })}
        </div>
      )}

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

      {topOverlay ? (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-10">{topOverlay}</div>
      ) : (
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
      )}

      {bottomOverlay && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10">{bottomOverlay}</div>
      )}
    </div>
  );
}
