import { createGenAIClient } from '../genaiClient.js';

const EMBED_MODEL = process.env.EMBED_MODEL || 'gemini-embedding-001';
const ai = createGenAIClient();

export async function embedText(text) {
  const { embeddings } = await ai.models.embedContent({ model: EMBED_MODEL, contents: [text] });
  return embeddings[0].values;
}
