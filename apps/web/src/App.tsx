import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Camera, Navigation, Settings, ShieldCheck } from 'lucide-react';
import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import { cameraService } from './services/camera/cameraService';
import type { CameraSnapshot } from './services/camera/cameraTypes';
import { objectDetectionService } from './services/detection/objectDetectionService';
import type {
  Detection,
  DetectionEngineState,
  DetectionMetrics,
  DetectionResult,
} from './services/detection/detectionTypes';
import { speechService } from './services/speech/speechService';
import type { SpeechStatusSnapshot } from './services/speech/speechTypes';
import { parseVoiceCommand } from './services/speech/commandParser';
import { VoiceCommandExecutor } from './services/speech/commandExecutor';
import { voiceInputService } from './services/speech/voiceInputService';
import { requestMicrophonePermission } from './services/speech/microphoneService';
import type {
  MicrophonePermissionState,
  SearchTarget,
  VoiceInputSnapshot,
} from './services/speech/voiceCommandTypes';
import { depthModelService } from './services/depth/depthModelService';
import { estimateDepthConfidence } from './services/depth/depthConfidenceEstimator';
import type {
  DepthConfidenceReport,
  DepthEngineState,
  DepthMap,
  DepthMetrics,
} from './services/depth/depthTypes';
import { SpatialResultProcessor } from './services/spatial/spatialResultProcessor';
import type { SpatialResult } from './services/spatial/spatialTypes';
import {
  CalibrationDataCollector,
  DEFAULT_PREPROCESSING_VERSION,
} from './services/calibration/calibrationDataCollector';
import {
  clearCalibrationBundle,
  loadCalibrationBundle,
  saveCalibrationBundle,
} from './services/calibration/calibrationStorage';
import type {
  CalibrationProfile,
  CalibrationSample,
  CameraConfiguration,
} from './services/calibration/calibrationTypes';
import { TRANSLATIONS, type NavTab } from './i18n/translations';
import { AssistanceScreen } from './components/AssistanceScreen';
import { NavigationScreen } from './components/NavigationScreen';
import { CameraScreen } from './components/CameraScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { SystemStatusScreen } from './components/SystemStatusScreen';

const INFERENCE_INTERVAL_MS = 120;
const DEPTH_INTERVAL_MS = 1000;

export function App(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<NavTab>('assistance');
  const [language, setLanguage] = useState<SupportedLanguageCode>('en');
  const [voiceWarningEnabled, setVoiceWarningEnabled] = useState<boolean>(true);
  const [speechVolume, setSpeechVolume] = useState<number>(80);
  const [highContrast, setHighContrast] = useState<boolean>(false);
  const [largeText, setLargeText] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<CameraSnapshot>(() => cameraService.getSnapshot());
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const [detectionState, setDetectionState] = useState<DetectionEngineState>(() =>
    objectDetectionService.getState(),
  );
  const [detectionError, setDetectionError] = useState<string | null>(() =>
    objectDetectionService.getLastError(),
  );
  const [detectionMetrics, setDetectionMetrics] = useState<DetectionMetrics>(() =>
    objectDetectionService.getMetrics(),
  );
  const [speechSnapshot, setSpeechSnapshot] = useState<SpeechStatusSnapshot>(() =>
    speechService.getSnapshot(),
  );
  const [voiceSnapshot, setVoiceSnapshot] = useState<VoiceInputSnapshot>(() =>
    voiceInputService.getSnapshot(),
  );
  const [micPermissionState, setMicPermissionState] =
    useState<MicrophonePermissionState>('NOT_REQUESTED');
  const [micPermissionError, setMicPermissionError] = useState<string | null>(null);
  const [activeSearchTarget, setActiveSearchTarget] = useState<SearchTarget | null>(null);
  const [lastCommandFeedback, setLastCommandFeedback] = useState<string | null>(null);
  const [awaitingStopConfirmation, setAwaitingStopConfirmation] = useState<boolean>(false);
  const [isLoopEnabled, setIsLoopEnabled] = useState<boolean>(false);
  const [depthState, setDepthState] = useState<DepthEngineState>(() =>
    depthModelService.getState(),
  );
  const [depthError, setDepthError] = useState<string | null>(() =>
    depthModelService.getLastError(),
  );
  const [depthMetrics, setDepthMetrics] = useState<DepthMetrics>(() =>
    depthModelService.getMetrics(),
  );
  const [isDepthLoopEnabled, setIsDepthLoopEnabled] = useState<boolean>(false);
  const [depthMap, setDepthMap] = useState<DepthMap | null>(null);
  const [depthSourceDataUrl, setDepthSourceDataUrl] = useState<string | null>(null);
  const [depthConfidence, setDepthConfidence] = useState<DepthConfidenceReport | null>(null);
  const [spatialResult, setSpatialResult] = useState<SpatialResult | null>(null);
  const [detections, setDetections] = useState<readonly Detection[]>([]);
  const [calibrationProfile, setCalibrationProfile] = useState<CalibrationProfile | null>(() => {
    const loaded = loadCalibrationBundle();
    return loaded?.profile ?? null;
  });
  const [calibrationSamples, setCalibrationSamples] = useState<readonly CalibrationSample[]>(() => {
    const loaded = loadCalibrationBundle();
    return loaded?.samples ?? [];
  });
  const calibrationCollectorRef = useRef<CalibrationDataCollector | null>(null);
  if (!calibrationCollectorRef.current) {
    const collector = new CalibrationDataCollector();
    collector.loadSamples(calibrationSamples);
    calibrationCollectorRef.current = collector;
  }
  const [frameSize, setFrameSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const depthCaptureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const depthTimerRef = useRef<number | null>(null);
  const commandExecutorRef = useRef<VoiceCommandExecutor | null>(null);
  if (!commandExecutorRef.current) {
    commandExecutorRef.current = new VoiceCommandExecutor(speechService);
  }
  const latestDetectionsRef = useRef<readonly Detection[]>([]);
  latestDetectionsRef.current = detections;
  const latestDetectionResultRef = useRef<DetectionResult | null>(null);
  const latestDepthMapRef = useRef<DepthMap | null>(null);
  const spatialProcessorRef = useRef<SpatialResultProcessor | null>(null);
  if (!spatialProcessorRef.current) {
    spatialProcessorRef.current = new SpatialResultProcessor();
  }
  const languageRef = useRef<SupportedLanguageCode>(language);
  languageRef.current = language;

  const t = TRANSLATIONS[language];

  const handleVideoElement = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
  }, []);

  const clearScheduledFrame = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearScheduledDepthFrame = useCallback(() => {
    if (depthTimerRef.current !== null) {
      window.clearTimeout(depthTimerRef.current);
      depthTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const unsubscribeCamera = cameraService.subscribe(setSnapshot);
    const unsubscribeDetection = objectDetectionService.subscribe((nextState, err) => {
      setDetectionState(nextState);
      setDetectionError(err);
      setDetectionMetrics(objectDetectionService.getMetrics());
    });
    const unsubscribeSpeech = speechService.subscribe(setSpeechSnapshot);
    const unsubscribeVoice = voiceInputService.subscribe((nextVoice) => {
      setVoiceSnapshot(nextVoice);
      if (nextVoice.state === 'PERMISSION_DENIED') {
        setMicPermissionState('DENIED');
        setMicPermissionError(nextVoice.lastError);
      }
    });
    const unsubscribeDepth = depthModelService.subscribe((nextState, err) => {
      setDepthState(nextState);
      setDepthError(err);
      setDepthMetrics(depthModelService.getMetrics());
    });

    return () => {
      unsubscribeCamera();
      unsubscribeDetection();
      unsubscribeSpeech();
      unsubscribeVoice();
      unsubscribeDepth();
      clearScheduledFrame();
      clearScheduledDepthFrame();
      captureCanvasRef.current = null;
      depthCaptureCanvasRef.current = null;
      latestDetectionResultRef.current = null;
      latestDepthMapRef.current = null;
      spatialProcessorRef.current?.reset();
      commandExecutorRef.current?.reset();
      cameraService.stopCamera();
      voiceInputService.dispose();
      speechService.dispose();
      void depthModelService.dispose();
      void objectDetectionService.dispose();
    };
  }, [clearScheduledFrame, clearScheduledDepthFrame]);

  useEffect(() => {
    speechService.setLanguage(language);
    voiceInputService.setLanguage(language);
  }, [language]);

  useEffect(() => {
    speechService.setEnabled(voiceWarningEnabled);
  }, [voiceWarningEnabled]);

  useEffect(() => {
    speechService.setVolume(speechVolume / 100);
  }, [speechVolume]);

  useEffect(() => {
    if (snapshot.state !== 'CAMERA_ACTIVE') {
      clearScheduledFrame();
      clearScheduledDepthFrame();
      objectDetectionService.pause();
      depthModelService.pause();
      speechService.cancelAll(true);
      setIsLoopEnabled(false);
      setIsDepthLoopEnabled(false);
      setDetections([]);
      setDepthMap(null);
      setDepthSourceDataUrl(null);
      setDepthConfidence(null);
      setSpatialResult(null);
      latestDetectionResultRef.current = null;
      latestDepthMapRef.current = null;
      spatialProcessorRef.current?.reset();
      setFrameSize({ width: 0, height: 0 });
    }
  }, [snapshot.state, clearScheduledFrame, clearScheduledDepthFrame]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearScheduledFrame();
        clearScheduledDepthFrame();
        objectDetectionService.pause();
        depthModelService.pause();
        voiceInputService.abort();
        speechService.cancelAll(true);
        setIsLoopEnabled(false);
        setIsDepthLoopEnabled(false);
        if (cameraService.getSnapshot().state === 'CAMERA_ACTIVE') {
          cameraService.stopCamera();
        }
      }
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [clearScheduledFrame, clearScheduledDepthFrame]);

  useEffect(() => {
    const shouldRun =
      snapshot.state === 'CAMERA_ACTIVE' &&
      isLoopEnabled &&
      (detectionState === 'READY' || detectionState === 'RUNNING');

    if (!shouldRun) {
      clearScheduledFrame();
      return;
    }

    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      timerRef.current = window.setTimeout(() => {
        void runSingleFrame();
      }, INFERENCE_INTERVAL_MS);
    };

    const runSingleFrame = async () => {
      if (cancelled || cameraService.getSnapshot().state !== 'CAMERA_ACTIVE') {
        return;
      }

      const videoEl = videoElRef.current;
      if (
        !videoEl ||
        videoEl.readyState < 2 ||
        videoEl.videoWidth <= 0 ||
        videoEl.videoHeight <= 0
      ) {
        scheduleNext();
        return;
      }

      let captureCanvas = captureCanvasRef.current;
      if (!captureCanvas) {
        captureCanvas = document.createElement('canvas');
        captureCanvasRef.current = captureCanvas;
      }
      if (captureCanvas.width !== videoEl.videoWidth) {
        captureCanvas.width = videoEl.videoWidth;
      }
      if (captureCanvas.height !== videoEl.videoHeight) {
        captureCanvas.height = videoEl.videoHeight;
      }

      const ctx = captureCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        scheduleNext();
        return;
      }

      ctx.drawImage(videoEl, 0, 0, captureCanvas.width, captureCanvas.height);

      try {
        const result = await objectDetectionService.detectFrame(captureCanvas);
        if (!cancelled && result) {
          latestDetectionResultRef.current = result;
          setDetections(result.detections);
          setFrameSize({ width: result.frameWidth, height: result.frameHeight });
          setDetectionMetrics(objectDetectionService.getMetrics());
          if (latestDepthMapRef.current && spatialProcessorRef.current) {
            const spatial = spatialProcessorRef.current.process(result, latestDepthMapRef.current);
            if (spatial) {
              setSpatialResult(spatial);
            }
          }
          if (cameraService.getSnapshot().state === 'CAMERA_ACTIVE') {
            try {
              const foundTarget = commandExecutorRef.current?.notifyDetectionFrame(
                result.detections,
                language,
              );
              if (!foundTarget) {
                speechService.processDetectionResult(result, language);
              }
            } catch {
              // Speech errors must never block or stop the live detection loop.
            }
          }
        }
      } catch {
        // Error state and message are already emitted through subscription.
        setIsLoopEnabled(false);
        return;
      }

      scheduleNext();
    };

    scheduleNext();

    return () => {
      cancelled = true;
      clearScheduledFrame();
    };
  }, [snapshot.state, isLoopEnabled, detectionState, language, clearScheduledFrame]);

  useEffect(() => {
    const shouldRunDepth =
      snapshot.state === 'CAMERA_ACTIVE' &&
      isDepthLoopEnabled &&
      (depthState === 'READY' || depthState === 'RUNNING');

    if (!shouldRunDepth) {
      clearScheduledDepthFrame();
      return;
    }

    let cancelled = false;

    const scheduleNextDepth = () => {
      if (cancelled) return;
      depthTimerRef.current = window.setTimeout(() => {
        void runSingleDepthFrame();
      }, DEPTH_INTERVAL_MS);
    };

    const runSingleDepthFrame = async () => {
      if (cancelled || cameraService.getSnapshot().state !== 'CAMERA_ACTIVE') {
        return;
      }
      const videoEl = videoElRef.current;
      if (
        !videoEl ||
        videoEl.readyState < 2 ||
        videoEl.videoWidth <= 0 ||
        videoEl.videoHeight <= 0
      ) {
        scheduleNextDepth();
        return;
      }

      let captureCanvas = depthCaptureCanvasRef.current;
      if (!captureCanvas) {
        captureCanvas = document.createElement('canvas');
        depthCaptureCanvasRef.current = captureCanvas;
      }
      if (captureCanvas.width !== videoEl.videoWidth) captureCanvas.width = videoEl.videoWidth;
      if (captureCanvas.height !== videoEl.videoHeight) captureCanvas.height = videoEl.videoHeight;

      const ctx = captureCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        scheduleNextDepth();
        return;
      }

      ctx.drawImage(videoEl, 0, 0, captureCanvas.width, captureCanvas.height);

      try {
        const result = await depthModelService.inferFrame(captureCanvas);
        if (!cancelled && result) {
          latestDepthMapRef.current = result;
          setDepthMap(result);
          setDepthSourceDataUrl(captureCanvas.toDataURL('image/jpeg', 0.6));
          setDepthConfidence(estimateDepthConfidence(result, { nowMs: result.timestampMs }));
          setDepthMetrics(depthModelService.getMetrics());
          if (latestDetectionResultRef.current && spatialProcessorRef.current) {
            const spatial = spatialProcessorRef.current.process(
              latestDetectionResultRef.current,
              result,
            );
            if (spatial) {
              setSpatialResult(spatial);
            }
          }
        }
      } catch {
        setIsDepthLoopEnabled(false);
        return;
      }

      scheduleNextDepth();
    };

    scheduleNextDepth();

    return () => {
      cancelled = true;
      clearScheduledDepthFrame();
    };
  }, [snapshot.state, isDepthLoopEnabled, depthState, clearScheduledDepthFrame]);

  const handleStartAssistance = useCallback(() => {
    setMicPermissionError(null);
    setMicPermissionState('REQUESTING');
    setDetectionError(null);

    void (async () => {
      const [cameraResult, micResult] = await Promise.all([
        cameraService.startCamera('environment'),
        requestMicrophonePermission(),
      ]);

      setMicPermissionState(micResult.state);
      setMicPermissionError(micResult.errorMessage);

      if (cameraResult.state === 'CAMERA_ACTIVE') {
        try {
          if (objectDetectionService.getState() === 'PAUSED') {
            objectDetectionService.resume();
          } else if (
            objectDetectionService.getState() !== 'READY' &&
            objectDetectionService.getState() !== 'RUNNING'
          ) {
            await objectDetectionService.initialize();
          }
          if (cameraService.getSnapshot().state === 'CAMERA_ACTIVE') {
            setIsLoopEnabled(true);
          }
        } catch {
          setIsLoopEnabled(false);
        }
      }
    })();
  }, []);

  const handleStopAssistance = useCallback(() => {
    clearScheduledFrame();
    objectDetectionService.pause();
    voiceInputService.abort();
    commandExecutorRef.current?.reset();
    setActiveSearchTarget(null);
    setAwaitingStopConfirmation(false);
    setMicPermissionError(null);
    setMicPermissionState((prev) =>
      prev === 'GRANTED' || prev === 'REQUESTING' ? 'NOT_REQUESTED' : prev,
    );
    speechService.cancelAll(true);
    setIsLoopEnabled(false);
    setDetections([]);
    setFrameSize({ width: 0, height: 0 });
    cameraService.stopCamera();
  }, [clearScheduledFrame]);

  useEffect(() => {
    return voiceInputService.onTranscript((transcript) => {
      const executor = commandExecutorRef.current;
      if (!executor) return;
      const parsed = parseVoiceCommand(transcript, languageRef.current);
      const camActive = cameraService.getSnapshot().state === 'CAMERA_ACTIVE';
      const detState = objectDetectionService.getState();
      const detHealthy = detState === 'READY' || detState === 'RUNNING';
      const outcome = executor.execute(parsed, {
        language: languageRef.current,
        latestDetections: latestDetectionsRef.current,
        spatialResult,
        cameraActive: camActive,
        detectionHealthy: detHealthy,
        onStartAssistance: handleStartAssistance,
        onStopAssistance: handleStopAssistance,
      });
      setLastCommandFeedback(outcome.feedbackText);
      setActiveSearchTarget(outcome.activeSearchTarget);
      setAwaitingStopConfirmation(outcome.awaitingStopConfirmation);
    });
  }, [handleStartAssistance, handleStopAssistance, spatialResult]);

  const handleStartListening = useCallback(() => {
    // Allow user speech to interrupt ongoing assistant TTS cleanly.
    speechService.cancelAll(false);
    voiceInputService.startListening();
  }, []);

  const handleStopListening = useCallback(() => {
    voiceInputService.stopListening();
  }, []);

  const handleCancelSearch = useCallback(() => {
    commandExecutorRef.current?.cancelSearch();
    setActiveSearchTarget(null);
  }, []);

  const handleSwitchCamera = useCallback(() => {
    speechService.cancelAll(true);
    setDetections([]);
    void cameraService.switchCamera();
  }, []);

  const handleStartDetection = useCallback(() => {
    if (cameraService.getSnapshot().state !== 'CAMERA_ACTIVE') {
      return;
    }

    setDetectionError(null);
    void (async () => {
      try {
        if (objectDetectionService.getState() === 'PAUSED') {
          objectDetectionService.resume();
        } else {
          await objectDetectionService.initialize();
        }
        if (cameraService.getSnapshot().state === 'CAMERA_ACTIVE') {
          setIsLoopEnabled(true);
        }
      } catch {
        // State and error message are emitted by objectDetectionService.
        setIsLoopEnabled(false);
      }
    })();
  }, []);

  const handlePauseDetection = useCallback(() => {
    clearScheduledFrame();
    setIsLoopEnabled(false);
    objectDetectionService.pause();
    speechService.cancelAll(false);
  }, [clearScheduledFrame]);

  const handleResumeDetection = useCallback(() => {
    if (cameraService.getSnapshot().state !== 'CAMERA_ACTIVE') {
      return;
    }
    objectDetectionService.resume();
    setIsLoopEnabled(true);
  }, []);

  const handleClearDetections = useCallback(() => {
    setDetections([]);
  }, []);

  const handleStartDepth = useCallback(() => {
    if (cameraService.getSnapshot().state !== 'CAMERA_ACTIVE') {
      return;
    }
    setDepthError(null);
    void (async () => {
      try {
        if (depthModelService.getState() === 'PAUSED') {
          depthModelService.resume();
        } else {
          await depthModelService.initialize();
        }
        if (cameraService.getSnapshot().state === 'CAMERA_ACTIVE') {
          setIsDepthLoopEnabled(true);
        }
      } catch {
        setIsDepthLoopEnabled(false);
      }
    })();
  }, []);

  const handlePauseDepth = useCallback(() => {
    clearScheduledDepthFrame();
    setIsDepthLoopEnabled(false);
    depthModelService.pause();
  }, [clearScheduledDepthFrame]);

  const handleResumeDepth = useCallback(() => {
    if (cameraService.getSnapshot().state !== 'CAMERA_ACTIVE') {
      return;
    }
    depthModelService.resume();
    setIsDepthLoopEnabled(true);
  }, []);

  const handleStopDepth = useCallback(() => {
    clearScheduledDepthFrame();
    setIsDepthLoopEnabled(false);
    depthModelService.pause();
    latestDepthMapRef.current = null;
    spatialProcessorRef.current?.reset();
    setDepthMap(null);
    setDepthSourceDataUrl(null);
    setDepthConfidence(null);
    setSpatialResult(null);
  }, [clearScheduledDepthFrame]);

  const activeCameraConfig = useMemo<CameraConfiguration>(
    () => ({
      deviceLabel: snapshot.activeTrackLabel,
      facingMode: snapshot.facingMode,
      videoWidth: frameSize.width > 0 ? frameSize.width : (depthMap?.transform.sourceWidth ?? 0),
      videoHeight:
        frameSize.height > 0 ? frameSize.height : (depthMap?.transform.sourceHeight ?? 0),
      zoomLevel: null,
      depthModelId: depthModelService.getConfig().modelId,
      preprocessingVersion: DEFAULT_PREPROCESSING_VERSION,
    }),
    [snapshot.activeTrackLabel, snapshot.facingMode, frameSize.width, frameSize.height, depthMap],
  );

  const handleAddCalibrationSample = useCallback(
    (sample: CalibrationSample) => {
      const collector = calibrationCollectorRef.current;
      if (!collector || !collector.addSample(sample)) {
        return;
      }
      const nextSamples = collector.getAllSamples();
      setCalibrationSamples(nextSamples);
      saveCalibrationBundle(calibrationProfile, nextSamples);
    },
    [calibrationProfile],
  );

  const handleToggleCalibrationSample = useCallback(
    (sampleId: string, accepted: boolean) => {
      const collector = calibrationCollectorRef.current;
      if (!collector || !collector.setSampleAccepted(sampleId, accepted)) {
        return;
      }
      const nextSamples = collector.getAllSamples();
      setCalibrationSamples(nextSamples);
      saveCalibrationBundle(calibrationProfile, nextSamples);
    },
    [calibrationProfile],
  );

  const handleRemoveCalibrationSample = useCallback(
    (sampleId: string) => {
      const collector = calibrationCollectorRef.current;
      if (!collector || !collector.removeSample(sampleId)) {
        return;
      }
      const nextSamples = collector.getAllSamples();
      setCalibrationSamples(nextSamples);
      saveCalibrationBundle(calibrationProfile, nextSamples);
    },
    [calibrationProfile],
  );

  const handleClearCalibration = useCallback(() => {
    calibrationCollectorRef.current?.clear();
    setCalibrationSamples([]);
    setCalibrationProfile(null);
    clearCalibrationBundle();
  }, []);

  const handleCalibrationProfileUpdated = useCallback(
    (profile: CalibrationProfile) => {
      setCalibrationProfile(profile);
      saveCalibrationBundle(profile, calibrationSamples);
    },
    [calibrationSamples],
  );

  const hasMediaDevices =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
  const isSecureContext = typeof window !== 'undefined' ? window.isSecureContext !== false : true;

  const navItems: ReadonlyArray<{
    readonly id: NavTab;
    readonly label: string;
    readonly icon: React.ReactElement;
  }> = [
    {
      id: 'assistance',
      label: t.nav.assistance,
      icon: <ShieldCheck className="h-5 w-5" aria-hidden="true" />,
    },
    {
      id: 'navigation',
      label: t.nav.navigation,
      icon: <Navigation className="h-5 w-5" aria-hidden="true" />,
    },
    { id: 'camera', label: t.nav.camera, icon: <Camera className="h-5 w-5" aria-hidden="true" /> },
    {
      id: 'settings',
      label: t.nav.settings,
      icon: <Settings className="h-5 w-5" aria-hidden="true" />,
    },
    {
      id: 'status',
      label: t.nav.status,
      icon: <Activity className="h-5 w-5" aria-hidden="true" />,
    },
  ];

  return (
    <div
      className={`min-h-screen bg-obsidian text-slate-100 pb-24 ${largeText ? 'text-lg' : 'text-base'}`}
    >
      <header className="sticky top-0 z-20 border-b border-navyBorder bg-obsidian/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold tracking-wide text-white">{t.appTitle}</h1>
            <p className="text-xs font-medium text-cyan-300">{t.phaseBadge}</p>
          </div>
          <span className="rounded-lg bg-navyCard px-2.5 py-1 text-xs font-bold uppercase text-cyan-300 ring-1 ring-cyan-500/30">
            {language.toUpperCase()}
          </span>
        </div>
      </header>

      <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 pt-4">
        <div
          role="note"
          aria-label="Prototype safety notice"
          className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200"
        >
          {t.prototypeNotice}
        </div>

        <div className="sr-only" aria-live="polite" role="status">
          {t.camera.stateLabel}: {t.camera.states[snapshot.state]}. {t.detection.heading}:{' '}
          {t.detection.states[detectionState]}.
        </div>

        {activeTab === 'assistance' && (
          <AssistanceScreen
            snapshot={snapshot}
            t={t}
            highContrast={highContrast}
            detections={detections}
            frameWidth={frameSize.width}
            frameHeight={frameSize.height}
            detectionState={detectionState}
            isLoopEnabled={isLoopEnabled}
            detectionError={detectionError}
            micPermissionState={micPermissionState}
            micPermissionError={micPermissionError}
            voiceSnapshot={voiceSnapshot}
            speechSnapshot={speechSnapshot}
            activeSearchTarget={activeSearchTarget}
            lastCommandFeedback={lastCommandFeedback}
            awaitingStopConfirmation={awaitingStopConfirmation}
            onVideoElement={handleVideoElement}
            onStartAssistance={handleStartAssistance}
            onStopAssistance={handleStopAssistance}
            onStartDetection={handleStartDetection}
            onPauseDetection={handlePauseDetection}
            onResumeDetection={handleResumeDetection}
            onStartListening={handleStartListening}
            onStopListening={handleStopListening}
            onCancelSearch={handleCancelSearch}
          />
        )}

        {activeTab === 'navigation' && <NavigationScreen t={t} highContrast={highContrast} />}

        {activeTab === 'camera' && (
          <CameraScreen
            snapshot={snapshot}
            t={t}
            highContrast={highContrast}
            detections={detections}
            frameWidth={frameSize.width}
            frameHeight={frameSize.height}
            detectionState={detectionState}
            isLoopEnabled={isLoopEnabled}
            detectionMetrics={detectionMetrics}
            detectionError={detectionError}
            depthState={depthState}
            isDepthLoopEnabled={isDepthLoopEnabled}
            depthMap={depthMap}
            depthSourceDataUrl={depthSourceDataUrl}
            depthConfidence={depthConfidence}
            depthMetrics={depthMetrics}
            depthError={depthError}
            spatialResult={spatialResult}
            cameraConfig={activeCameraConfig}
            calibrationProfile={calibrationProfile}
            calibrationSamples={calibrationSamples}
            onVideoElement={handleVideoElement}
            onStartCamera={handleStartAssistance}
            onStopCamera={handleStopAssistance}
            onSwitchCamera={handleSwitchCamera}
            onStartDetection={handleStartDetection}
            onPauseDetection={handlePauseDetection}
            onResumeDetection={handleResumeDetection}
            onClearDetections={handleClearDetections}
            onStartDepth={handleStartDepth}
            onPauseDepth={handlePauseDepth}
            onResumeDepth={handleResumeDepth}
            onStopDepth={handleStopDepth}
            onAddCalibrationSample={handleAddCalibrationSample}
            onToggleCalibrationSample={handleToggleCalibrationSample}
            onRemoveCalibrationSample={handleRemoveCalibrationSample}
            onClearCalibration={handleClearCalibration}
            onCalibrationProfileUpdated={handleCalibrationProfileUpdated}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsScreen
            language={language}
            voiceWarningEnabled={voiceWarningEnabled}
            speechVolume={speechVolume}
            highContrast={highContrast}
            largeText={largeText}
            t={t}
            onChangeLanguage={setLanguage}
            onToggleVoiceWarning={setVoiceWarningEnabled}
            onChangeVolume={setSpeechVolume}
            onToggleHighContrast={setHighContrast}
            onToggleLargeText={setLargeText}
          />
        )}

        {activeTab === 'status' && (
          <SystemStatusScreen
            snapshot={snapshot}
            detectionState={detectionState}
            detectionError={detectionError}
            speechSnapshot={speechSnapshot}
            micPermissionState={micPermissionState}
            isOnline={isOnline}
            hasMediaDevices={hasMediaDevices}
            isSecureContext={isSecureContext}
            t={t}
            highContrast={highContrast}
          />
        )}
      </main>

      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-navyBorder bg-obsidian/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5 gap-1 py-1.5">
          {navItems.map((item) => {
            const current = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={current ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-cyan-300 ${
                  current
                    ? 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/40'
                    : 'text-slate-400 hover:bg-navyCard hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
