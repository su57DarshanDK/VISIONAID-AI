import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { cameraService } from '../services/camera/cameraService';
import { objectDetectionService } from '../services/detection/objectDetectionService';
import { TRANSLATIONS } from '../i18n/translations';
import { CameraPreview } from '../components/CameraPreview';

function createMockStream() {
  const stop = vi.fn();
  const track = {
    label: 'Mock Rear Camera',
    stop,
    onended: null as (() => void) | null,
  } as unknown as MediaStreamTrack;
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  return { stream, track, stop };
}

describe('Phase 2 Camera Integration (mocked inference engine — NOT real model/iPhone test)', () => {
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
  });

  afterEach(async () => {
    cameraService.stopCamera();
    await objectDetectionService.dispose();
    cleanup();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
    vi.restoreAllMocks();
  });

  it('keeps detection disabled when camera is stopped and never runs inference', () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia: vi.fn() } },
    });
    const detectSpy = vi.spyOn(objectDetectionService, 'detectFrame');

    render(<App />);
    const startDetBtn = screen.getByRole('button', { name: 'Start Detection' });
    expect((startDetBtn as HTMLButtonElement).disabled).toBe(true);
    expect(detectSpy).not.toHaveBeenCalled();
  });

  it('starts detection when camera is active, supports pause/resume, and cleans up on stop/unmount', async () => {
    const { stream } = createMockStream();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } },
    });

    const initSpy = vi.spyOn(objectDetectionService, 'initialize').mockImplementation(async () => {
      // Simulate transitioning internal state without invoking real ORT
      (objectDetectionService as unknown as { setState: (s: string, e: null) => void }).setState(
        'READY',
        null,
      );
    });
    const pauseSpy = vi.spyOn(objectDetectionService, 'pause');
    const resumeSpy = vi.spyOn(objectDetectionService, 'resume');
    const disposeSpy = vi.spyOn(objectDetectionService, 'dispose');

    const { unmount } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Assistance' }));
    await waitFor(() => {
      expect(screen.getByText('Assistance Active — Camera Live')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Start Detection' }));
    await waitFor(() => {
      expect(initSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: 'Pause Detection' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Pause Detection' }));
    expect(pauseSpy).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Resume Detection' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Resume Detection' }));
    expect(resumeSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Stop Assistance' }));
    expect(screen.getByText('Assistance Standby — Camera Off')).toBeTruthy();

    unmount();
    expect(disposeSpy).toHaveBeenCalled();
  });

  it('displays model loading failure clearly and offers Retry Model recovery', async () => {
    const { stream } = createMockStream();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } },
    });

    vi.spyOn(objectDetectionService, 'initialize').mockImplementation(async () => {
      (objectDetectionService as unknown as { setState: (s: string, e: string) => void }).setState(
        'ERROR',
        'Failed to load model (HTTP 404).',
      );
      throw new Error('Failed to load model (HTTP 404).');
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Assistance' }));
    await waitFor(() => {
      expect(screen.getByText('Assistance Active — Camera Live')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Start Detection' }));
    await waitFor(() => {
      expect(screen.getByText('Model Error')).toBeTruthy();
      expect(screen.getByText('Failed to load model (HTTP 404).')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Retry Model' })).toBeTruthy();
    });
  });

  it('pauses detection when the active camera track is interrupted', async () => {
    const { stream, track } = createMockStream();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } },
    });

    const pauseSpy = vi.spyOn(objectDetectionService, 'pause');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Assistance' }));
    await waitFor(() => {
      expect(screen.getByText('Assistance Active — Camera Live')).toBeTruthy();
    });

    act(() => {
      track.onended?.(new Event('ended'));
    });

    await waitFor(() => {
      expect(screen.getAllByText('Camera Error').length).toBeGreaterThan(0);
    });
    expect(pauseSpy).toHaveBeenCalled();
  });

  it('renders genuine bounding-box overlays and renders nothing when detections are empty', () => {
    const { stream } = createMockStream();
    const { rerender } = render(
      <CameraPreview
        snapshot={{
          state: 'CAMERA_ACTIVE',
          facingMode: 'environment',
          stream,
          errorCode: null,
          errorMessage: null,
          activeTrackLabel: 'Mock',
        }}
        t={TRANSLATIONS.en}
        highContrast={false}
        frameWidth={400}
        frameHeight={400}
        detections={[]}
      />,
    );

    expect(screen.queryAllByTestId('detection-box')).toHaveLength(0);

    rerender(
      <CameraPreview
        snapshot={{
          state: 'CAMERA_ACTIVE',
          facingMode: 'environment',
          stream,
          errorCode: null,
          errorMessage: null,
          activeTrackLabel: 'Mock',
        }}
        t={TRANSLATIONS.en}
        highContrast={false}
        frameWidth={400}
        frameHeight={400}
        detections={[
          {
            id: 'det-0-1',
            classId: 0,
            label: 'person',
            confidence: 0.87,
            box: { x: 0.2, y: 0.2, width: 0.3, height: 0.5 },
          },
        ]}
      />,
    );

    expect(screen.getAllByTestId('detection-box')).toHaveLength(1);
    expect(screen.getByText('person 87%')).toBeTruthy();
  });

  it('provides English, Kannada, and Hindi translations for all detection controls and states', () => {
    for (const code of ['en', 'kn', 'hi'] as const) {
      const bundle = TRANSLATIONS[code].detection;
      expect(bundle.heading.trim().length).toBeGreaterThan(0);
      expect(bundle.startButton.trim().length).toBeGreaterThan(0);
      expect(bundle.pauseButton.trim().length).toBeGreaterThan(0);
      expect(bundle.resumeButton.trim().length).toBeGreaterThan(0);
      expect(bundle.retryButton.trim().length).toBeGreaterThan(0);
      expect(bundle.clearButton.trim().length).toBeGreaterThan(0);
      for (const state of [
        'IDLE',
        'LOADING_MODEL',
        'READY',
        'RUNNING',
        'PAUSED',
        'ERROR',
      ] as const) {
        expect(bundle.states[state].trim().length).toBeGreaterThan(0);
      }
    }
  });
});
