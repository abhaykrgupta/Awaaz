import { getClientIp } from '../clientIp.js';

const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 30;
const requestsByIp = new Map();

function pruneOld(timestamps, now) {
  while (timestamps.length && now - timestamps[0] > WINDOW_MS) timestamps.shift();
}

// In-memory sliding-window limit on write routes, per Cloud Run instance. Resets on
// redeploy/restart — acceptable for abuse protection, not for strict quota enforcement.
export function writeRateLimiter(req, res, next) {
  if (req.method !== 'POST' && req.method !== 'PATCH') return next();

  const ip = getClientIp(req);
  const now = Date.now();
  const timestamps = requestsByIp.get(ip) ?? [];
  pruneOld(timestamps, now);

  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    console.warn(`[rate-limit] rejected ${req.method} ${req.path} from ${ip}`);
    return res.status(429).json({ error: 'Too many requests. Please try again in a minute.' });
  }

  timestamps.push(now);
  requestsByIp.set(ip, timestamps);
  next();
}
