import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { connectSocket, disconnectSocket, sendAudioChunk, sendLatency } from '../lib/socket';
import { startMicCapture, createPlaybackQueue } from '../lib/audio';
import { createLatencyTracker, BARGE_IN_RMS_THRESHOLD } from '../lib/latency';
import { createConversationTracker } from '../lib/conversation';
import { formatSeconds } from '../lib/format';
import RolePicker from '../components/RolePicker';
import StorePicker from '../components/StorePicker';
import MicButton from '../components/MicButton';
import ConversationView from '../components/ConversationView';
import DebugPanel from '../components/DebugPanel';

const MAX_LOG_ENTRIES = 50;
// Keeps the mic muted (below the barge-in threshold) for a short tail after agent audio
// stops, since speaker echo can still be bouncing around the room for a moment after.
const POST_AGENT_MUTE_MS = 800;

const EXAMPLE_PROMPTS = {
  store: ['Dryer mein E4 error aa raha hai', 'Detergent aur hangers order karna hai', 'Machine se dhuan aa raha hai'],
  coo: ['Store 460 ka status kya hai?', 'Kitne open tickets hain?', 'Self-serve rate kya hai?'],
};

// Phase shown near the mic button, derived from existing signals: socket status, whether
// the mic currently hears speech, whether we're waiting on the agent's first audio chunk
// (thinking), and whether agent audio is currently playing (speaking).
function micPhase({ status, agentSpeaking, thinking, micSpeaking }) {
  if (status === 'error') return { label: 'Error', dot: 'status-dot--red' };
  if (status === 'disconnected') return { label: 'Tap mic to start', dot: 'status-dot--grey' };
  if (status === 'connecting') return { label: 'Connecting…', dot: 'status-dot--grey' };
  if (agentSpeaking) return { label: 'Speaking', dot: 'status-dot--teal status-dot--pulse' };
  if (thinking) return { label: 'Thinking…', dot: 'status-dot--amber' };
  if (micSpeaking) return { label: 'Hearing you…', dot: 'status-dot--teal status-dot--pulse' };
  return { label: 'Listening', dot: 'status-dot--teal' };
}

export default function Store() {
  const [status, setStatus] = useState('disconnected');
  const [errorMessage, setErrorMessage] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [latencyStats, setLatencyStats] = useState({ last: null, avg: null, count: 0 });
  const [micSpeaking, setMicSpeaking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [agentSpeaking, setAgentSpeaking] = useState(false);
  const [debug, setDebug] = useState(false);
  const [log, setLog] = useState([]);
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState('');
  const [role, setRole] = useState('store');
  const [leaveTarget, setLeaveTarget] = useState(null);

  const isConnected = status === 'connecting' || status === 'ready';
  const navigate = useNavigate();
  const wsRef = useRef(null);
  const stopMicRef = useRef(null);
  const playbackRef = useRef(null);
  const conversationViewRef = useRef(null);
  const ringRef = useRef(null);
  const agentSpeakingRef = useRef(false);
  const agentSpeechEndedAtRef = useRef(null);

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
      onSpeakingChange: (speaking) => {
        setMicSpeaking(speaking);
        if (speaking) conversation.startUserPlaceholder();
      },
      onThinkingChange: setThinking,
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

  // Navigating to another route (e.g. Dashboard) unmounts this component without ever
  // firing the WebSocket's own 'close' handler — without this, an active session (socket,
  // mic stream, audio context) would keep running in the background, invisible, until it
  // hits its own server-side time/silence limit.
  useEffect(() => {
    return () => {
      disconnectSocket(wsRef.current);
      stopMic();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While a call is active, intercept in-app navigation (the NavBar's links are plain <a>
  // tags) so leaving /store doesn't silently drop the call — show the leave-call modal
  // instead. Only attached while connected, so navigation is untouched the rest of the time.
  useEffect(() => {
    if (!isConnected) return;

    const handleClick = (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

      const link = event.target.closest('a');
      if (!link || (link.target && link.target !== '_self')) return;

      const href = link.getAttribute('href');
      if (!href || !href.startsWith('/') || href === location.pathname) return;

      event.preventDefault();
      setLeaveTarget(href);
    };

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, [isConnected]);

  // Native browser dialog for refresh/close/back — a custom modal can't be shown for these.
  useEffect(() => {
    if (!isConnected) return;

    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isConnected]);

  const stopMic = () => {
    stopMicRef.current?.();
    stopMicRef.current = null;
    playbackRef.current?.close();
    playbackRef.current = null;
    setMicSpeaking(false);
    setThinking(false);
    setAgentSpeaking(false);
    agentSpeakingRef.current = false;
    agentSpeechEndedAtRef.current = null;
    ringRef.current?.style.setProperty('--level', '0');
  };

  const startMic = async () => {
    if (stopMicRef.current) return;
    playbackRef.current = createPlaybackQueue({
      onActivityChange: (active) => {
        agentSpeakingRef.current = active;
        if (!active) agentSpeechEndedAtRef.current = performance.now();
        setAgentSpeaking(active);
      },
    });
    try {
      stopMicRef.current = await startMicCapture(({ data, rms }) => {
        const withinMuteWindow =
          agentSpeakingRef.current ||
          (agentSpeechEndedAtRef.current !== null &&
            performance.now() - agentSpeechEndedAtRef.current < POST_AGENT_MUTE_MS);

        // Echo off laptop speakers sits below the barge-in bar — don't even forward that
        // audio to the server, so Gemini never gets a chance to "hear" its own voice.
        if (!withinMuteWindow || rms >= BARGE_IN_RMS_THRESHOLD) {
          sendAudioChunk(wsRef.current, data);
        }

        // Same mute window (not just "is audio playing right now") also raises the bar for
        // the placeholder/"Hearing you" detection below, so the post-speech echo tail can't
        // trigger it either.
        latencyTracker.handleMicLevel(rms, { agentSpeaking: withinMuteWindow });
        ringRef.current?.style.setProperty('--level', String(Math.min(1, rms * 8)));
      });
    } catch (err) {
      setErrorMessage(`Microphone error: ${err.message}`);
    }
  };

  const handleStatusChange = (next, message = '') => {
    setStatus(next);
    setErrorMessage(message);
    if (next === 'ready') {
      latencyTracker.skipNextLatency();
      startMic();
    }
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
    if (msg.type === 'notice') setNoticeMessage(msg.message);

    if (msg.type === 'audio') {
      latencyTracker.handleAgentAudioChunk();
      playbackRef.current?.enqueue(msg.data);
    }
    if (msg.type === 'interrupted') playbackRef.current?.clear();
  };

  const handleConnect = () => {
    setNoticeMessage('');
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

  const openTargetInNewTab = () => {
    window.open(leaveTarget, '_blank', 'noopener');
    setLeaveTarget(null);
  };

  const endCallAndGo = () => {
    const target = leaveTarget;
    setLeaveTarget(null);
    handleDisconnect();
    navigate(target);
  };

  const stayHere = () => setLeaveTarget(null);

  const phase = micPhase({ status, agentSpeaking, thinking, micSpeaking });

  return (
    <main className="store-page">
      <div className="store-layout">
        <aside className="store-panel">
          <h1 className="section-heading">Store assistant</h1>

          <RolePicker role={role} disabled={isConnected} onChange={setRole} />

          {role === 'store' && (
            <StorePicker stores={stores} storeId={storeId} disabled={isConnected} onChange={setStoreId} />
          )}

          <MicButton isConnected={isConnected} onClick={isConnected ? handleDisconnect : handleConnect} ringRef={ringRef} />

          <p className="status-line">
            <span className={`status-dot ${phase.dot}`} />
            {phase.label}
            {status === 'error' && errorMessage ? ` – ${errorMessage}` : ''}
          </p>

          {noticeMessage && <p className="notice-banner">{noticeMessage}</p>}

          {latencyStats.last !== null && (
            <span
              className="latency-chip"
              title="Measured from detected end of speech (mic volume drop) to the first audio chunk of the reply — a browser-side estimate, not a server round-trip time."
            >
              Latency {formatSeconds(latencyStats.last)} · avg {formatSeconds(latencyStats.avg)}
            </span>
          )}

          {!isConnected && messages.length === 0 && (
            <div className="how-to-use">
              <p className="how-to-use-label">How to use</p>
              <ul className="how-to-use-list">
                <li className="how-to-use-item">Use headphones for the best experience and allow mic access.</li>
                <li className="how-to-use-item">Tap the mic once — then just talk naturally. Tap again to end.</li>
                <li className="how-to-use-item">You can interrupt Awaaz anytime by speaking.</li>
                <li className="how-to-use-item">Actions (tickets, orders) happen only after you say "haan" / "yes".</li>
                <li className="how-to-use-item">Watch tickets appear live on the Dashboard (open it in a new tab).</li>
              </ul>

              <p className="try-saying-label">Try saying:</p>
              <ul className="try-saying-list">
                {EXAMPLE_PROMPTS[role].map((example) => (
                  <li key={example} className="try-saying-item">
                    {example}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        <section className="conversation-panel">
          <ConversationView messages={messages} containerRef={conversationViewRef} />
          <DebugPanel debug={debug} onToggle={setDebug} log={log} />
        </section>
      </div>

      {leaveTarget && (
        <div className="modal-overlay" role="presentation" onClick={stayHere}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-call-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="leave-call-title" className="modal-title">
              A call is in progress
            </h2>
            <p className="modal-text">Leaving this page will end the call.</p>
            <div className="modal-actions">
              <button type="button" className="small-button modal-button" onClick={openTargetInNewTab}>
                Open dashboard in new tab
              </button>
              <button type="button" className="small-button modal-button modal-button--danger" onClick={endCallAndGo}>
                End call &amp; go
              </button>
              <button type="button" className="small-button modal-button modal-button--primary" onClick={stayHere}>
                Stay here
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
