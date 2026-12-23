import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { cameraService } from '../services/camera/cameraService';
import { objectDetectionService } from '../services/detection/objectDetectionService';
import type { Detection } from '../services/detection/detectionTypes';
import { parseVoiceCommand } from '../services/speech/commandParser';
import { formatDirectionalAssistance } from '../services/speech/spatialSpeechFormatter';

function createMockMediaStream() {
  const stop = vi.fn();
  const track = {
    label: 'Mock Track',
    stop,
    onended: null as (() => void) | null,
  } as unknown as MediaStreamTrack;
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  return { stream, stop };
}

describe('Voice-First Camera Assistance Redesign', () => {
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

  it('parses natural road-assistance, directional, and text-reading commands in en, kn, and hi', () => {
    expect(parseVoiceCommand('Open the camera and assist me.', 'en').intent).toBe(
      'START_ASSISTANCE',
    );
    expect(parseVoiceCommand('Assist me with this road.', 'en').intent).toBe('ASSIST_ROAD');
    expect(parseVoiceCommand('What is on my left?', 'en').intent).toBe('DESCRIBE_LEFT');
    expect(parseVoiceCommand('What is on my right?', 'en').intent).toBe('DESCRIBE_RIGHT');
    expect(parseVoiceCommand('Is there an obstacle ahead?', 'en').intent).toBe(
      'CHECK_OBSTACLE_AHEAD',
    );
    expect(parseVoiceCommand('Read this text.', 'en').intent).toBe('READ_TEXT');
    expect(parseVoiceCommand('ಈ ರಸ್ತೆಯಲ್ಲಿ ಸಹಾಯ ಮಾಡಿ', 'kn').intent).toBe('ASSIST_ROAD');
    expect(parseVoiceCommand('मेरे दाईं ओर क्या है', 'hi').intent).toBe('DESCRIBE_RIGHT');
  });

  it('formats directional spatial guidance from actual coordinates without inventing distances', () => {
    const detections: Detection[] = [
      {
        id: 'det-right',
        classId: 0,
        label: 'person',
        confidence: 0.9,
        box: { x: 0.72, y: 0.2, width: 0.2, height: 0.6 },
      },
    ];

    const rightMsg = formatDirectionalAssistance(detections, 'en', {
      sectorFilter: 'right',
      cameraActive: true,
      detectionHealthy: true,
    });
    expect(rightMsg).toBe('A person is visible on your right.');
    expect(rightMsg).not.toMatch(/meter|metre|\bm\b|safe|clear/i);

    const uncertainMsg = formatDirectionalAssistance(detections, 'en', {
      cameraActive: true,
      detectionHealthy: false,
    });
    expect(uncertainMsg).toBe('I cannot confidently assess the path. Please stop and check.');
  });

  it('requests camera + mic once without duplicate camera streams and releases resources on Stop Assistance', async () => {
    const videoMock = createMockMediaStream();
    const audioMock = createMockMediaStream();
    const getUserMedia = vi.fn().mockImplementation(async (constraints: MediaStreamConstraints) => {
      if (constraints.audio) return audioMock.stream;
      return videoMock.stream;
    });

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia } },
    });

    vi.spyOn(objectDetectionService, 'initialize').mockImplementation(async () => {
      (objectDetectionService as unknown as { setState: (s: string, e: null) => void }).setState(
        'READY',
        null,
      );
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Assistance' }));

    await waitFor(() => {
      expect(screen.getByText('Assistance Active — Camera Live')).toBeTruthy();
      expect(screen.getByText('Mic Ready')).toBeTruthy();
    });

    const videoCalls = getUserMedia.mock.calls.filter((call) =>
      Boolean((call[0] as MediaStreamConstraints).video),
    );
    expect(videoCalls).toHaveLength(1);
    // Probe audio track is stopped immediately so no duplicate audio stream remains open
    expect(audioMock.stop).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Stop Assistance' }));
    expect(videoMock.stop).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Mic Off')).toBeTruthy();
  });

  it('never falsely marks mic active when microphone permission is denied and preserves camera/detection', async () => {
    const videoMock = createMockMediaStream();
    const denied = new DOMException('Denied', 'NotAllowedError');
    const getUserMedia = vi.fn().mockImplementation(async (constraints: MediaStreamConstraints) => {
      if (constraints.audio) throw denied;
      return videoMock.stream;
    });

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia } },
    });

    vi.spyOn(objectDetectionService, 'initialize').mockImplementation(async () => {
      (objectDetectionService as unknown as { setState: (s: string, e: null) => void }).setState(
        'READY',
        null,
      );
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Assistance' }));

    await waitFor(() => {
      expect(screen.getByText('Assistance Active — Camera Live')).toBeTruthy();
      expect(screen.getByText('Mic Denied')).toBeTruthy();
    });
    expect(screen.queryByText('Mic Ready')).toBeNull();
  });

  it('keeps Navigation as a separate tab without taking over Assist', () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, mediaDevices: { getUserMedia: vi.fn() } },
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Navigate' }));
    expect(screen.getByText('Route & GPS Navigation')).toBeTruthy();
    expect(screen.getByText('PLANNED — NOT IMPLEMENTED')).toBeTruthy();
  });
});
