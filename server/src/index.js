import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createLiveSession } from './live/session.js';
import { tryAcquireSession, releaseSession } from './live/sessionLimiter.js';
import { getClientIp } from './clientIp.js';
import { router } from './routes/index.js';
import { writeRateLimiter } from './routes/rateLimiter.js';
import { logTelegramConfig } from './notify/telegram.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.join(__dirname, '..', '..', 'web', 'dist');

const BUSY_MESSAGES = {
  server_busy: 'Awaaz is busy right now — please try again in a minute.',
  ip_busy: 'You already have an active session. Please finish that one before starting another.',
  ip_rate_limited: 'Too many connection attempts from this network. Please try again later.',
};

const app = express();
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', writeRateLimiter, router);

// Production serving: the built React app (web/dist), with an SPA fallback so client-side
// routes like /dashboard work on a hard refresh. Never intercepts /api or /ws.
app.use(express.static(WEB_DIST));
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
  res.sendFile(path.join(WEB_DIST, 'index.html'));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', async (client, req) => {
  const send = (msg) => {
    if (client.readyState === client.OPEN) client.send(JSON.stringify(msg));
    // 'closed' means the Gemini Live session ended (naturally, on error, or because we force-
    // ended it for a limit) — the browser socket has no other reason to stay open past that.
    if (msg.type === 'closed') client.close();
  };
  const ip = getClientIp(req);
  const params = new URL(req.url, 'http://localhost').searchParams;
  const storeId = params.get('storeId');
  const role = params.get('role');

  const acquired = tryAcquireSession(ip);
  if (!acquired.ok) {
    console.warn(`[ws] rejected connection from ${ip}: ${acquired.reason}`);
    send({ type: 'notice', reason: acquired.reason, message: BUSY_MESSAGES[acquired.reason] });
    client.close();
    return;
  }

  let releasedSlot = false;
  const release = () => {
    if (releasedSlot) return;
    releasedSlot = true;
    releaseSession(ip);
  };

  let live;
  client.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (err) {
      console.error('[ws] received malformed message:', err.message);
      return;
    }
    if (msg.type === 'audio') live?.sendAudio(msg.data);
    if (msg.type === 'latency') live?.recordLatency(msg.ms);
  });
  client.on('close', () => {
    live?.close();
    release();
  });

  try {
    live = await createLiveSession({ onEvent: send, storeId, role });
  } catch (err) {
    send({ type: 'error', message: err.message });
    client.close();
    release();
  }
});

logTelegramConfig();

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => console.log(`Awaaz server on :${PORT}`));
