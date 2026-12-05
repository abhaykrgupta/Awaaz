import { GoogleGenAI, Modality } from '@google/genai';
import { buildSystemPrompt } from '../agent/prompt.js';
import { storeTools, cooTools } from '../agent/tools.js';
import { searchKnowledge } from '../kb/search.js';
import { stores, interactions } from '../db/index.js';
import { createTicket } from '../tools/createTicket.js';
import { placeSupplyOrder } from '../tools/placeSupplyOrder.js';
import { getTicketStatus } from '../tools/getTicketStatus.js';
import { getOnboardingStatus, nudgeTeam } from '../tools/onboarding.js';
import { logOutcome } from '../tools/logOutcome.js';
import { requestHumanCallback } from '../tools/requestHumanCallback.js';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { apiVersion: 'v1beta' },
});

export async function createLiveSession({ onEvent, storeId, role }) {
  const isCoo = role === 'coo';
  const store = !isCoo && storeId ? await stores.get(storeId) : null;

  // Per-session fallback tracking: if search_knowledge was ever called but no outcome
  // (self_served/ticket/order/handoff/nudge) was logged by the time the session closes,
  // we log one 'unresolved' interaction as a safety net. Latencies accumulate per-interaction
  // and reset once consumed, so each logged interaction gets the average of its own turns.
  const sessionState = { hadSearch: false, loggedOutcome: false, lastSearchQuery: '', latencies: [] };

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
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction: buildSystemPrompt({ role, store }),
      tools: isCoo ? cooTools : storeTools,
    },
    callbacks: {
      onopen: () => onEvent({ type: 'ready' }),
      onmessage: (msg) => handleMessage(msg, session, onEvent, context, sessionState),
      onerror: (e) => onEvent({ type: 'error', message: e.message }),
      onclose: (e) => onEvent({ type: 'closed', reason: e.reason }),
    },
  });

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
    if (sc.inputTranscription?.text) onEvent({ type: 'user_text', text: sc.inputTranscription.text });
    if (sc.outputTranscription?.text) onEvent({ type: 'agent_text', text: sc.outputTranscription.text });

    for (const part of sc.modelTurn?.parts ?? []) {
      if (part.inlineData?.data) onEvent({ type: 'audio', data: part.inlineData.data });
    }
    if (sc.turnComplete) onEvent({ type: 'turn_complete' });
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
  place_supply_order: handlePlaceSupplyOrder,
  get_ticket_status: handleGetTicketStatus,
  log_outcome: handleLogOutcome,
  request_human_callback: handleRequestHumanCallback,
  get_onboarding_status: handleGetOnboardingStatus,
  nudge_team: handleNudgeTeam,
};

async function runTool(call, onEvent, context, sessionState) {
  onEvent({ type: 'tool_call', name: call.name, args: call.args });

  const handler = TOOL_HANDLERS[call.name];
  if (!handler) {
    return { id: call.id, name: call.name, response: { error: `Unknown tool: ${call.name}` } };
  }

  const result = await handler(call.args ?? {}, context, sessionState, onEvent);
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
