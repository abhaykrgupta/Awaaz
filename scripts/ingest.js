import 'dotenv/config';
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { embedText } from '../server/src/kb/embed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KB_DIR = path.join(__dirname, '..', 'kb');
const OUTPUT_PATH = path.join(__dirname, '..', 'server', 'src', 'kb', 'index.json');
const CHUNK_SIZE = 600;

function parseDoc(raw) {
  const titleMatch = raw.match(/^#\s+(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : 'Untitled';

  const pageHeading = /^##\s*Page\s+(\d+)[^\n]*$/gm;
  const headings = [];
  let match;
  while ((match = pageHeading.exec(raw))) {
    headings.push({ page: Number(match[1]), start: match.index + match[0].length });
  }

  const pages = headings.map((heading, i) => {
    const end = i + 1 < headings.length ? headings[i + 1].start : raw.length;
    return { page: heading.page, text: raw.slice(heading.start, end).trim() };
  });

  return { title, pages };
}

function chunkText(text, maxLen) {
  const words = text.split(/\s+/);
  const chunks = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxLen && current) {
      chunks.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function main() {
  const files = readdirSync(KB_DIR).filter((f) => f.endsWith('.md'));
  const index = [];

  for (const file of files) {
    const raw = readFileSync(path.join(KB_DIR, file), 'utf-8');
    const { title, pages } = parseDoc(raw);

    for (const { page, text } of pages) {
      for (const chunk of chunkText(text, CHUNK_SIZE)) {
        console.log(`Embedding ${title}, page ${page} (${chunk.length} chars)`);
        const embedding = await embedText(chunk);
        index.push({ title, page, text: chunk, embedding });
      }
    }
  }

  mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, JSON.stringify(index));
  console.log(`Wrote ${index.length} chunks to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
