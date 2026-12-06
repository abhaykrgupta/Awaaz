import { Modality } from '@google/genai';
import { createGenAIClient } from '../genaiClient.js';
import { buildSystemPrompt } from '../agent/prompt.js';
import { storeTools, cooTools } from '../agent/tools.js';
import { searchKnowledge } from '../kb/search.js';
import { stores, interactions, orderDrafts } from '../db/index.js';
import { createTicket } from '../tools/createTicket.js';
import { placeSupplyOrder } from '../tools/placeSupplyOrder.js';
import { getTicketStatus } from '../tools/getTicketStatus.js';
import { getOnboardingStatus, nudgeTeam } from '../tools/onboarding.js';
import { logOutcome } from '../tools/logOutcome.js';
import { requestHumanCallback } from '../tools/requestHumanCallback.js';
import { listTickets } from '../tools/listTickets.js';
import { getMetricsSummary } from '../tools/getMetricsSummary.js';
import { getCatalog } from '../tools/getCatalog.js';
import { updateOrderDraft } from '../tools/updateOrderDraft.js';
import { getOrderDraft } from '../tools/getOrderDraft.js';

const ai = createGenAIClient({ httpOptions: { apiVersion: 'v1beta' } });

// Summarizes anything left over from before this connection (an unplaced draft, recent
// interactions) so a fresh session continues naturally instead of asking the user to repeat
// themselves. Not read aloud by the model unless asked.
async function buildReconnectContext(storeId) {
  const [draft, allInteractions] = await Promise.all([orderDrafts.get(storeId), interactions.list()]);
  const recent = allInteractions
    .filter((i) => i.storeId === storeId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 3);

  const lines = [];
  if (draft.length) {
    lines.push(`Current order draft (not yet placed): ${draft.map((i) => `${i.qty}x ${i.name}`).join(', ')}.`);
  }
  if (recent.length) {
    lines.push(`Recent interactions: ${recent.map((i) => `[${i.outcome}] ${i.query}`).join('; ')}.`);
  }
  if (!lines.length) return '';

  return `Context from before this session (for continuity — don't read this out unless asked):\n${lines.join('\n')}`;
}

export async function createLiveSession({ onEvent, storeId, role }) {
  const isCoo = role === 'coo';
  const store = !isCoo && storeId ? await stores.get(storeId) : null;
  const reconnectContext = !isCoo && storeId ? await buildReconnectContext(storeId) : '';

  // Per-session fallback tracking: if search_knowledge was ever called but no outcome
  // (self_served/ticket/order/handoff/nudge) was logged by the time the session closes,
  // we log one 'unresolved' interaction as a safety net. Latencies accumulate per-interaction
  // and reset once consumed, so each logged interaction gets the average of its own turns.
  const sessionState = {
    hadSearch: false,
    loggedOutcome: false,
    lastSearchQuery: '',
    latencies: [],
    pendingUserTranscript: '',
    lastReadback: null,
  };

  function consumeLatency() {
    if (sessionState.latencies.length === 0) return null;
    const avg = sessionState.latencies.reduce((a, b) => a + b, 0) / sessionState.latencies.length;
    sessionState.latencies = [];
    return Math.round(avg);
  }

  const context = { storeId, consumeLatency };

  let session;
  session = await ai.live.connect({
    model: process.env.LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      // Pinned explicitly (rather than left to the model's default) so the voice never drifts
      // between sessions — buildSystemPrompt's gender instruction is written to match this voice.
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction: buildSystemPrompt({ role, store, reconnectContext }),
      tools: isCoo ? cooTools : storeTools,
    },
    callbacks: {
      onopen: () => onEvent({ type: 'ready' }),
      onmessage: (msg) => handleMessage(msg, session, onEvent, context, sessionState),
      onerror: (e) => onEvent({ type: 'error', message: e.message }),
      onclose: (e) => onEvent({ type: 'closed', reason: e.reason }),
    },
  });

  // Kicks the model into speaking first, per buildSystemPrompt's greeting instruction.
  // Sent as text (not audio), so it never shows up in inputAudioTranscription as a user bubble.
  // onopen already fired by the time connect() resolves, so `session` is safe to use here.
  session.sendClientContent({ turns: '[SESSION_START]', turnComplete: true });

  return {
    sendAudio: (base64) =>
      session.sendRealtimeInput({ audio: { data: base64, mimeType: 'audio/pcm;rate=16000' } }),
    recordLatency: (ms) => sessionState.latencies.push(ms),
    close: async () => {
      try {
        if (sessionState.hadSearch && !sessionState.loggedOutcome) {
          await interactions.log({
            storeId,
            query: sessionState.lastSearchQuery,
            language: null,
            outcome: 'unresolved',
            sources: [],
            latencyMs: consumeLatency(),
          });
        }
      } catch (err) {
        console.error('[session] fallback unresolved logging failed:', err.message);
      }
      session.close();
    },
  };
}

function handleMessage(msg, session, onEvent, context, sessionState) {
  const sc = msg.serverContent;
  if (sc) {
    if (sc.interrupted) onEvent({ type: 'interrupted' });
    if (sc.inputTranscription?.text) {
      onEvent({ type: 'user_text', text: sc.inputTranscription.text });
      // What the user (or an echo of the agent) has said since the agent's last turn ended —
      // this is what a confirmed=true call gets checked against. Reset at each turnComplete.
      sessionState.pendingUserTranscript = (sessionState.pendingUserTranscript ?? '') + sc.inputTranscription.text;
    }
    if (sc.outputTranscription?.text) onEvent({ type: 'agent_text', text: sc.outputTranscription.text });

    for (const part of sc.modelTurn?.parts ?? []) {
      if (part.inlineData?.data) onEvent({ type: 'audio', data: part.inlineData.data });
    }
    if (sc.turnComplete) {
      onEvent({ type: 'turn_complete' });
      sessionState.pendingUserTranscript = '';
    }
  }

  if (msg.toolCall) {
    handleToolCall(msg.toolCall, session, onEvent, context, sessionState).catch((err) => {
      console.error('[session] tool call handling failed:', err.message);
      onEvent({ type: 'error', message: 'Something went wrong handling that request.' });
    });
  }
}

async function handleToolCall(toolCall, session, onEvent, context, sessionState) {
  const functionResponses = await Promise.all(
    (toolCall.functionCalls ?? []).map((call) => runTool(call, onEvent, context, sessionState)),
  );
  session.sendToolResponse({ functionResponses });
}

// Each handler receives (args, context, sessionState, onEvent) and returns the tool's result
// object. runTool wraps that uniformly into the {id, name, response} shape Gemini expects.
const TOOL_HANDLERS = {
  search_knowledge: handleSearchKnowledge,
  create_ticket: handleCreateTicket,
  get_catalog: handleGetCatalog,
  update_order_draft: handleUpdateOrderDraft,
  get_order_draft: handleGetOrderDraft,
  place_supply_order: handlePlaceSupplyOrder,
  get_ticket_status: handleGetTicketStatus,
  log_outcome: handleLogOutcome,
  request_human_callback: handleRequestHumanCallback,
  get_onboarding_status: handleGetOnboardingStatus,
  nudge_team: handleNudgeTeam,
  list_tickets: handleListTickets,
  get_metrics_summary: handleGetMetricsSummary,
};

// Tools that follow the confirm-then-act pattern (call with confirmed unset for a readback,
// call again with confirmed=true to actually execute).
const CONFIRM_GATED_TOOLS = new Set(['create_ticket', 'place_supply_order', 'request_human_callback', 'nudge_team']);
const ECHO_CONFIRM_SIMILARITY_THRESHOLD = 0.7;

function normalizeForEcho(s) {
  return (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Containment of the (usually short) transcript within the readback — catches the mic
// picking up the agent's own TTS and the model mistaking that echo for a real "yes".
function isEchoOfReadback(transcript, readback) {
  const transcriptWords = normalizeForEcho(transcript).split(' ').filter(Boolean);
  if (transcriptWords.length === 0) return false;
  const readbackWords = new Set(normalizeForEcho(readback).split(' ').filter(Boolean));
  if (readbackWords.size === 0) return false;
  const overlap = transcriptWords.filter((w) => readbackWords.has(w)).length;
  return overlap / transcriptWords.length > ECHO_CONFIRM_SIMILARITY_THRESHOLD;
}

async function runTool(call, onEvent, context, sessionState) {
  onEvent({ type: 'tool_call', name: call.name, args: call.args });

  const handler = TOOL_HANDLERS[call.name];
  if (!handler) {
    return { id: call.id, name: call.name, response: { error: `Unknown tool: ${call.name}` } };
  }

  const args = call.args ?? {};

  if (
    args.confirmed === true &&
    CONFIRM_GATED_TOOLS.has(call.name) &&
    sessionState.lastReadback &&
    isEchoOfReadback(sessionState.pendingUserTranscript, sessionState.lastReadback)
  ) {
    const result = { status: 'needs_confirmation', readback: sessionState.lastReadback };
    return { id: call.id, name: call.name, response: { output: result } };
  }

  const result = await handler(args, context, sessionState, onEvent);
  if (CONFIRM_GATED_TOOLS.has(call.name)) {
    sessionState.lastReadback = result?.status === 'needs_confirmation' ? result.readback : null;
  }
  return { id: call.id, name: call.name, response: { output: result } };
}

async function handleSearchKnowledge(args, context, sessionState, onEvent) {
  sessionState.hadSearch = true;
  sessionState.lastSearchQuery = args.query ?? '';
  const results = await searchKnowledge(args.query ?? '');
  onEvent({ type: 'sources', items: results.map(({ title, page }) => ({ title, page })) });
  return results;
}

async function handleCreateTicket(args, context, sessionState, onEvent) {
  const result = await createTicket(args, context);
  if (result.status === 'created' || result.status === 'duplicate') sessionState.loggedOutcome = true;
  if (result.status === 'created') onEvent({ type: 'action', kind: 'ticket', data: result.ticket });
  return result;
}

async function handleGetCatalog(args) {
  return getCatalog(args);
}

async function handleUpdateOrderDraft(args, context, sessionState, onEvent) {
  const result = await updateOrderDraft(args, context);
  onEvent({ type: 'action', kind: 'orderDraft', data: result });
  return result;
}

async function handleGetOrderDraft(args, context, sessionState, onEvent) {
  const result = await getOrderDraft(args, context);
  onEvent({ type: 'action', kind: 'orderDraft', data: result });
  return result;
}

async function handlePlaceSupplyOrder(args, context, sessionState, onEvent) {
  const result = await placeSupplyOrder(args, context);
  if (result.status === 'created') {
    sessionState.loggedOutcome = true;
    onEvent({ type: 'action', kind: 'order', data: result.order });
  }
  return result;
}

async function handleGetTicketStatus(args, context, sessionState, onEvent) {
  const result = await getTicketStatus(args, context);
  onEvent({ type: 'action', kind: 'status', data: result.tickets });
  return result;
}

async function handleLogOutcome(args, context, sessionState) {
  const result = await logOutcome(args, context);
  if (result.status === 'logged') sessionState.loggedOutcome = true;
  return result;
}

async function handleRequestHumanCallback(args, context, sessionState, onEvent) {
  const result = await requestHumanCallback(args, context);
  if (result.status === 'created') {
    sessionState.loggedOutcome = true;
    onEvent({ type: 'action', kind: 'callback', data: result.ticket });
  }
  return result;
}

async function handleGetOnboardingStatus(args, context, sessionState, onEvent) {
  const result = await getOnboardingStatus(args);
  onEvent({ type: 'action', kind: 'onboarding', data: result });
  return result;
}

async function handleNudgeTeam(args, context, sessionState, onEvent) {
  const result = await nudgeTeam(args, context);
  if (result.status === 'sent') onEvent({ type: 'action', kind: 'nudge', data: result });
  return result;
}

async function handleListTickets(args, context, sessionState, onEvent) {
  const result = await listTickets(args);
  onEvent({ type: 'action', kind: 'ticketList', data: result });
  return result;
}

async function handleGetMetricsSummary(args, context, sessionState, onEvent) {
  const result = await getMetricsSummary();
  onEvent({ type: 'action', kind: 'metricsSummary', data: result });
  return result;
}
