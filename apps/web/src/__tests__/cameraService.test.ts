import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { BrowserCameraService } from '../services/camera/cameraService';

function createMockStream(label = 'Back Dual Wide Camera') {
  const stopSpy = vi.fn();
  const track = {
    label,
    stop: stopSpy,
    onended: null as (() => void) | null,
  } as unknown as MediaStreamTrack;

  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;

  return { stream, track, stopSpy };
}

describe('BrowserCameraService (mocked MediaDevices)', () => {
  const originalNavigator = globalThis.navigator;
  const originalIsSecureContext = window.isSecureContext;

  beforeEach(() => {
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: originalIsSecureContext,
    });
    vi.restoreAllMocks();
  });

  it('starts in NOT_STARTED state and requests rear camera only when started', async () => {
    const service = new BrowserCameraService();
    expect(service.getSnapshot().state).toBe('NOT_STARTED');

    const { stream } = createMockStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getUserMedia } },
    });

    const states: string[] = [];
    service.subscribe((snap) => states.push(snap.state));

    const result = await service.startCamera('environment');
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    });
    expect(states).toEqual(['REQUESTING_PERMISSION', 'CAMERA_ACTIVE']);
    expect(result.state).toBe('CAMERA_ACTIVE');
    expect(result.activeTrackLabel).toBe('Back Dual Wide Camera');
  });

  it('prevents duplicate camera streams when already active', async () => {
    const service = new BrowserCameraService();
    const { stream } = createMockStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getUserMedia } },
    });

    await service.startCamera('environment');
    await service.startCamera('environment');
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('maps NotAllowedError to PERMISSION_DENIED and NotFoundError to CAMERA_UNAVAILABLE', async () => {
    const service = new BrowserCameraService();
    const deniedErr = new DOMException('Denied', 'NotAllowedError');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(deniedErr) } },
    });

    const denied = await service.startCamera();
    expect(denied.state).toBe('PERMISSION_DENIED');
    expect(denied.errorCode).toBe('PERMISSION_DENIED');

    const notFoundErr = new DOMException('Missing', 'NotFoundError');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(notFoundErr) } },
    });

    const unavailable = await service.startCamera();
    expect(unavailable.state).toBe('CAMERA_UNAVAILABLE');
    expect(unavailable.errorCode).toBe('DEVICE_NOT_FOUND');
  });

  it('stops all tracks on stopCamera and handles stream interruptions', async () => {
    const service = new BrowserCameraService();
    const { stream, track, stopSpy } = createMockStream();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } },
    });

    await service.startCamera();
    expect(service.getSnapshot().state).toBe('CAMERA_ACTIVE');

    // Simulate OS/Safari stream interruption
    track.onended?.(new Event('ended'));
    expect(service.getSnapshot().state).toBe('CAMERA_ERROR');
    expect(service.getSnapshot().errorCode).toBe('STREAM_INTERRUPTED');
    expect(stopSpy).toHaveBeenCalledTimes(1);

    // Start again and stop explicitly
    await service.startCamera();
    const stopped = service.stopCamera();
    expect(stopped.state).toBe('STOPPED');
    expect(stopped.stream).toBeNull();
  });

  it('reports CAMERA_UNAVAILABLE in insecure HTTP contexts', async () => {
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: false,
    });
    const service = new BrowserCameraService();
    const result = await service.startCamera();
    expect(result.state).toBe('CAMERA_UNAVAILABLE');
    expect(result.errorCode).toBe('INSECURE_CONTEXT');
  });

  it('switches between environment and user facing modes cleanly', async () => {
    const service = new BrowserCameraService();
    const first = createMockStream('Rear');
    const second = createMockStream('Front');
    const getUserMedia = vi
      .fn()
      .mockResolvedValueOnce(first.stream)
      .mockResolvedValueOnce(second.stream);

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getUserMedia } },
    });

    await service.startCamera('environment');
    const switched = await service.switchCamera();
    expect(first.stopSpy).toHaveBeenCalledTimes(1);
    expect(switched.facingMode).toBe('user');
    expect(switched.state).toBe('CAMERA_ACTIVE');
    expect(switched.activeTrackLabel).toBe('Front');
  });
});
