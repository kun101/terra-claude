/** Runs `callback` when the main thread has nothing more urgent to do, such as answering a tap. */
export function whenIdle(callback) {
  // Safari has no requestIdleCallback.
  if (window.requestIdleCallback) requestIdleCallback(callback, { timeout: 300 });
  else setTimeout(callback);
}
