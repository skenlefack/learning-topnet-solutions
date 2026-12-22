// ============================================================================
// Topnet Solutions Academy — Unit Tests: kafkajs idle CPU fix
// ============================================================================
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'module';
import {
  applyRequestQueueFix,
  guardScheduleCheck,
} from '../../../packages/shared/src/kafka/request-queue-fix';

const require = createRequire(import.meta.url);

describe('kafkajs request queue fix', () => {
  afterEach(() => vi.useRealTimers());

  it('skips the check when no request is pending', () => {
    const original = vi.fn();
    guardScheduleCheck(original).call({ pending: [] });
    expect(original).not.toHaveBeenCalled();
  });

  it('keeps the check when a request is waiting', () => {
    const original = vi.fn();
    const queue = { pending: [{}] };
    guardScheduleCheck(original).call(queue);
    expect(original).toHaveBeenCalledOnce();
    expect(original.mock.instances[0]).toBe(queue);
  });

  it('patches the real kafkajs queue so an idle queue arms no timer', () => {
    expect(applyRequestQueueFix()).toBe(true);
    expect(applyRequestQueueFix()).toBe(true); // idempotent

    vi.useFakeTimers();
    const RequestQueue = require('kafkajs/src/network/requestQueue');
    const idle = { pending: [], throttledUntil: -1, throttleCheckTimeoutId: null };
    RequestQueue.prototype.scheduleCheckPendingRequests.call(idle);
    expect(idle.throttleCheckTimeoutId).toBeNull();
    expect(vi.getTimerCount()).toBe(0);

    const waiting = { pending: [{}], throttledUntil: -1, throttleCheckTimeoutId: null };
    RequestQueue.prototype.scheduleCheckPendingRequests.call(waiting);
    expect(waiting.throttleCheckTimeoutId).not.toBeNull();
    expect(vi.getTimerCount()).toBe(1);
  });
});
