import { describe, expect, it } from 'vitest';
import { DetectionEventAdapter } from '../services/speech/detectionEventAdapter';
import type { Detection, DetectionResult } from '../services/detection/detectionTypes';

const BOX = { x: 0.1, y: 0.1, width: 0.3, height: 0.3 };

function makeDetection(classId: number, label: string, confidence: number): Detection {
  return {
    id: `det-${classId}`,
    classId,
    label,
    confidence,
    box: BOX,
  };
}

function makeResult(detections: readonly Detection[], timestampMs = 1000): DetectionResult {
  return {
    frameId: 1,
    timestampMs,
    frameWidth: 640,
    frameHeight: 480,
    detections,
    inferenceTimeMs: 40,
    totalTimeMs: 50,
    modelId: 'yolox-nano-coco-onnx',
  };
}

describe('DetectionEventAdapter', () => {
  it('announces a newly detected object once and suppresses it while persistently visible', () => {
    const adapter = new DetectionEventAdapter({
      confidenceThreshold: 0.5,
      absenceResetFrames: 3,
      absenceResetMs: 2000,
      minGlobalIntervalMs: 1000,
      maxItemsPerMessage: 2,
    });

    const first = adapter.adapt(makeResult([makeDetection(63, 'laptop', 0.85)]), 'en', 1000);
    expect(first).toHaveLength(1);
    expect(first[0]?.text).toBe('laptop detected');

    // Same laptop remains visible across consecutive frames -> suppressed
    expect(adapter.adapt(makeResult([makeDetection(63, 'laptop', 0.88)]), 'en', 2000)).toEqual([]);
    expect(adapter.adapt(makeResult([makeDetection(63, 'laptop', 0.9)]), 'en', 5000)).toEqual([]);
  });

  it('groups multiple instances of the same COCO class and suppresses repeat frames', () => {
    const adapter = new DetectionEventAdapter({ confidenceThreshold: 0.5 });

    const first = adapter.adapt(
      makeResult([
        makeDetection(0, 'person', 0.8),
        { ...makeDetection(0, 'person', 0.9), id: 'det-0-second' },
      ]),
      'en',
      1000,
    );
    expect(first).toHaveLength(1);
    expect(first[0]?.text).toBe('2 person detected');

    // Persistent 2 persons remain suppressed
    expect(
      adapter.adapt(
        makeResult([
          makeDetection(0, 'person', 0.82),
          { ...makeDetection(0, 'person', 0.91), id: 'det-0-second' },
        ]),
        'en',
        1500,
      ),
    ).toEqual([]);
  });

  it('re-announces an object after it disappears and genuinely reappears', () => {
    const adapter = new DetectionEventAdapter({
      confidenceThreshold: 0.5,
      absenceResetFrames: 3,
      absenceResetMs: 2000,
      minGlobalIntervalMs: 500,
    });

    expect(adapter.adapt(makeResult([makeDetection(41, 'cup', 0.8)]), 'en', 1000)).toHaveLength(1);

    // Absent for 3 frames -> pruned from presence tracker
    expect(adapter.adapt(makeResult([]), 'en', 1200)).toEqual([]);
    expect(adapter.adapt(makeResult([]), 'en', 1400)).toEqual([]);
    expect(adapter.adapt(makeResult([]), 'en', 1600)).toEqual([]);

    // Reappears -> announced again
    const reappeared = adapter.adapt(makeResult([makeDetection(41, 'cup', 0.82)]), 'en', 1800);
    expect(reappeared).toHaveLength(1);
    expect(reappeared[0]?.text).toBe('cup detected');
  });

  it('groups simultaneous new objects concisely up to maxItemsPerMessage sorted by priority', () => {
    const adapter = new DetectionEventAdapter({
      confidenceThreshold: 0.5,
      maxItemsPerMessage: 2,
    });

    const announcements = adapter.adapt(
      makeResult([
        makeDetection(75, 'vase', 0.95), // low
        makeDetection(63, 'laptop', 0.85), // normal
        makeDetection(0, 'person', 0.75), // high
        makeDetection(41, 'cup', 0.3), // below threshold
      ]),
      'en',
      1000,
    );

    expect(announcements).toHaveLength(1);
    expect(announcements[0]?.priority).toBe('high');
    expect(announcements[0]?.text).toBe('person detected, laptop detected');

    // Remaining unannounced 'vase' can be emitted once global interval clears
    const later = adapter.adapt(
      makeResult([
        makeDetection(75, 'vase', 0.95),
        makeDetection(63, 'laptop', 0.85),
        makeDetection(0, 'person', 0.75),
      ]),
      'en',
      3000,
    );
    expect(later).toHaveLength(1);
    expect(later[0]?.text).toBe('vase detected');
  });

  it('throttles low-priority spam globally while letting high-priority events through', () => {
    const adapter = new DetectionEventAdapter({
      minGlobalIntervalMs: 3000,
      maxItemsPerMessage: 2,
    });

    expect(adapter.adapt(makeResult([makeDetection(75, 'vase', 0.8)]), 'en', 1000)).toHaveLength(1);

    // Another low-priority object within 3000ms is throttled
    expect(
      adapter.adapt(
        makeResult([makeDetection(75, 'vase', 0.8), makeDetection(73, 'book', 0.8)]),
        'en',
        1500,
      ),
    ).toEqual([]);

    // High-priority 'person' bypasses the low-priority throttle
    const urgent = adapter.adapt(
      makeResult([
        makeDetection(75, 'vase', 0.8),
        makeDetection(73, 'book', 0.8),
        makeDetection(0, 'person', 0.9),
      ]),
      'en',
      1600,
    );
    expect(urgent).toHaveLength(1);
    expect(urgent[0]?.priority).toBe('high');
    expect(urgent[0]?.text).toContain('person detected');
  });

  it('resets presence when language changes so objects can be announced in the new language', () => {
    const adapter = new DetectionEventAdapter();

    const en = adapter.adapt(makeResult([makeDetection(63, 'laptop', 0.9)]), 'en', 1000);
    expect(en[0]?.text).toBe('laptop detected');

    const hi = adapter.adapt(makeResult([makeDetection(63, 'laptop', 0.9)]), 'hi', 1200);
    expect(hi[0]?.text).toBe('लैपटॉप दिखा');
    expect(hi[0]?.locale).toBe('hi-IN');

    const kn = adapter.adapt(makeResult([makeDetection(63, 'laptop', 0.9)]), 'kn', 1400);
    expect(kn[0]?.text).toBe('ಲ್ಯಾಪ್‌ಟಾಪ್ ಕಾಣಿಸಿದೆ');
    expect(kn[0]?.locale).toBe('kn-IN');
  });
});
