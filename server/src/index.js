import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createLiveSession } from './live/session.js';
import { router } from './routes/index.js';
import { logTelegramConfig } from './notify/telegram.js';

const app = express();
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', router);

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', async (client, req) => {
  const send = (msg) => client.readyState === client.OPEN && client.send(JSON.stringify(msg));
  const params = new URL(req.url, 'http://localhost').searchParams;
  const storeId = params.get('storeId');
  const role = params.get('role');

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
  client.on('close', () => live?.close());

  try {
    live = await createLiveSession({ onEvent: send, storeId, role });
  } catch (err) {
    send({ type: 'error', message: err.message });
    client.close();
  }
});

logTelegramConfig();

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => console.log(`Awaaz server on :${PORT}`));
