import { tickets, interactions, stores } from '../db/index.js';
import { notifyTicketCreated } from '../notify/telegram.js';
import { webhookTicketCreated } from '../notify/webhook.js';

const TEAMS = ['tech', 'supply', 'design', 'training', 'software'];
const PRIORITIES = ['low', 'medium', 'high'];
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function createTicket({ team, category, summary, priority, confirmed }, context) {
  const { storeId } = context;
  if (!TEAMS.includes(team)) return { status: 'rejected', reason: `Unknown team: ${team}` };
  if (!PRIORITIES.includes(priority)) return { status: 'rejected', reason: `Unknown priority: ${priority}` };

  const openTickets = await tickets.list({ storeId, status: 'open' });
  const duplicate = openTickets.find(
    (t) => t.category === category && Date.now() - new Date(t.createdAt).getTime() < DUPLICATE_WINDOW_MS,
  );
  if (duplicate) return { status: 'duplicate', ticket: duplicate };

  const readback = `${team} team, ${priority} priority: ${summary}`;
  if (confirmed !== true) return { status: 'needs_confirmation', readback };

  const ticket = await tickets.create({ storeId, team, category, summary, priority });
  const store = await stores.get(storeId);
  notifyTicketCreated(ticket, store);
  webhookTicketCreated(ticket, store);
  await interactions.log({
    storeId,
    query: summary,
    language: null,
    outcome: 'ticket',
    sources: [],
    latencyMs: context.consumeLatency(),
  });
  return { status: 'created', ticket };
}
