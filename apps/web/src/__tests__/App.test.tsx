import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { cameraService } from '../services/camera/cameraService';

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
  return { stream, stop };
}

describe('VISIONAID AI Web App (Phase 1)', () => {
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    cameraService.stopCamera();
    cleanup();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
    vi.restoreAllMocks();
  });

  it('renders VISIONAID AI without auto-requesting camera and shows prototype notice', () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia } },
    });

    render(<App />);
    expect(screen.getByText('VISIONAID AI')).toBeTruthy();
    expect(
      screen.getByText(/experimental research prototype\. It does not replace a white cane/i),
    ).toBeTruthy();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('navigates across screens and marks AI engine as NOT IMPLEMENTED', () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia: vi.fn() } },
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Status' }));
    expect(screen.getByText('System Status')).toBeTruthy();
    expect(screen.getByText('NOT IMPLEMENTED (Phase 2+)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByText('Settings & Accessibility')).toBeTruthy();
  });

  it('switches interface language between English, Kannada, and Hindi', () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia: vi.fn() } },
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    fireEvent.click(screen.getByRole('button', { name: /Kannada/i }));
    expect(screen.getByText('ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಮತ್ತು ಪ್ರವೇಶಸಾಧ್ಯತೆ')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Hindi/i }));
    expect(screen.getByText('सेटिंग्स और सुगम्यता')).toBeTruthy();
  });

  it('starts and stops assistance with track cleanup', async () => {
    const videoMock = createMockStream();
    const audioMock = createMockStream();
    const getUserMedia = vi.fn().mockImplementation(async (constraints: MediaStreamConstraints) => {
      return constraints.audio ? audioMock.stream : videoMock.stream;
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia } },
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Assistance' }));

    await waitFor(() => {
      expect(screen.getByText('Assistance Active — Camera Live')).toBeTruthy();
    });
    expect(audioMock.stop).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Stop Assistance' }));
    expect(videoMock.stop).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Assistance Standby — Camera Off')).toBeTruthy();
  });

  it('displays permission denied state when user denies camera access', async () => {
    const denied = new DOMException('Denied', 'NotAllowedError');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(denied) } },
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Assistance' }));

    await waitFor(() => {
      expect(screen.getAllByText('Permission Denied').length).toBeGreaterThan(0);
    });
  });
});
