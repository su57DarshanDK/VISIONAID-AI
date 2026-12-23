import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Camera, Settings, ShieldCheck } from 'lucide-react';
import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import { cameraService } from './services/camera/cameraService';
import type { CameraSnapshot } from './services/camera/cameraTypes';
import { TRANSLATIONS, type NavTab } from './i18n/translations';
import { AssistanceScreen } from './components/AssistanceScreen';
import { CameraScreen } from './components/CameraScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { SystemStatusScreen } from './components/SystemStatusScreen';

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

  const t = TRANSLATIONS[language];

  useEffect(() => {
    const unsubscribe = cameraService.subscribe(setSnapshot);
    return () => {
      unsubscribe();
      cameraService.stopCamera();
    };
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'hidden' &&
        cameraService.getSnapshot().state === 'CAMERA_ACTIVE'
      ) {
        cameraService.stopCamera();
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
  }, []);

  const handleStartAssistance = useCallback(() => {
    void cameraService.startCamera('environment');
  }, []);

  const handleStopAssistance = useCallback(() => {
    cameraService.stopCamera();
  }, []);

  const handleSwitchCamera = useCallback(() => {
    void cameraService.switchCamera();
  }, []);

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
          {t.camera.stateLabel}: {t.camera.states[snapshot.state]}
        </div>

        {activeTab === 'assistance' && (
          <AssistanceScreen
            snapshot={snapshot}
            language={language}
            t={t}
            highContrast={highContrast}
            onStartAssistance={handleStartAssistance}
            onStopAssistance={handleStopAssistance}
          />
        )}

        {activeTab === 'camera' && (
          <CameraScreen
            snapshot={snapshot}
            t={t}
            highContrast={highContrast}
            onStartCamera={handleStartAssistance}
            onStopCamera={handleStopAssistance}
            onSwitchCamera={handleSwitchCamera}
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
        <div className="mx-auto grid max-w-xl grid-cols-4 gap-1 py-1.5">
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
