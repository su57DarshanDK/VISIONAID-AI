import type {
  CameraErrorCode,
  CameraFacingMode,
  CameraListener,
  CameraSnapshot,
  CameraState,
  ICameraService,
} from './cameraTypes';

interface CameraErrorMapping {
  readonly state: CameraState;
  readonly errorCode: CameraErrorCode;
  readonly message: string;
}

function mapMediaError(error: unknown): CameraErrorMapping {
  if (
    error instanceof DOMException ||
    (typeof error === 'object' && error !== null && 'name' in error)
  ) {
    const errName = (error as { name: string }).name;
    const errMessage =
      'message' in error && typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : '';

    if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
      return {
        state: 'PERMISSION_DENIED',
        errorCode: 'PERMISSION_DENIED',
        message:
          'Camera permission was denied. Enable camera access in Safari settings to continue.',
      };
    }

    if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      return {
        state: 'CAMERA_UNAVAILABLE',
        errorCode: 'DEVICE_NOT_FOUND',
        message: 'No compatible camera device was detected on this browser.',
      };
    }

    if (
      errName === 'NotReadableError' ||
      errName === 'TrackStartError' ||
      errName === 'AbortError' ||
      errName === 'OverconstrainedError'
    ) {
      return {
        state: 'CAMERA_ERROR',
        errorCode: 'CAMERA_START_FAILED',
        message: errMessage || 'The camera is currently busy or could not be started.',
      };
    }
  }

  return {
    state: 'CAMERA_ERROR',
    errorCode: 'CAMERA_START_FAILED',
    message: error instanceof Error ? error.message : 'Unexpected camera initialization failure.',
  };
}

function stopMediaStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.onended = null;
    track.stop();
  }
}

export class BrowserCameraService implements ICameraService {
  private snapshot: CameraSnapshot = {
    state: 'NOT_STARTED',
    facingMode: 'environment',
    stream: null,
    errorCode: null,
    errorMessage: null,
    activeTrackLabel: null,
  };

  private readonly listeners = new Set<CameraListener>();
  private requestToken = 0;

  public getSnapshot(): CameraSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: CameraListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(next: CameraSnapshot): CameraSnapshot {
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener(next);
    }
    return next;
  }

  public async startCamera(
    facingMode: CameraFacingMode = this.snapshot.facingMode,
  ): Promise<CameraSnapshot> {
    if (
      this.snapshot.state === 'REQUESTING_PERMISSION' ||
      this.snapshot.state === 'CAMERA_ACTIVE'
    ) {
      return this.snapshot;
    }

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      return this.emit({
        state: 'CAMERA_UNAVAILABLE',
        facingMode,
        stream: null,
        errorCode: 'INSECURE_CONTEXT',
        errorMessage:
          'Camera access requires a trusted HTTPS connection on iOS Safari. Open the HTTPS development URL.',
        activeTrackLabel: null,
      });
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return this.emit({
        state: 'CAMERA_UNAVAILABLE',
        facingMode,
        stream: null,
        errorCode: 'MEDIA_DEVICES_UNSUPPORTED',
        errorMessage: 'Camera MediaDevices API is not available in this browser context.',
        activeTrackLabel: null,
      });
    }

    const currentToken = ++this.requestToken;
    this.emit({
      state: 'REQUESTING_PERMISSION',
      facingMode,
      stream: null,
      errorCode: null,
      errorMessage: null,
      activeTrackLabel: null,
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
        },
      });

      // If Stop Assistance was pressed while permission prompt was open, release immediately.
      if (currentToken !== this.requestToken) {
        stopMediaStreamTracks(stream);
        return this.snapshot;
      }

      const videoTracks = stream.getVideoTracks();
      const primaryTrack = videoTracks[0] ?? null;

      if (!primaryTrack) {
        stopMediaStreamTracks(stream);
        return this.emit({
          state: 'CAMERA_UNAVAILABLE',
          facingMode,
          stream: null,
          errorCode: 'DEVICE_NOT_FOUND',
          errorMessage: 'Camera stream started without an active video track.',
          activeTrackLabel: null,
        });
      }

      primaryTrack.onended = () => {
        if (this.snapshot.stream === stream && this.snapshot.state === 'CAMERA_ACTIVE') {
          stopMediaStreamTracks(stream);
          this.emit({
            state: 'CAMERA_ERROR',
            facingMode: this.snapshot.facingMode,
            stream: null,
            errorCode: 'STREAM_INTERRUPTED',
            errorMessage: 'Camera stream was interrupted by the operating system or Safari.',
            activeTrackLabel: null,
          });
        }
      };

      return this.emit({
        state: 'CAMERA_ACTIVE',
        facingMode,
        stream,
        errorCode: null,
        errorMessage: null,
        activeTrackLabel: primaryTrack.label || 'Active Camera',
      });
    } catch (error) {
      if (currentToken !== this.requestToken) {
        return this.snapshot;
      }
      const mapped = mapMediaError(error);
      return this.emit({
        state: mapped.state,
        facingMode,
        stream: null,
        errorCode: mapped.errorCode,
        errorMessage: mapped.message,
        activeTrackLabel: null,
      });
    }
  }

  public stopCamera(): CameraSnapshot {
    this.requestToken++;
    stopMediaStreamTracks(this.snapshot.stream);

    if (this.snapshot.state === 'NOT_STARTED') {
      return this.snapshot;
    }

    return this.emit({
      state: 'STOPPED',
      facingMode: this.snapshot.facingMode,
      stream: null,
      errorCode: null,
      errorMessage: null,
      activeTrackLabel: null,
    });
  }

  public async switchCamera(): Promise<CameraSnapshot> {
    const nextFacing: CameraFacingMode =
      this.snapshot.facingMode === 'environment' ? 'user' : 'environment';

    this.requestToken++;
    stopMediaStreamTracks(this.snapshot.stream);

    this.emit({
      state: 'STOPPED',
      facingMode: nextFacing,
      stream: null,
      errorCode: null,
      errorMessage: null,
      activeTrackLabel: null,
    });

    return this.startCamera(nextFacing);
  }
}

export const cameraService = new BrowserCameraService();
