import { timingLog } from '../timing.js';

const TIMEOUT_MS = 5000;
const MAX_ATTEMPTS = 2; // one try + one retry

function storeInfo(store) {
  return store ? { storeId: store.storeId, name: store.name, city: store.city } : null;
}

async function postOnce(url, body, secret) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (secret) headers['X-Webhook-Secret'] = secret;
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
    return res.ok;
  } finally {
    clearTimeout(timer);
  }
}

// Fire-and-forget: callers never await this, so a slow or unreachable endpoint never delays
// the voice reply. Retries once on failure (timeout, network error, or non-2xx response).
// Never logs the secret, only whether delivery succeeded.
export async function sendWebhookEvent(event, data) {
  const url = process.env.TICKET_WEBHOOK_URL;
  if (!url) return false;

  const firedAt = Date.now();
  timingLog(`webhook ${event}: fired (not awaited by caller)`);

  const secret = process.env.TICKET_WEBHOOK_SECRET;
  const body = { event, timestamp: new Date().toISOString(), ...data };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      if (await postOnce(url, body, secret)) {
        timingLog(`webhook ${event}: completed ${Date.now() - firedAt}ms after firing (attempt ${attempt})`);
        return true;
      }
      console.error(`[webhook] ${event} delivery failed (attempt ${attempt}): non-OK response`);
    } catch (err) {
      console.error(`[webhook] ${event} delivery failed (attempt ${attempt}): ${err.message}`);
    }
  }
  timingLog(`webhook ${event}: gave up ${Date.now() - firedAt}ms after firing`);
  return false;
}

export function webhookTicketCreated(ticket, store) {
  return sendWebhookEvent('ticket_created', {
    ticketId: ticket.ticketId,
    store: storeInfo(store),
    team: ticket.team,
    category: ticket.category,
    priority: ticket.priority,
    summary: ticket.summary,
    status: ticket.status,
    handoff: ticket.handoff,
    createdAt: ticket.createdAt,
  });
}

export function webhookTicketStatusChanged(ticket, store) {
  return sendWebhookEvent('ticket_status_changed', {
    ticketId: ticket.ticketId,
    store: storeInfo(store),
    team: ticket.team,
    priority: ticket.priority,
    summary: ticket.summary,
    status: ticket.status,
    resolvedAt: ticket.resolvedAt,
  });
}

export function webhookOrderPlaced(order, store) {
  return sendWebhookEvent('order_placed', {
    orderId: order.orderId,
    store: storeInfo(store),
    status: order.status,
    items: order.items,
    createdAt: order.createdAt,
  });
}

export function webhookCallbackRequested(ticket, store, reason) {
  return sendWebhookEvent('callback_requested', {
    ticketId: ticket.ticketId,
    store: storeInfo(store),
    team: ticket.team,
    priority: ticket.priority,
    reason,
    summary: ticket.summary,
    status: ticket.status,
    createdAt: ticket.createdAt,
  });
}
