import { useEffect, useRef, useState } from 'react';
import { connectSocket, disconnectSocket, sendAudioChunk, sendLatency } from '../lib/socket';
import { startMicCapture, createPlaybackQueue } from '../lib/audio';
import { createLatencyTracker } from '../lib/latency';
import { createConversationTracker } from '../lib/conversation';
import { formatSeconds } from '../lib/format';
import RolePicker from '../components/RolePicker';
import StorePicker from '../components/StorePicker';
import MicButton from '../components/MicButton';
import ConversationView from '../components/ConversationView';
import DebugPanel from '../components/DebugPanel';

const MAX_LOG_ENTRIES = 50;

export default function Store() {
  const [status, setStatus] = useState('disconnected');
  const [errorMessage, setErrorMessage] = useState('');
  const [micOn, setMicOn] = useState(false);
  const [messages, setMessages] = useState([]);
  const [latencyStats, setLatencyStats] = useState({ last: null, avg: null, count: 0 });
  const [debug, setDebug] = useState(false);
  const [log, setLog] = useState([]);
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState('');
  const [role, setRole] = useState('store');

  const wsRef = useRef(null);
  const stopMicRef = useRef(null);
  const playbackRef = useRef(null);
  const conversationViewRef = useRef(null);

  const [conversation] = useState(() => createConversationTracker({ onChange: setMessages }));
  const [latencyTracker] = useState(() =>
    createLatencyTracker({
      onLatency: (ms) => {
        conversation.recordLatency(ms);
        sendLatency(wsRef.current, ms);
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

  useEffect(() => {
    fetch('/api/stores')
      .then((res) => res.json())
      .then((list) => {
        setStores(list);
        if (list.length > 0) setStoreId(list[0].storeId);
      });
  }, []);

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
    if (msg.type === 'action') conversation.recordAction({ kind: msg.kind, data: msg.data });
    if (msg.type === 'turn_complete') conversation.completeTurn();

    if (msg.type === 'audio') {
      latencyTracker.handleAgentAudioChunk();
      playbackRef.current?.enqueue(msg.data);
    }
    if (msg.type === 'interrupted') playbackRef.current?.clear();
  };

  const handleConnect = () => {
    wsRef.current = connectSocket({
      storeId: role === 'store' ? storeId : undefined,
      role,
      onStatusChange: handleStatusChange,
      onMessage: handleMessage,
    });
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

      <RolePicker role={role} disabled={isConnected} onChange={setRole} />

      {role === 'store' && (
        <StorePicker stores={stores} storeId={storeId} disabled={isConnected} onChange={setStoreId} />
      )}

      <MicButton isConnected={isConnected} onClick={isConnected ? handleDisconnect : handleConnect} />

      <p className="status-line">
        {status}
        {status === 'error' && errorMessage ? ` – ${errorMessage}` : ''}
        {micOn ? ' · mic: on' : ''}
      </p>

      <ConversationView messages={messages} containerRef={conversationViewRef} />

      <DebugPanel debug={debug} onToggle={setDebug} log={log} />
    </main>
  );
}
