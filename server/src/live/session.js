import { GoogleGenAI, Modality } from '@google/genai';
import { buildSystemPrompt } from '../agent/prompt.js';
import { storeTools, cooTools } from '../agent/tools.js';
import { searchKnowledge } from '../kb/search.js';
import { stores } from '../db/index.js';
import { createTicket } from '../tools/createTicket.js';
import { placeSupplyOrder } from '../tools/placeSupplyOrder.js';
import { getTicketStatus } from '../tools/getTicketStatus.js';
import { getOnboardingStatus, nudgeTeam } from '../tools/onboarding.js';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { apiVersion: 'v1beta' },
});

export async function createLiveSession({ onEvent, storeId, role }) {
  const isCoo = role === 'coo';
  const store = !isCoo && storeId ? await stores.get(storeId) : null;
  const context = { storeId };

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
      onmessage: (msg) => handleMessage(msg, session, onEvent, context),
      onerror: (e) => onEvent({ type: 'error', message: e.message }),
      onclose: (e) => onEvent({ type: 'closed', reason: e.reason }),
    },
  });

  return {
    sendAudio: (base64) =>
      session.sendRealtimeInput({ audio: { data: base64, mimeType: 'audio/pcm;rate=16000' } }),
    close: () => session.close(),
  };
}

function handleMessage(msg, session, onEvent, context) {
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

  if (msg.toolCall) handleToolCall(msg.toolCall, session, onEvent, context);
}

async function handleToolCall(toolCall, session, onEvent, context) {
  const functionResponses = await Promise.all(
    (toolCall.functionCalls ?? []).map((call) => runTool(call, onEvent, context)),
  );
  session.sendToolResponse({ functionResponses });
}

async function runTool(call, onEvent, context) {
  onEvent({ type: 'tool_call', name: call.name, args: call.args });

  if (call.name === 'search_knowledge') {
    const results = await searchKnowledge(call.args?.query ?? '');
    onEvent({ type: 'sources', items: results.map(({ title, page }) => ({ title, page })) });
    return { id: call.id, name: call.name, response: { output: results } };
  }

  if (call.name === 'create_ticket') {
    const result = await createTicket(call.args ?? {}, context);
    if (result.status === 'created') onEvent({ type: 'action', kind: 'ticket', data: result.ticket });
    return { id: call.id, name: call.name, response: { output: result } };
  }

  if (call.name === 'place_supply_order') {
    const result = await placeSupplyOrder(call.args ?? {}, context);
    if (result.status === 'created') onEvent({ type: 'action', kind: 'order', data: result.order });
    return { id: call.id, name: call.name, response: { output: result } };
  }

  if (call.name === 'get_ticket_status') {
    const result = await getTicketStatus(call.args ?? {}, context);
    onEvent({ type: 'action', kind: 'status', data: result.tickets });
    return { id: call.id, name: call.name, response: { output: result } };
  }

  if (call.name === 'get_onboarding_status') {
    const result = await getOnboardingStatus(call.args ?? {});
    onEvent({ type: 'action', kind: 'onboarding', data: result });
    return { id: call.id, name: call.name, response: { output: result } };
  }

  if (call.name === 'nudge_team') {
    const result = await nudgeTeam(call.args ?? {});
    if (result.status === 'sent') onEvent({ type: 'action', kind: 'nudge', data: result });
    return { id: call.id, name: call.name, response: { output: result } };
  }

  return { id: call.id, name: call.name, response: { error: `Unknown tool: ${call.name}` } };
}
