export function connectSocket({ storeId, role, onStatusChange, onMessage }) {
  const base = `${location.origin.replace(/^http/, 'ws')}/ws`;
  const params = new URLSearchParams();
  if (storeId) params.set('storeId', storeId);
  if (role) params.set('role', role);
  const query = params.toString();
  const ws = new WebSocket(query ? `${base}?${query}` : base);

  onStatusChange('connecting');

  ws.addEventListener('open', () => onStatusChange('connecting'));

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type === 'ready') onStatusChange('ready');
    if (msg.type === 'error') onStatusChange('error', msg.message);
    onMessage(msg);
  });

  ws.addEventListener('error', () => onStatusChange('error', 'WebSocket error'));

  ws.addEventListener('close', () => onStatusChange('disconnected'));

  return ws;
}

export function disconnectSocket(ws) {
  ws?.close();
}

export function sendAudioChunk(ws, base64) {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'audio', data: base64 }));
  }
}

export function sendLatency(ws, ms) {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'latency', ms }));
  }
}
