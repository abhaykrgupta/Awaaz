import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createLiveSession } from './live/session.js';
import { router } from './routes/index.js';

const app = express();
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', router);

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', async (client) => {
  const send = (msg) => client.readyState === client.OPEN && client.send(JSON.stringify(msg));

  let live;
  client.on('message', (raw) => {
    const msg = JSON.parse(raw);
    if (msg.type === 'audio') live?.sendAudio(msg.data);
  });
  client.on('close', () => live?.close());

  try {
    live = await createLiveSession({ onEvent: send });
  } catch (err) {
    send({ type: 'error', message: err.message });
    client.close();
  }
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => console.log(`Awaaz server on :${PORT}`));
