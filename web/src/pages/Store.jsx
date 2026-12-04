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

      <select className="store-select" value={role} disabled={isConnected} onChange={(e) => setRole(e.target.value)}>
        <option value="store">Store staff</option>
        <option value="coo">COO</option>
      </select>

      {role === 'store' && (
        <select
          className="store-select"
          value={storeId}
          disabled={isConnected}
          onChange={(e) => setStoreId(e.target.value)}
        >
          {stores.map((s) => (
            <option key={s.storeId} value={s.storeId}>
              {s.name} — {s.city} (ID {s.storeId})
            </option>
          ))}
        </select>
      )}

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
            {m.role === 'agent' && m.actions?.length > 0 && (
              <div className="bubble-actions">
                {m.actions.map((a, i) => (
                  <div key={i} className="action-card">
                    {formatAction(a)}
                  </div>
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

function formatAction({ kind, data }) {
  if (kind === 'ticket') {
    return `Ticket ${data.ticketId} · ${capitalize(data.team)} · ${data.priority} · ${data.status}`;
  }
  if (kind === 'order') {
    return `Order ${data.orderId} · ${data.items.length} item${data.items.length === 1 ? '' : 's'}`;
  }
  if (kind === 'status') {
    if (!data.length) return 'No open tickets';
    return `${data.length} open ticket${data.length === 1 ? '' : 's'}: ${data.map((t) => t.ticketId).join(', ')}`;
  }
  if (kind === 'onboarding') {
    if (data.status === 'not_found') {
      const known = data.knownStoreIds?.length ? ` Known store IDs: ${data.knownStoreIds.join(', ')}.` : '';
      return `Store ${data.storeId} not found in onboarding tracker.${known}`;
    }
    if (data.status === 'error') return `Onboarding status unavailable: ${data.reason}`;
    if (data.stores) {
      if (!data.stores.length) return 'No stores with a pending onboarding step';
      return data.stores.map(formatOnboardingSummary).join(' · ');
    }
    if (!data.blockingStep) return `${data.storeName || data.storeId}: onboarding complete`;

    const headline = formatOnboardingSummary(data);
    const pendingList = [...(data.inProgress ?? []), ...(data.pending ?? [])];
    if (!pendingList.length) return headline;
    return `${headline}\nPending: ${pendingList.map(formatStepEntry).join(', ')}`;
  }
  if (kind === 'nudge') {
    return `Nudge sent to ${data.ownerTeam ? capitalize(data.ownerTeam) : 'team'}`;
  }
  return kind;
}

// Only includes parts that actually have a value, so a partially-filled record never
// renders "undefined" or "null" text.
function formatOnboardingSummary(s) {
  const parts = [s.storeName || s.storeId];
  if (s.blockingStep) parts.push(`blocking: '${s.blockingStep}'`);
  if (s.ownerTeam) parts.push(capitalize(s.ownerTeam));
  if (s.daysPending != null) parts.push(`${s.daysPending}d pending`);
  return parts.join(' · ');
}

function formatStepEntry(e) {
  const bits = [e.ownerTeam ? capitalize(e.ownerTeam) : null, e.daysPending != null ? `${e.daysPending}d` : null].filter(
    Boolean,
  );
  return bits.length ? `${e.step} (${bits.join(', ')})` : e.step;
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
