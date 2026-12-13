const MAX_SESSIONS = Number(process.env.MAX_SESSIONS) || 5;
// Judges/testers are likely to share one office network, so the per-IP caps stay above 1.
const MAX_SESSIONS_PER_IP = 2;
const MAX_NEW_SESSIONS_PER_IP_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;

let activeTotal = 0;
const activeByIp = new Map();
const newSessionTimestampsByIp = new Map();

function pruneOld(timestamps) {
  const cutoff = Date.now() - HOUR_MS;
  while (timestamps.length && timestamps[0] < cutoff) timestamps.shift();
}

// Called once per incoming WebSocket connection, before a Gemini Live session is opened.
// Reserves a slot and returns {ok: true}, or {ok: false, reason} if a limit is already hit.
export function tryAcquireSession(ip) {
  if (activeTotal >= MAX_SESSIONS) return { ok: false, reason: 'server_busy' };
  if ((activeByIp.get(ip) ?? 0) >= MAX_SESSIONS_PER_IP) return { ok: false, reason: 'ip_busy' };

  const timestamps = newSessionTimestampsByIp.get(ip) ?? [];
  pruneOld(timestamps);
  if (timestamps.length >= MAX_NEW_SESSIONS_PER_IP_PER_HOUR) {
    newSessionTimestampsByIp.set(ip, timestamps);
    return { ok: false, reason: 'ip_rate_limited' };
  }

  timestamps.push(Date.now());
  newSessionTimestampsByIp.set(ip, timestamps);
  activeTotal += 1;
  activeByIp.set(ip, (activeByIp.get(ip) ?? 0) + 1);
  return { ok: true };
}

// Must be called exactly once per acquired slot, however the connection ends.
export function releaseSession(ip) {
  activeTotal = Math.max(0, activeTotal - 1);
  const remaining = (activeByIp.get(ip) ?? 1) - 1;
  if (remaining <= 0) activeByIp.delete(ip);
  else activeByIp.set(ip, remaining);
}
