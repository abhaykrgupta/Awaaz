import { GoogleGenAI } from '@google/genai';

// Gemini API-key mode is the default. Setting GOOGLE_GENAI_USE_VERTEXAI=true switches both
// the Live session (live/session.js) and embeddings (kb/embed.js) to Vertex AI instead,
// using GOOGLE_CLOUD_PROJECT/GOOGLE_CLOUD_LOCATION.
const useVertex = process.env.GOOGLE_GENAI_USE_VERTEXAI === 'true';

const authConfig = useVertex
  ? { vertexai: true, project: process.env.GOOGLE_CLOUD_PROJECT, location: process.env.GOOGLE_CLOUD_LOCATION }
  : { apiKey: process.env.GEMINI_API_KEY };

export function createGenAIClient(extra = {}) {
  return new GoogleGenAI({ ...authConfig, ...extra });
}
