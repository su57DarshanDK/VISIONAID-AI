import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import type { CameraState } from '../services/camera/cameraTypes';
import type { DetectionEngineState } from '../services/detection/detectionTypes';
import type {
  MicrophonePermissionState,
  VoiceRecognitionState,
} from '../services/speech/voiceCommandTypes';

export type NavTab = 'assistance' | 'navigation' | 'camera' | 'settings' | 'status';

export interface TranslationBundle {
  readonly appTitle: string;
  readonly phaseBadge: string;
  readonly prototypeNotice: string;
  readonly nav: Record<NavTab, string>;
  readonly assistance: {
    readonly heading: string;
    readonly statusActive: string;
    readonly statusIdle: string;
    readonly startButton: string;
    readonly stopButton: string;
    readonly cameraStatusLabel: string;
    readonly micStatusLabel: string;
    readonly micNotRequested: string;
    readonly micStates: Record<MicrophonePermissionState, string>;
    readonly spokenResponseLabel: string;
    readonly languageLabel: string;
    readonly guidanceTitle: string;
    readonly guidanceBody: string;
    readonly previewPlaceholder: string;
  };
  readonly navigation: {
    readonly heading: string;
    readonly subtitle: string;
    readonly plannedBadge: string;
    readonly gpsLabel: string;
    readonly gpsValue: string;
    readonly destinationLabel: string;
    readonly destinationValue: string;
    readonly safetyNote: string;
  };
  readonly camera: {
    readonly heading: string;
    readonly stateLabel: string;
    readonly switchCamera: string;
    readonly stopCamera: string;
    readonly startCamera: string;
    readonly rearLabel: string;
    readonly frontLabel: string;
    readonly states: Record<CameraState, string>;
  };
  readonly detection: {
    readonly heading: string;
    readonly startButton: string;
    readonly pauseButton: string;
    readonly resumeButton: string;
    readonly retryButton: string;
    readonly clearButton: string;
    readonly countLabel: string;
    readonly latencyLabel: string;
    readonly fpsLabel: string;
    readonly cameraRequiredNote: string;
    readonly states: Record<DetectionEngineState, string>;
  };
  readonly voiceCommands: {
    readonly heading: string;
    readonly listenButton: string;
    readonly stopButton: string;
    readonly cancelSearchButton: string;
    readonly searchingLabel: string;
    readonly transcriptLabel: string;
    readonly resultLabel: string;
    readonly unavailableNote: string;
    readonly confirmStopNote: string;
    readonly privacyNote: string;
    readonly states: Record<VoiceRecognitionState, string>;
  };
  readonly settings: {
    readonly heading: string;
    readonly languageSection: string;
    readonly voiceWarningLabel: string;
    readonly voiceWarningNote: string;
    readonly speechVolumeLabel: string;
    readonly accessibilitySection: string;
    readonly highContrastLabel: string;
    readonly largeTextLabel: string;
  };
  readonly status: {
    readonly heading: string;
    readonly cameraPermission: string;
    readonly micPermission: string;
    readonly browserCompat: string;
    readonly connectionStatus: string;
    readonly aiEngineLabel: string;
    readonly aiEngineValue: string;
    readonly speechLabel: string;
    readonly voiceUnavailableNote: string;
    readonly online: string;
    readonly offline: string;
    readonly supported: string;
    readonly unsupported: string;
  };
}

export const TRANSLATIONS: Record<SupportedLanguageCode, TranslationBundle> = {
  en: {
    appTitle: 'VISIONAID AI',
    phaseBadge: 'Phase 1 — Mobile Web & iPhone Camera',
    prototypeNotice:
      'VISIONAID AI is an experimental research prototype. It does not replace a white cane, guide dog, or professional mobility training.',
    nav: {
      assistance: 'Assist',
      navigation: 'Navigate',
      camera: 'Camera',
      settings: 'Settings',
      status: 'Status',
    },
    assistance: {
      heading: 'Assistance Control',
      statusActive: 'Assistance Active — Camera Live',
      statusIdle: 'Assistance Standby — Camera Off',
      startButton: 'Start Assistance',
      stopButton: 'Stop Assistance',
      cameraStatusLabel: 'Camera',
      micStatusLabel: 'Microphone',
      micNotRequested: 'Not Requested',
      micStates: {
        NOT_REQUESTED: 'Mic Off',
        REQUESTING: 'Requesting Mic...',
        GRANTED: 'Mic Ready',
        DENIED: 'Mic Denied',
        UNAVAILABLE: 'Mic Unavailable',
        ERROR: 'Mic Error',
      },
      spokenResponseLabel: 'Assistant',
      languageLabel: 'Language',
      guidanceTitle: 'Accessibility Guidance',
      guidanceBody:
        'Press Start Assistance to grant rear camera and microphone permissions. Video stays on your device.',
      previewPlaceholder: 'Camera preview is off. Press Start Assistance to begin.',
    },
    navigation: {
      heading: 'Route & GPS Navigation',
      subtitle: 'Separate from live camera assistance so path awareness stays uncluttered.',
      plannedBadge: 'PLANNED — NOT IMPLEMENTED',
      gpsLabel: 'GPS & Location',
      gpsValue: 'Not yet implemented (planned for later phase)',
      destinationLabel: 'Turn-by-Turn & Destination Routing',
      destinationValue: 'Not yet implemented — no live GPS guidance available',
      safetyNote:
        'Do not rely on this prototype for outdoor route navigation. Always use a white cane, guide dog, or trained human assistance.',
    },
    camera: {
      heading: 'iPhone Rear Camera',
      stateLabel: 'Camera State',
      switchCamera: 'Switch Camera',
      stopCamera: 'Stop Camera',
      startCamera: 'Start Camera',
      rearLabel: 'Rear (Environment)',
      frontLabel: 'Front (User)',
      states: {
        NOT_STARTED: 'Not Started',
        REQUESTING_PERMISSION: 'Requesting Permission...',
        CAMERA_ACTIVE: 'Camera Active',
        PERMISSION_DENIED: 'Permission Denied',
        CAMERA_UNAVAILABLE: 'Camera Unavailable',
        CAMERA_ERROR: 'Camera Error',
        STOPPED: 'Stopped',
      },
    },
    detection: {
      heading: 'Object Detection (On-Device)',
      startButton: 'Start Detection',
      pauseButton: 'Pause Detection',
      resumeButton: 'Resume Detection',
      retryButton: 'Retry Model',
      clearButton: 'Clear Detections',
      countLabel: 'Objects',
      latencyLabel: 'Latency',
      fpsLabel: 'FPS',
      cameraRequiredNote: 'Start the camera to enable local object detection.',
      states: {
        IDLE: 'AI Idle',
        LOADING_MODEL: 'AI Initializing...',
        READY: 'AI Ready',
        RUNNING: 'Detecting',
        PAUSED: 'Paused',
        ERROR: 'Model Error',
      },
    },
    voiceCommands: {
      heading: 'Voice Commands',
      listenButton: 'Listen for Command',
      stopButton: 'Stop Listening',
      cancelSearchButton: 'Cancel Search',
      searchingLabel: 'Searching target',
      transcriptLabel: 'Heard',
      resultLabel: 'Response',
      unavailableNote: 'SpeechRecognition is not available in this browser version.',
      confirmStopNote: 'Confirmation required: say "confirm stop" or tap Stop Assistance.',
      privacyNote:
        'Browser speech recognition may require network services and is not guaranteed offline.',
      states: {
        IDLE: 'Ready',
        LISTENING: 'Listening...',
        UNAVAILABLE: 'Unavailable',
        PERMISSION_DENIED: 'Mic Denied',
        ERROR: 'Mic Error',
      },
    },
    settings: {
      heading: 'Settings & Accessibility',
      languageSection: 'Interface Language',
      voiceWarningLabel: 'Voice Warnings Preference',
      voiceWarningNote:
        'Uses browser Web Speech synthesis (en-IN, kn-IN, hi-IN). Voice availability varies and offline speech is not guaranteed.',
      speechVolumeLabel: 'Speech Volume Preference',
      accessibilitySection: 'Display Accessibility',
      highContrastLabel: 'Enhanced High-Contrast Borders',
      largeTextLabel: 'Larger Interface Text',
    },
    status: {
      heading: 'System Status',
      cameraPermission: 'Camera Permission / State',
      micPermission: 'Microphone Permission',
      browserCompat: 'Browser MediaDevices API',
      connectionStatus: 'Network Connection',
      aiEngineLabel: 'AI Detection & Depth Engine',
      aiEngineValue: 'NOT IMPLEMENTED (Phase 2+)',
      speechLabel: 'Voice Assistance (Web Speech API)',
      voiceUnavailableNote: 'Voice unavailable for this locale',
      online: 'Online (Local Wi-Fi)',
      offline: 'Offline',
      supported: 'Supported',
      unsupported: 'Unavailable / Requires HTTPS',
    },
  },
  kn: {
    appTitle: 'VISIONAID AI',
    phaseBadge: 'ಹಂತ 1 — ಮೊಬೈಲ್ ವೆಬ್ ಮತ್ತು ಐಫೋನ್ ಕ್ಯಾಮೆರಾ',
    prototypeNotice:
      'VISIONAID AI ಒಂದು ಪ್ರಾಯೋಗಿಕ ಸಂಶೋಧನಾ ಮಾದರಿಯಾಗಿದೆ. ಇದು ಬಿಳಿ ಕೋಲು, ಮಾರ್ಗದರ್ಶಿ ನಾಯಿ ಅಥವಾ ವೃತ್ತಿಪರ ಚಲನಶೀಲ ತರಬೇತಿಗೆ ಬದಲಿಯಾಗಿಲ್ಲ.',
    nav: {
      assistance: 'ಸಹಾಯ',
      navigation: 'ಮಾರ್ಗ',
      camera: 'ಕ್ಯಾಮೆರಾ',
      settings: 'ಸೆಟ್ಟಿಂಗ್ಸ್',
      status: 'ಸ್ಥಿತಿ',
    },
    assistance: {
      heading: 'ಸಹಾಯ ನಿಯಂತ್ರಣ',
      statusActive: 'ಸಹಾಯ ಸಕ್ರಿಯವಾಗಿದೆ — ಕ್ಯಾಮೆರಾ ಚಾಲನೆಯಲ್ಲಿದೆ',
      statusIdle: 'ಸಹಾಯ ನಿಲ್ಲಿಸಲಾಗಿದೆ — ಕ್ಯಾಮೆರಾ ಆಫ್',
      startButton: 'ಸಹಾಯ ಪ್ರಾರಂಭಿಸಿ',
      stopButton: 'ಸಹಾಯ ನಿಲ್ಲಿಸಿ',
      cameraStatusLabel: 'ಕ್ಯಾಮೆರಾ',
      micStatusLabel: 'ಮೈಕ್ರೋಫೋನ್',
      micNotRequested: 'ಕೋರಲಾಗಿಲ್ಲ',
      micStates: {
        NOT_REQUESTED: 'ಮೈಕ್ ಆಫ್',
        REQUESTING: 'ಮೈಕ್ ಅನುಮತಿ...',
        GRANTED: 'ಮೈಕ್ ಸಿದ್ಧ',
        DENIED: 'ಮೈಕ್ ನಿರಾಕರಿಸಲಾಗಿದೆ',
        UNAVAILABLE: 'ಮೈಕ್ ಲಭ್ಯವಿಲ್ಲ',
        ERROR: 'ಮೈಕ್ ದೋಷ',
      },
      spokenResponseLabel: 'ಸಹಾಯಕ',
      languageLabel: 'ಭಾಷೆ',
      guidanceTitle: 'ಪ್ರವೇಶ ಮಾರ್ಗದರ್ಶನ',
      guidanceBody:
        'ಹಿಂಬದಿಯ ಕ್ಯಾಮೆರಾ ಮತ್ತು ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ನೀಡಲು ಸಹಾಯ ಪ್ರಾರಂಭಿಸಿ ಒತ್ತಿರಿ. ವೀಡಿಯೊ ನಿಮ್ಮ ಸಾಧನದಲ್ಲಿಯೇ ಉಳಿಯುತ್ತದೆ.',
      previewPlaceholder: 'ಕ್ಯಾಮೆರಾ ಪೂರ್ವವೀಕ್ಷಣೆ ಆಫ್ ಆಗಿದೆ. ಪ್ರಾರಂಭಿಸಲು ಬಟನ್ ಒತ್ತಿರಿ.',
    },
    navigation: {
      heading: 'ಮಾರ್ಗ ಮತ್ತು GPS ನ್ಯಾವಿಗೇಷನ್',
      subtitle: 'ಲೈವ್ ಕ್ಯಾಮೆರಾ ಸಹಾಯದಿಂದ ಪ್ರತ್ಯೇಕವಾಗಿ ಇರಿಸಲಾಗಿದೆ.',
      plannedBadge: 'ಯೋಜಿತ — ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ',
      gpsLabel: 'GPS ಮತ್ತು ಸ್ಥಳ',
      gpsValue: 'ಇನ್ನೂ ಕಾರ್ಯಗತಗೊಳಿಸಲಾಗಿಲ್ಲ (ಮುಂದಿನ ಹಂತ)',
      destinationLabel: 'ಗಮ್ಯಸ್ಥಾನ ಮತ್ತು ಮಾರ್ಗ ಮಾರ್ಗದರ್ಶನ',
      destinationValue: 'ಇನ್ನೂ ಕಾರ್ಯಗತಗೊಳಿಸಲಾಗಿಲ್ಲ',
      safetyNote:
        'ಹೊರಾಂಗಣ ಮಾರ್ಗ ನ್ಯಾವಿಗೇಷನ್‌ಗಾಗಿ ಈ ಮಾದರಿಯನ್ನು ಅವಲಂಬಿಸಬೇಡಿ. ಬಿಳಿ ಕೋಲು ಅಥವಾ ಮಾರ್ಗದರ್ಶಿ ಸಹಾಯವನ್ನು ಬಳಸಿ.',
    },
    camera: {
      heading: 'ಐಫೋನ್ ಹಿಂಬದಿಯ ಕ್ಯಾಮೆರಾ',
      stateLabel: 'ಕ್ಯಾಮೆರಾ ಸ್ಥಿತಿ',
      switchCamera: 'ಕ್ಯಾಮೆರಾ ಬದಲಿಸಿ',
      stopCamera: 'ಕ್ಯಾಮೆರಾ ನಿಲ್ಲಿಸಿ',
      startCamera: 'ಕ್ಯಾಮೆರಾ ಪ್ರಾರಂಭಿಸಿ',
      rearLabel: 'ಹಿಂಬದಿ (ಪರಿಸರ)',
      frontLabel: 'ಮುಂಬದಿ',
      states: {
        NOT_STARTED: 'ಪ್ರಾರಂಭವಾಗಿಲ್ಲ',
        REQUESTING_PERMISSION: 'ಅನುಮತಿ ಕೋರುತ್ತಿದೆ...',
        CAMERA_ACTIVE: 'ಕ್ಯಾಮೆರಾ ಸಕ್ರಿಯವಾಗಿದೆ',
        PERMISSION_DENIED: 'ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ',
        CAMERA_UNAVAILABLE: 'ಕ್ಯಾಮೆರಾ ಲಭ್ಯವಿಲ್ಲ',
        CAMERA_ERROR: 'ಕ್ಯಾಮೆರಾ ದೋಷ',
        STOPPED: 'ನಿಲ್ಲಿಸಲಾಗಿದೆ',
      },
    },
    detection: {
      heading: 'ವಸ್ತು ಪತ್ತೆ (ಸಾಧನದಲ್ಲಿ)',
      startButton: 'ಪತ್ತೆ ಪ್ರಾರಂಭಿಸಿ',
      pauseButton: 'ಪತ್ತೆ ವಿರಾಮಗೊಳಿಸಿ',
      resumeButton: 'ಪತ್ತೆ ಮುಂದುವರಿಸಿ',
      retryButton: 'ಮಾದರಿ ಮರುಪ್ರಯತ್ನಿಸಿ',
      clearButton: 'ಫಲಿತಾಂಶ ತೆರವುಗೊಳಿಸಿ',
      countLabel: 'ವಸ್ತುಗಳು',
      latencyLabel: 'ವಿಳಂಬ',
      fpsLabel: 'FPS',
      cameraRequiredNote: 'ಸ್ಥಳೀಯ ವಸ್ತು ಪತ್ತೆಯನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಲು ಕ್ಯಾಮೆರಾ ಪ್ರಾರಂಭಿಸಿ.',
      states: {
        IDLE: 'AI ನಿಷ್ಕ್ರಿಯ',
        LOADING_MODEL: 'AI ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ...',
        READY: 'AI ಸಿದ್ಧ',
        RUNNING: 'ಪತ್ತೆಯಾಗುತ್ತಿದೆ',
        PAUSED: 'ವಿರಾಮದಲ್ಲಿದೆ',
        ERROR: 'ಮಾದರಿ ದೋಷ',
      },
    },
    voiceCommands: {
      heading: 'ಧ್ವನಿ ಆದೇಶಗಳು',
      listenButton: 'ಆದೇಶ ಕೇಳಿ',
      stopButton: 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
      cancelSearchButton: 'ಹುಡುಕಾಟ ರದ್ದುಮಾಡಿ',
      searchingLabel: 'ಹುಡುಕುತ್ತಿರುವ ವಸ್ತು',
      transcriptLabel: 'ಕೇಳಿಸಿದ್ದು',
      resultLabel: 'ಪ್ರತಿಕ್ರಿಯೆ',
      unavailableNote: 'ಈ ಬ್ರೌಸರ್ ಆವೃತ್ತಿಯಲ್ಲಿ SpeechRecognition ಲಭ್ಯವಿಲ್ಲ.',
      confirmStopNote: 'ದೃಢೀಕರಣ ಅಗತ್ಯವಿದೆ: "ನಿಲ್ಲಿಸಲು ದೃಢೀಕರಿಸಿ" ಎಂದು ಹೇಳಿ ಅಥವಾ ಬಟನ್ ಒತ್ತಿರಿ.',
      privacyNote: 'ಬ್ರೌಸರ್ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಗೆ ನೆಟ್‌ವರ್ಕ್ ಬೇಕಾಗಬಹುದು; ಆಫ್‌ಲೈನ್ ಖಚಿತವಿಲ್ಲ.',
      states: {
        IDLE: 'ಸಿದ್ಧ',
        LISTENING: 'ಕೇಳುತ್ತಿದೆ...',
        UNAVAILABLE: 'ಲಭ್ಯವಿಲ್ಲ',
        PERMISSION_DENIED: 'ಮೈಕ್ ನಿರಾಕರಿಸಲಾಗಿದೆ',
        ERROR: 'ಮೈಕ್ ದೋಷ',
      },
    },
    settings: {
      heading: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಮತ್ತು ಪ್ರವೇಶಸಾಧ್ಯತೆ',
      languageSection: 'ಇಂಟರ್ಫೇಸ್ ಭಾಷೆ',
      voiceWarningLabel: 'ಧ್ವನಿ ಎಚ್ಚರಿಕೆ ಆದ್ಯತೆ',
      voiceWarningNote:
        'ಬ್ರೌಸರ್ Web Speech (en-IN, kn-IN, hi-IN) ಬಳಸುತ್ತದೆ. ಧ್ವನಿ ಲಭ್ಯತೆ ಬದಲಾಗಬಹುದು; ಆಫ್‌ಲೈನ್ ಧ್ವನಿ ಖಚಿತವಿಲ್ಲ.',
      speechVolumeLabel: 'ಧ್ವನಿ ಪರಿಮಾಣ ಆದ್ಯತೆ',
      accessibilitySection: 'ಪ್ರದರ್ಶನ ಪ್ರವೇಶಸಾಧ್ಯತೆ',
      highContrastLabel: 'ಹೆಚ್ಚಿನ ಕಾಂಟ್ರಾಸ್ಟ್ ಬಾರ್ಡರ್‌ಗಳು',
      largeTextLabel: 'ದೊಡ್ಡ ಇಂಟರ್ಫೇಸ್ ಪಠ್ಯ',
    },
    status: {
      heading: 'ಸಿಸ್ಟಮ್ ಸ್ಥಿತಿ',
      cameraPermission: 'ಕ್ಯಾಮೆರಾ ಅನುಮತಿ / ಸ್ಥಿತಿ',
      micPermission: 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ',
      browserCompat: 'ಬ್ರೌಸರ್ MediaDevices API',
      connectionStatus: 'ನೆಟ್‌ವರ್ಕ್ ಸಂಪರ್ಕ',
      aiEngineLabel: 'AI ಪತ್ತೆ ಮತ್ತು ಆಳ ಎಂಜಿನ್',
      aiEngineValue: 'ಕಾರ್ಯಗತಗೊಳಿಸಲಾಗಿಲ್ಲ (ಹಂತ 2+)',
      speechLabel: 'ಧ್ವನಿ ಸಹಾಯ (Web Speech API)',
      voiceUnavailableNote: 'ಈ ಭಾಷೆಗೆ ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ',
      online: 'ಆನ್‌ಲೈನ್ (ಸ್ಥಳೀಯ Wi-Fi)',
      offline: 'ಆಫ್‌ಲೈನ್',
      supported: 'ಬೆಂಬಲಿತವಾಗಿದೆ',
      unsupported: 'ಲಭ್ಯವಿಲ್ಲ / HTTPS ಅಗತ್ಯವಿದೆ',
    },
  },
  hi: {
    appTitle: 'VISIONAID AI',
    phaseBadge: 'चरण 1 — मोबाइल वेब और आईफोन कैमरा',
    prototypeNotice:
      'VISIONAID AI एक प्रयोगात्मक शोध प्रोटोटाइप है। यह सफेद छड़ी, गाइड डॉग या पेशेवर गतिशीलता प्रशिक्षण का स्थान नहीं लेता है।',
    nav: {
      assistance: 'सहायता',
      navigation: 'नेविगेशन',
      camera: 'कैमरा',
      settings: 'सेटिंग्स',
      status: 'स्थिति',
    },
    assistance: {
      heading: 'सहायता नियंत्रण',
      statusActive: 'सहायता सक्रिय — कैमरा चालू है',
      statusIdle: 'सहायता प्रतीक्षा में — कैमरा बंद',
      startButton: 'सहायता शुरू करें',
      stopButton: 'सहायता रोकें',
      cameraStatusLabel: 'कैमरा',
      micStatusLabel: 'माइक्रोफ़ोन',
      micNotRequested: 'अनुरोध नहीं किया गया',
      micStates: {
        NOT_REQUESTED: 'माइक बंद',
        REQUESTING: 'माइक अनुमति...',
        GRANTED: 'माइक तैयार',
        DENIED: 'माइक अस्वीकृत',
        UNAVAILABLE: 'माइक उपलब्ध नहीं',
        ERROR: 'माइक त्रुटि',
      },
      spokenResponseLabel: 'सहायक',
      languageLabel: 'भाषा',
      guidanceTitle: 'सुगम्यता मार्गदर्शन',
      guidanceBody:
        'रियर कैमरा और माइक्रोफ़ोन अनुमति देने के लिए सहायता शुरू करें दबाएँ। वीडियो आपके डिवाइस पर ही रहता है।',
      previewPlaceholder: 'कैमरा पूर्वावलोकन बंद है। शुरू करने के लिए बटन दबाएँ।',
    },
    navigation: {
      heading: 'मार्ग और GPS नेविगेशन',
      subtitle: 'लाइव कैमरा सहायता से अलग रखा गया है।',
      plannedBadge: 'योजनाबद्ध — अभी उपलब्ध नहीं',
      gpsLabel: 'GPS और स्थान',
      gpsValue: 'अभी लागू नहीं है (अगले चरण के लिए योजनाबद्ध)',
      destinationLabel: 'गंतव्य और मोड़-दर-मोड़ मार्गदर्शन',
      destinationValue: 'अभी लागू नहीं है',
      safetyNote:
        'बाहरी मार्ग नेविगेशन के लिए इस प्रोटोटाइप पर निर्भर न रहें। हमेशा सफेद छड़ी या प्रशिक्षित सहायता का उपयोग करें।',
    },
    camera: {
      heading: 'आईफोन रियर कैमरा',
      stateLabel: 'कैमरा स्थिति',
      switchCamera: 'कैमरा बदलें',
      stopCamera: 'कैमरा रोकें',
      startCamera: 'कैमरा शुरू करें',
      rearLabel: 'पीछे का कैमरा',
      frontLabel: 'सामने का कैमरा',
      states: {
        NOT_STARTED: 'शुरू नहीं हुआ',
        REQUESTING_PERMISSION: 'अनुमति का अनुरोध...',
        CAMERA_ACTIVE: 'कैमरा सक्रिय',
        PERMISSION_DENIED: 'अनुमति अस्वीकृत',
        CAMERA_UNAVAILABLE: 'कैमरा उपलब्ध नहीं',
        CAMERA_ERROR: 'कैमरा त्रुटि',
        STOPPED: 'रोका गया',
      },
    },
    detection: {
      heading: 'वस्तु पहचान (डिवाइस पर)',
      startButton: 'पहचान शुरू करें',
      pauseButton: 'पहचान रोकें',
      resumeButton: 'पहचान फिर से शुरू करें',
      retryButton: 'मॉडल पुनः प्रयास करें',
      clearButton: 'परिणाम साफ़ करें',
      countLabel: 'वस्तुएँ',
      latencyLabel: 'विलंबता',
      fpsLabel: 'FPS',
      cameraRequiredNote: 'स्थानीय वस्तु पहचान शुरू करने के लिए कैमरा चालू करें।',
      states: {
        IDLE: 'AI निष्क्रिय',
        LOADING_MODEL: 'AI प्रारंभ हो रहा है...',
        READY: 'AI तैयार',
        RUNNING: 'पहचान जारी',
        PAUSED: 'रुका हुआ',
        ERROR: 'मॉडल त्रुटि',
      },
    },
    voiceCommands: {
      heading: 'वॉयस कमांड',
      listenButton: 'कमांड सुनें',
      stopButton: 'सुनना बंद करें',
      cancelSearchButton: 'खोज रद्द करें',
      searchingLabel: 'खोजी जा रही वस्तु',
      transcriptLabel: 'सुना गया',
      resultLabel: 'प्रतिक्रिया',
      unavailableNote: 'इस ब्राउज़र संस्करण में SpeechRecognition उपलब्ध नहीं है।',
      confirmStopNote: 'पुष्टि आवश्यक है: "रोकने की पुष्टि करें" बोलें या Stop Assistance दबाएँ।',
      privacyNote: 'ब्राउज़र वॉइस पहचान के लिए नेटवर्क की आवश्यकता हो सकती है; ऑफ़लाइन गारंटी नहीं है।',
      states: {
        IDLE: 'तैयार',
        LISTENING: 'सुन रहा है...',
        UNAVAILABLE: 'अनुपलब्ध',
        PERMISSION_DENIED: 'माइक अस्वीकृत',
        ERROR: 'माइक त्रुटि',
      },
    },
    settings: {
      heading: 'सेटिंग्स और सुगम्यता',
      languageSection: 'इंटरफ़ेस भाषा',
      voiceWarningLabel: 'वॉयस चेतावनी प्राथमिकता',
      voiceWarningNote:
        'ब्राउज़र Web Speech (en-IN, kn-IN, hi-IN) का उपयोग करता है। वॉइस उपलब्धता भिन्न हो सकती है; ऑफ़लाइन वॉइस की गारंटी नहीं है।',
      speechVolumeLabel: 'स्पीच वॉल्यूम प्राथमिकता',
      accessibilitySection: 'डिस्प्ले सुगम्यता',
      highContrastLabel: 'उच्च-कंट्रास्ट बॉर्डर',
      largeTextLabel: 'बड़ा इंटरफ़ेस टेक्स्ट',
    },
    status: {
      heading: 'सिस्टम स्थिति',
      cameraPermission: 'कैमरा अनुमति / स्थिति',
      micPermission: 'माइक्रोफ़ोन अनुमति',
      browserCompat: 'ब्राउज़र MediaDevices API',
      connectionStatus: 'नेटवर्क कनेक्शन',
      aiEngineLabel: 'AI डिटेक्शन और डेप्थ इंजन',
      aiEngineValue: 'लागू नहीं (चरण 2+)',
      speechLabel: 'वॉयस सहायता (Web Speech API)',
      voiceUnavailableNote: 'इस भाषा के लिए वॉइस उपलब्ध नहीं है',
      online: 'ऑनलाइन (लोकल Wi-Fi)',
      offline: 'ऑफ़लाइन',
      supported: 'समर्थित',
      unsupported: 'अनुपलब्ध / HTTPS आवश्यक',
    },
  },
};
