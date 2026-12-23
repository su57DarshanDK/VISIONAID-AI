import { describe, expect, it } from 'vitest';
import {
  formatDetectionAnnouncements,
  formatObjectPhrase,
  getDetectionPriority,
} from '../services/speech/announcementFormatter';
import type { Detection } from '../services/detection/detectionTypes';

const BOX = { x: 0.1, y: 0.1, width: 0.3, height: 0.3 };

describe('announcementFormatter', () => {
  it('formats neutral factual phrases in English, Kannada, and Hindi without distance or safety claims', () => {
    expect(formatObjectPhrase('person', 1, 'en')).toBe('person detected');
    expect(formatObjectPhrase('chair', 2, 'en')).toBe('2 chair detected');
    expect(formatObjectPhrase('person', 1, 'kn')).toBe('ವ್ಯಕ್ತಿ ಕಾಣಿಸಿದೆ');
    expect(formatObjectPhrase('laptop', 1, 'hi')).toBe('लैपटॉप दिखा');

    for (const lang of ['en', 'kn', 'hi'] as const) {
      const phrase = formatObjectPhrase('car', 1, lang).toLowerCase();
      expect(phrase).not.toMatch(/meter|safe|collision|walk/);
    }
  });

  it('assigns announcement salience priority correctly', () => {
    expect(getDetectionPriority('person')).toBe('high');
    expect(getDetectionPriority('car')).toBe('high');
    expect(getDetectionPriority('laptop')).toBe('normal');
    expect(getDetectionPriority('cup')).toBe('normal');
    expect(getDetectionPriority('vase')).toBe('low');
  });

  it('filters below threshold, groups same-class detections, and orders by priority then confidence', () => {
    const detections: Detection[] = [
      { id: '1', classId: 75, label: 'vase', confidence: 0.9, box: BOX },
      { id: '2', classId: 63, label: 'laptop', confidence: 0.85, box: BOX },
      { id: '3', classId: 0, label: 'person', confidence: 0.7, box: BOX },
      { id: '4', classId: 0, label: 'person', confidence: 0.8, box: BOX },
      { id: '5', classId: 41, label: 'cup', confidence: 0.3, box: BOX }, // filtered out
    ];

    const result = formatDetectionAnnouncements(detections, 'en', 0.5, 1000);
    expect(result).toHaveLength(3);
    expect(result.map((r) => [r.label, r.priority, r.locale, r.text])).toEqual([
      ['person', 'high', 'en-IN', '2 person detected'],
      ['laptop', 'normal', 'en-IN', 'laptop detected'],
      ['vase', 'low', 'en-IN', 'vase detected'],
    ]);
  });

  it('returns empty array when no detections meet threshold', () => {
    expect(formatDetectionAnnouncements([], 'en', 0.5, 1000)).toEqual([]);
  });
});
