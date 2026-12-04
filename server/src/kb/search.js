import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { embedText } from './embed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.join(__dirname, 'index.json');

let entries;
function loadIndex() {
  if (!entries) entries = JSON.parse(readFileSync(INDEX_PATH, 'utf-8'));
  return entries;
}

export async function searchKnowledge(query, k = 3) {
  const queryVector = await embedText(query);

  return loadIndex()
    .map((entry) => ({ ...entry, score: cosineSimilarity(queryVector, entry.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ title, page, text, score }) => ({ title, page, text, score }));
}

function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
