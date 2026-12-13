import { tickets, interactions, stores } from '../db/index.js';
import { notifyCallbackRequested } from '../notify/telegram.js';
import { webhookCallbackRequested } from '../notify/webhook.js';

const REASONS = ['angry', 'policy', 'safety', 'unsure'];
const TEAMS = ['tech', 'supply', 'design', 'training', 'software'];

export async function requestHumanCallback({ reason, team, summary, confirmed }, context) {
  if (!REASONS.includes(reason)) return { status: 'rejected', reason: `Unknown reason: ${reason}` };
  if (!TEAMS.includes(team)) return { status: 'rejected', reason: `Unknown team: ${team}` };
  if (!summary) return { status: 'rejected', reason: 'summary is required' };

  const readback = `${team} team, urgent callback (${reason}): ${summary}`;
  // Safety never waits for confirmation — the callback must go out immediately.
  if (reason !== 'safety' && confirmed !== true) {
    return { status: 'needs_confirmation', readback };
  }

  const { storeId } = context;
  const ticket = await tickets.create({
    storeId,
    team,
    category: `callback_${reason}`,
    summary,
    priority: 'high',
    handoff: true,
  });
  const store = await stores.get(storeId);
  notifyCallbackRequested(ticket, store, reason);
  webhookCallbackRequested(ticket, store, reason);
  await interactions.log({
    storeId,
    query: summary,
    language: null,
    outcome: 'handoff',
    sources: [],
    latencyMs: context.consumeLatency(),
  });

  return { status: 'created', ticket };
}
