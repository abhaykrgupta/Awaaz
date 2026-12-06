// Gemini Live sometimes ends a turn mid-thought and continues in a technically-separate
// turn right after (e.g. filler before a tool call, then the real result) — when that
// happens with no user speech in between, it reads as one reply split into two bubbles.
// Merging agent turns that start within this window glues them back into one bubble.
const AGENT_MERGE_WINDOW_MS = 1500;

// How long a placeholder "..." user bubble (shown the instant speech is detected, before
// the real transcript arrives) is allowed to sit empty before it's dropped as a false alarm.
const PLACEHOLDER_TIMEOUT_MS = 4000;

// On laptop speakers (no headphones), the mic can pick up the agent's own voice back off the
// room, and Gemini's inputAudioTranscription dutifully transcribes it as if the user said it.
// We treat a user_text bubble as that kind of echo — and drop it — if most of its words showed
// up in what the agent itself said in the last ECHO_WINDOW_MS.
const ECHO_WINDOW_MS = 10_000;
const ECHO_SIMILARITY_THRESHOLD = 0.7;

function normalizeForEcho(s) {
  return (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Containment, not symmetric similarity: what fraction of the (usually short) user text's
// words also appear in the agent's recent text — a partial echo should still count as a match.
function echoSimilarity(userText, agentText) {
  const userWords = normalizeForEcho(userText).split(' ').filter(Boolean);
  if (userWords.length === 0) return 0;
  const agentWords = new Set(normalizeForEcho(agentText).split(' ').filter(Boolean));
  if (agentWords.size === 0) return 0;
  const overlap = userWords.filter((w) => agentWords.has(w)).length;
  return overlap / userWords.length;
}

export function createConversationTracker({ onChange }) {
  let messages = [];
  let currentUserId = null;
  let currentUserSuppressed = false;
  let currentAgentId = null;
  let placeholderTimeout = null;
  let agentTextLog = [];
  let nextId = 1;

  let lastAgentId = null;
  let lastAgentCompleteAt = null;
  let userSpokeSinceAgentComplete = false;

  function notify() {
    onChange(messages);
  }

  function noteAgentText(text) {
    const now = Date.now();
    agentTextLog = [...agentTextLog.filter((e) => now - e.at < ECHO_WINDOW_MS), { text, at: now }];
  }

  function recentAgentText() {
    const now = Date.now();
    agentTextLog = agentTextLog.filter((e) => now - e.at < ECHO_WINDOW_MS);
    return agentTextLog.map((e) => e.text).join(' ');
  }

  function getOrCreateAgentId() {
    if (currentAgentId !== null) return currentAgentId;

    const canMerge =
      lastAgentId !== null &&
      lastAgentCompleteAt !== null &&
      !userSpokeSinceAgentComplete &&
      Date.now() - lastAgentCompleteAt < AGENT_MERGE_WINDOW_MS;

    if (canMerge) {
      currentAgentId = lastAgentId;
    } else {
      currentAgentId = nextId++;
      messages = [...messages, { id: currentAgentId, role: 'agent', text: '' }];
    }
    return currentAgentId;
  }

  // Shows a "..." user bubble the instant speech is detected, before transcription has
  // caught up. handleUserText below fills it in with the real words once they arrive; if
  // none arrive in time (false alarm from noise), it's dropped.
  function startUserPlaceholder() {
    if (currentUserId !== null) return;
    currentUserId = nextId++;
    currentUserSuppressed = false;
    const id = currentUserId;
    messages = [...messages, { id, role: 'user', text: '', placeholder: true }];
    notify();

    clearTimeout(placeholderTimeout);
    placeholderTimeout = setTimeout(() => {
      const stillEmpty = messages.find((m) => m.id === id && m.placeholder && m.text === '');
      if (!stillEmpty) return;
      messages = messages.filter((m) => m.id !== id);
      if (currentUserId === id) currentUserId = null;
      notify();
    }, PLACEHOLDER_TIMEOUT_MS);
  }

  function handleUserText(text) {
    userSpokeSinceAgentComplete = true;
    clearTimeout(placeholderTimeout);
    if (currentUserId === null) {
      currentUserId = nextId++;
      currentUserSuppressed = false;
      messages = [...messages, { id: currentUserId, role: 'user', text: '' }];
    }

    // Already identified as an echo of the agent's own voice this turn — stay dropped,
    // don't let later chunks of the same utterance resurrect the bubble.
    if (currentUserSuppressed) return;

    messages = messages.map((m) =>
      m.id === currentUserId ? { ...m, text: m.text + text, placeholder: false } : m,
    );

    const msg = messages.find((m) => m.id === currentUserId);
    if (msg && echoSimilarity(msg.text, recentAgentText()) > ECHO_SIMILARITY_THRESHOLD) {
      currentUserSuppressed = true;
      messages = messages.filter((m) => m.id !== currentUserId);
    }

    notify();
  }

  function handleAgentText(text) {
    noteAgentText(text);
    const id = getOrCreateAgentId();
    messages = messages.map((m) => (m.id === id ? { ...m, text: m.text + text } : m));
    notify();
  }

  function patchAgentMessage(patch) {
    const id = getOrCreateAgentId();
    messages = messages.map((m) => (m.id === id ? { ...m, ...patch } : m));
    notify();
  }

  function recordLatency(latencyMs) {
    // First-writer-wins: a merged continuation keeps the earlier bubble's latency.
    const id = getOrCreateAgentId();
    messages = messages.map((m) => (m.id === id && m.latencyMs == null ? { ...m, latencyMs } : m));
    notify();
  }

  function recordSources(items) {
    patchAgentMessage({ sources: items });
  }

  function recordAction(action) {
    const id = getOrCreateAgentId();
    messages = messages.map((m) => (m.id === id ? { ...m, actions: [...(m.actions ?? []), action] } : m));
    notify();
  }

  function completeTurn() {
    if (currentAgentId !== null) {
      lastAgentId = currentAgentId;
      lastAgentCompleteAt = Date.now();
      userSpokeSinceAgentComplete = false;
    }
    currentUserId = null;
    currentUserSuppressed = false;
    currentAgentId = null;
  }

  return {
    startUserPlaceholder,
    handleUserText,
    handleAgentText,
    recordLatency,
    recordSources,
    recordAction,
    completeTurn,
  };
}
