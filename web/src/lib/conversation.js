export function createConversationTracker({ onChange }) {
  let messages = [];
  let currentUserId = null;
  let currentAgentId = null;
  let nextId = 1;

  function notify() {
    onChange(messages);
  }

  function append(role, text) {
    let id = role === 'user' ? currentUserId : currentAgentId;
    if (id === null) {
      id = nextId++;
      messages = [...messages, { id, role, text: '' }];
      if (role === 'user') currentUserId = id;
      else currentAgentId = id;
    }
    messages = messages.map((m) => (m.id === id ? { ...m, text: m.text + text } : m));
    notify();
  }

  function handleUserText(text) {
    append('user', text);
  }

  function handleAgentText(text) {
    append('agent', text);
  }

  function patchAgentMessage(patch) {
    if (currentAgentId === null) {
      currentAgentId = nextId++;
      messages = [...messages, { id: currentAgentId, role: 'agent', text: '', ...patch }];
    } else {
      messages = messages.map((m) => (m.id === currentAgentId ? { ...m, ...patch } : m));
    }
    notify();
  }

  function recordLatency(latencyMs) {
    patchAgentMessage({ latencyMs });
  }

  function recordSources(items) {
    patchAgentMessage({ sources: items });
  }

  function recordAction(action) {
    if (currentAgentId === null) {
      currentAgentId = nextId++;
      messages = [...messages, { id: currentAgentId, role: 'agent', text: '', actions: [action] }];
    } else {
      messages = messages.map((m) =>
        m.id === currentAgentId ? { ...m, actions: [...(m.actions ?? []), action] } : m,
      );
    }
    notify();
  }

  function completeTurn() {
    currentUserId = null;
    currentAgentId = null;
  }

  return { handleUserText, handleAgentText, recordLatency, recordSources, recordAction, completeTurn };
}
