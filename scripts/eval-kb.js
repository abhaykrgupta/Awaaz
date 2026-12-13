import 'dotenv/config';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchKnowledge } from '../server/src/kb/search.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUESTIONS_PATH = path.join(__dirname, 'eval-questions.json');

async function main() {
  const questions = JSON.parse(readFileSync(QUESTIONS_PATH, 'utf-8'));

  let top1Hits = 0;
  let top3Hits = 0;
  const latencies = [];
  const misses = [];

  for (const { question, expectedTitle } of questions) {
    const start = Date.now();
    const results = await searchKnowledge(question, 3);
    latencies.push(Date.now() - start);

    const titles = results.map((r) => r.title);
    const top1 = titles[0] === expectedTitle;
    const top3 = titles.includes(expectedTitle);

    if (top1) top1Hits++;
    if (top3) top3Hits++;
    if (!top3) misses.push({ question, expectedTitle, got: titles });

    const mark = top1 ? 'OK  ' : top3 ? 'TOP3' : 'MISS';
    console.log(`[${mark}] expected "${expectedTitle}" | got [${titles.join(', ')}] | "${question}"`);
  }

  const avgLatencyMs = Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length);

  console.log('');
  console.log(`Top-1 hit rate: ${top1Hits}/${questions.length} (${Math.round((top1Hits / questions.length) * 100)}%)`);
  console.log(`Top-3 hit rate: ${top3Hits}/${questions.length} (${Math.round((top3Hits / questions.length) * 100)}%)`);
  console.log(`Avg search latency: ${avgLatencyMs}ms`);

  if (misses.length) {
    console.log('');
    console.log(`Missed (expected title not in top 3) — ${misses.length}:`);
    for (const m of misses) {
      console.log(`  - expected "${m.expectedTitle}", got [${m.got.join(', ')}] for: "${m.question}"`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
