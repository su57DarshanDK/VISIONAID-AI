import { describe, expect, it } from 'vitest';
import { AnnouncementScheduler } from '../services/speech/announcementScheduler';
import type { AnnouncementRequest, SpeechPriority } from '../services/speech/speechTypes';

function makeRequest(
  key: string,
  priority: SpeechPriority,
  createdAtMs: number,
  text = key,
): AnnouncementRequest {
  return {
    id: `${key}-${createdAtMs}`,
    key,
    text,
    locale: 'en-IN',
    priority,
    createdAtMs,
  };
}

describe('AnnouncementScheduler', () => {
  it('suppresses duplicate keys while queued and during cooldown, then allows after cooldown', () => {
    const scheduler = new AnnouncementScheduler({ cooldownMs: 4000, maxQueueSize: 3 });

    expect(scheduler.enqueue(makeRequest('class:0', 'high', 1000))).toBe(true);
    // Duplicate while already queued
    expect(scheduler.enqueue(makeRequest('class:0', 'high', 1100))).toBe(false);

    const dequeued = scheduler.dequeueNext(1200);
    expect(dequeued?.key).toBe('class:0');

    // Suppressed during cooldown (1200 + 3999 < 5200)
    expect(scheduler.enqueue(makeRequest('class:0', 'high', 3000), 3000)).toBe(false);

    // Allowed after cooldown expires
    expect(scheduler.enqueue(makeRequest('class:0', 'high', 5500), 5500)).toBe(true);
  });

  it('orders announcements by priority and caps queue size', () => {
    const scheduler = new AnnouncementScheduler({ cooldownMs: 1000, maxQueueSize: 2 });

    expect(scheduler.enqueue(makeRequest('low-1', 'low', 100))).toBe(true);
    expect(scheduler.enqueue(makeRequest('normal-1', 'normal', 200))).toBe(true);
    expect(scheduler.enqueue(makeRequest('high-1', 'high', 300))).toBe(true);

    expect(scheduler.getQueueLength()).toBe(2);
    expect(scheduler.dequeueNext(400)?.key).toBe('high-1');
    expect(scheduler.dequeueNext(500)?.key).toBe('normal-1');
    expect(scheduler.dequeueNext(600)).toBeNull();
  });

  it('never evicts higher-priority items for a lower-priority item and returns false when evicted', () => {
    const scheduler = new AnnouncementScheduler({ cooldownMs: 1000, maxQueueSize: 2 });

    expect(scheduler.enqueue(makeRequest('high-1', 'high', 100))).toBe(true);
    expect(scheduler.enqueue(makeRequest('high-2', 'high', 200))).toBe(true);
    expect(scheduler.enqueue(makeRequest('low-1', 'low', 300))).toBe(false);

    expect(scheduler.getPending().map((item) => item.key)).toEqual(['high-1', 'high-2']);
  });

  it('clears queue and cooldown history on reset', () => {
    const scheduler = new AnnouncementScheduler({ cooldownMs: 5000 });
    scheduler.enqueue(makeRequest('class:56', 'normal', 1000));
    scheduler.dequeueNext(1000);
    expect(scheduler.enqueue(makeRequest('class:56', 'normal', 1500), 1500)).toBe(false);

    scheduler.reset();
    expect(scheduler.getQueueLength()).toBe(0);
    expect(scheduler.enqueue(makeRequest('class:56', 'normal', 1500), 1500)).toBe(true);
  });
});
