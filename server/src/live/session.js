import { GoogleGenAI, Modality } from '@google/genai';
import { SYSTEM_PROMPT } from '../agent/prompt.js';
import { tools } from '../agent/tools.js';
import { searchKnowledge } from '../kb/search.js';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { apiVersion: 'v1beta' },
});

export async function createLiveSession({ onEvent }) {
  let session;
  session = await ai.live.connect({
    model: process.env.LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction: SYSTEM_PROMPT,
      tools,
    },
    callbacks: {
      onopen: () => onEvent({ type: 'ready' }),
      onmessage: (msg) => handleMessage(msg, session, onEvent),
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

function handleMessage(msg, session, onEvent) {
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

  if (msg.toolCall) handleToolCall(msg.toolCall, session, onEvent);
}

async function handleToolCall(toolCall, session, onEvent) {
  const functionResponses = await Promise.all(
    (toolCall.functionCalls ?? []).map((call) => runTool(call, onEvent)),
  );
  session.sendToolResponse({ functionResponses });
}

async function runTool(call, onEvent) {
  onEvent({ type: 'tool_call', name: call.name, args: call.args });

  if (call.name === 'search_knowledge') {
    const results = await searchKnowledge(call.args?.query ?? '');
    onEvent({ type: 'sources', items: results.map(({ title, page }) => ({ title, page })) });
    return { id: call.id, name: call.name, response: { output: results } };
  }

  return { id: call.id, name: call.name, response: { error: `Unknown tool: ${call.name}` } };
}
