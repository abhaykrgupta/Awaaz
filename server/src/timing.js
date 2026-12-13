// Temporary diagnostic logging for the "feels slower" / barge-in investigation. Gated behind
// DEBUG_TIMING=true so it costs nothing and prints nothing when unset. Safe to delete once the
// investigation is done.
export const TIMING_ENABLED = process.env.DEBUG_TIMING === 'true';

export function timingLog(...args) {
  if (TIMING_ENABLED) console.log('[timing]', ...args);
}
