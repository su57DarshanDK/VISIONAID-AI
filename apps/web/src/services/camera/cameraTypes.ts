export type CameraState =
  | 'NOT_STARTED'
  | 'REQUESTING_PERMISSION'
  | 'CAMERA_ACTIVE'
  | 'PERMISSION_DENIED'
  | 'CAMERA_UNAVAILABLE'
  | 'CAMERA_ERROR'
  | 'STOPPED';

export type CameraFacingMode = 'environment' | 'user';

export type CameraErrorCode =
  | 'INSECURE_CONTEXT'
  | 'MEDIA_DEVICES_UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'DEVICE_NOT_FOUND'
  | 'STREAM_INTERRUPTED'
  | 'CAMERA_START_FAILED';

export interface CameraSnapshot {
  readonly state: CameraState;
  readonly facingMode: CameraFacingMode;
  readonly stream: MediaStream | null;
  readonly errorCode: CameraErrorCode | null;
  readonly errorMessage: string | null;
  readonly activeTrackLabel: string | null;
}

export type CameraListener = (snapshot: CameraSnapshot) => void;

export interface ICameraService {
  getSnapshot(): CameraSnapshot;
  subscribe(listener: CameraListener): () => void;
  startCamera(facingMode?: CameraFacingMode): Promise<CameraSnapshot>;
  stopCamera(): CameraSnapshot;
  switchCamera(): Promise<CameraSnapshot>;
}
