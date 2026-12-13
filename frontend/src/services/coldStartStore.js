const COLD_START_DELAY_MS = 3000;

let pendingCount = 0;
let isWakingUp = false;
let nextRequestId = 1;
const timers = new Map();
const listeners = new Set();

const notify = () => {
  listeners.forEach((listener) => listener(isWakingUp));
};

export const startPendingRequest = () => {
  const requestId = nextRequestId++;
  pendingCount += 1;

  const timerId = setTimeout(() => {
    timers.delete(requestId);
    if (pendingCount > 0 && !isWakingUp) {
      isWakingUp = true;
      notify();
    }
  }, COLD_START_DELAY_MS);

  timers.set(requestId, timerId);
  return requestId;
};

export const endPendingRequest = (requestId) => {
  if (requestId != null && timers.has(requestId)) {
    clearTimeout(timers.get(requestId));
    timers.delete(requestId);
  }

  pendingCount = Math.max(0, pendingCount - 1);

  if (pendingCount === 0) {
    timers.forEach((timerId) => clearTimeout(timerId));
    timers.clear();
    if (isWakingUp) {
      isWakingUp = false;
      notify();
    }
  }
};

export const subscribeColdStart = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getColdStartState = () => isWakingUp;
