import { useEffect, useRef, useState } from 'react';
import { connectSocket, disconnectSocket, sendAudioChunk } from '../lib/socket';
import { startMicCapture, createPlaybackQueue } from '../lib/audio';
import { createLatencyTracker } from '../lib/latency';
import { createConversationTracker } from '../lib/conversation';

const MAX_LOG_ENTRIES = 50;

export default function Store() {
  const [status, setStatus] = useState('disconnected');
  const [errorMessage, setErrorMessage] = useState('');
  const [micOn, setMicOn] = useState(false);
  const [messages, setMessages] = useState([]);
  const [latencyStats, setLatencyStats] = useState({ last: null, avg: null, count: 0 });
  const [debug, setDebug] = useState(false);
  const [log, setLog] = useState([]);

  const wsRef = useRef(null);
  const stopMicRef = useRef(null);
  const playbackRef = useRef(null);
  const conversationViewRef = useRef(null);

  const [conversation] = useState(() => createConversationTracker({ onChange: setMessages }));
  const [latencyTracker] = useState(() =>
    createLatencyTracker({
      onLatency: (ms) => {
        conversation.recordLatency(ms);
        setLatencyStats((prev) => {
          const count = prev.count + 1;
          const avg = (prev.avg ?? 0) * (prev.count / count) + ms / count;
          return { last: ms, avg, count };
        });
      },
    }),
  );

  useEffect(() => {
    const el = conversationViewRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const stopMic = () => {
    stopMicRef.current?.();
    stopMicRef.current = null;
    playbackRef.current?.close();
    playbackRef.current = null;
    setMicOn(false);
  };

  const startMic = async () => {
    if (stopMicRef.current) return;
    playbackRef.current = createPlaybackQueue();
    try {
      stopMicRef.current = await startMicCapture(({ data, rms }) => {
        sendAudioChunk(wsRef.current, data);
        latencyTracker.handleMicLevel(rms);
      });
      setMicOn(true);
    } catch (err) {
      setErrorMessage(`Microphone error: ${err.message}`);
    }
  };

  const handleStatusChange = (next, message = '') => {
    setStatus(next);
    setErrorMessage(message);
    if (next === 'ready') startMic();
    if (next === 'disconnected' || next === 'error') stopMic();
  };

  const handleMessage = (msg) => {
    if (msg.type !== 'audio') {
      setLog((prev) => [{ type: msg.type, time: new Date().toLocaleTimeString() }, ...prev].slice(0, MAX_LOG_ENTRIES));
    }

    if (msg.type === 'user_text') conversation.handleUserText(msg.text);
    if (msg.type === 'agent_text') conversation.handleAgentText(msg.text);
    if (msg.type === 'sources') conversation.recordSources(msg.items);
    if (msg.type === 'turn_complete') conversation.completeTurn();

    if (msg.type === 'audio') {
      latencyTracker.handleAgentAudioChunk();
      playbackRef.current?.enqueue(msg.data);
    }
    if (msg.type === 'interrupted') playbackRef.current?.clear();
  };

  const handleConnect = () => {
    wsRef.current = connectSocket({ onStatusChange: handleStatusChange, onMessage: handleMessage });
  };

  const handleDisconnect = () => {
    disconnectSocket(wsRef.current);
    wsRef.current = null;
  };

  const isConnected = status === 'connecting' || status === 'ready';

  return (
    <main className="store">
      <header className="store-header">
        <h1>Awaaz – Store</h1>
        <div className="latency-badge">
          {latencyStats.last === null
            ? 'latency: –'
            : `last ${formatSeconds(latencyStats.last)} · avg ${formatSeconds(latencyStats.avg)}`}
        </div>
      </header>

      <button className="mic-button" onClick={isConnected ? handleDisconnect : handleConnect}>
        {isConnected ? 'Stop' : 'Start talking'}
      </button>

      <p className="status-line">
        {status}
        {status === 'error' && errorMessage ? ` – ${errorMessage}` : ''}
        {micOn ? ' · mic: on' : ''}
      </p>

      <div className="conversation" ref={conversationViewRef}>
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.role}`}>
            <p>{m.text}</p>
            {m.role === 'agent' && m.latencyMs !== undefined && (
              <span className="bubble-latency">{formatSeconds(m.latencyMs)}</span>
            )}
            {m.role === 'agent' && m.sources?.length > 0 && (
              <div className="bubble-sources">
                {m.sources.map((s, i) => (
                  <span key={i} className="source-chip">
                    {s.title}
                    {s.page ? `, page ${s.page}` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <label className="debug-toggle">
        <input type="checkbox" checked={debug} onChange={(e) => setDebug(e.target.checked)} />
        Debug
      </label>

      {debug && (
        <ul className="debug-log">
          {log.map((entry, i) => (
            <li key={i}>
              [{entry.time}] {entry.type}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function formatSeconds(ms) {
  return `${(ms / 1000).toFixed(2)} s`;
}
