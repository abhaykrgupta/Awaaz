import { interactions } from '../db/index.js';

const OUTCOMES = ['self_served', 'unresolved'];

export async function logOutcome({ outcome, query_summary, language }, context) {
  if (!OUTCOMES.includes(outcome)) return { status: 'rejected', reason: `Unknown outcome: ${outcome}` };

  await interactions.log({
    storeId: context.storeId,
    query: query_summary ?? '',
    language: language ?? null,
    outcome,
    sources: [],
    latencyMs: context.consumeLatency(),
  });

  return { status: 'logged', outcome };
}
