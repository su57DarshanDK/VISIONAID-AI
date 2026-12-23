import type { MicrophonePermissionState } from './voiceCommandTypes';

export interface MicrophonePermissionResult {
  readonly state: MicrophonePermissionState;
  readonly errorMessage: string | null;
}

/**
 * Requests user-initiated microphone permission via `getUserMedia({ audio: true })`
 * solely to verify audio permission/device availability, immediately stopping the
 * probe track so it never holds a duplicate audio stream alongside SpeechRecognition.
 */
export async function requestMicrophonePermission(): Promise<MicrophonePermissionResult> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return {
      state: 'UNAVAILABLE',
      errorMessage: 'Microphone access is unavailable in this browser.',
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) {
      track.stop();
    }
    return { state: 'GRANTED', errorMessage: null };
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        state: 'DENIED',
        errorMessage: 'Microphone permission was denied.',
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        state: 'UNAVAILABLE',
        errorMessage: 'No microphone device was found.',
      };
    }
    return {
      state: 'ERROR',
      errorMessage: error instanceof Error ? error.message : 'Unable to access the microphone.',
    };
  }
}
