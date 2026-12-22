// ============================================================================
// kafkajs 2.2.4 idle CPU fix
// kafkajs 2.2.4 (last release, no longer maintained) re-arms a 1 ms timer forever
// once its request queue is empty: throttledUntil - now is negative, so the
// "check pending requests" timeout fires every millisecond and schedules itself
// again. Measured in prod: ~800 wake-ups/s and ~6 % of a core per idle service.
// A check is only useful when a request is waiting: push() schedules one and a
// completed request runs one, so an empty queue needs no timer.
// ============================================================================

interface RequestQueueLike {
  pending: unknown[];
}

type Schedule = (this: RequestQueueLike) => void;

export function guardScheduleCheck(original: Schedule): Schedule {
  return function scheduleCheckPendingRequests(this: RequestQueueLike) {
    if (this.pending.length === 0) return;
    original.call(this);
  };
}

/** Patches kafkajs once; does nothing if its internals are not the expected ones */
export function applyRequestQueueFix(): boolean {
  let RequestQueue: { prototype: { scheduleCheckPendingRequests?: Schedule; __idleFix?: boolean } };
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    RequestQueue = require('kafkajs/src/network/requestQueue');
  } catch {
    return false;
  }
  const proto = RequestQueue?.prototype;
  if (!proto || typeof proto.scheduleCheckPendingRequests !== 'function') return false;
  if (!proto.__idleFix) {
    proto.scheduleCheckPendingRequests = guardScheduleCheck(proto.scheduleCheckPendingRequests);
    proto.__idleFix = true;
  }
  return true;
}
