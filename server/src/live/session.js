import { GoogleGenAI, Modality } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { apiVersion: 'v1beta' },
});

const SYSTEM_PROMPT = `You are Awaaz, a voice support agent for laundry franchise store staff.
Reply in the same language the user speaks: Hindi, Hinglish or English.
Keep replies short and spoken-style.`;

export async function createLiveSession({ onEvent }) {
  const session = await ai.live.connect({
    model: process.env.LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction: SYSTEM_PROMPT,
    },
    callbacks: {
      onopen: () => onEvent({ type: 'ready' }),
      onmessage: (msg) => handleMessage(msg, onEvent),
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

function handleMessage(msg, onEvent) {
  const sc = msg.serverContent;
  if (!sc) return;

  if (sc.interrupted) onEvent({ type: 'interrupted' });
  if (sc.inputTranscription?.text) onEvent({ type: 'user_text', text: sc.inputTranscription.text });
  if (sc.outputTranscription?.text) onEvent({ type: 'agent_text', text: sc.outputTranscription.text });

  for (const part of sc.modelTurn?.parts ?? []) {
    if (part.inlineData?.data) onEvent({ type: 'audio', data: part.inlineData.data });
  }
  if (sc.turnComplete) onEvent({ type: 'turn_complete' });
}
