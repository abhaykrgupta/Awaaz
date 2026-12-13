import { timingLog } from '../timing.js';

const TIMEOUT_MS = 5000;

// Any team name works: slugify it and look up TELEGRAM_CHAT_<SLUG>, falling back to
// TELEGRAM_CHAT_DEFAULT. Covers both the fixed store-side teams (tech, supply, ...) and
// arbitrary onboarding-tracker owner teams (Operations, Legal, IT, Projects, ...).
function slugify(team) {
  return team.toLowerCase().replace(/\s+/g, '');
}

function resolveChatId(team) {
  const envName = `TELEGRAM_CHAT_${slugify(team).toUpperCase()}`;
  return process.env[envName] || process.env.TELEGRAM_CHAT_DEFAULT;
}

// Returns a promise resolving to true/false so callers that care (e.g. the tg:test
// script) can confirm delivery; existing callers fire-and-forget by not awaiting it.
export function sendTeamMessage(team, text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.log('[telegram] TELEGRAM_BOT_TOKEN not set, skipping notification');
    return Promise.resolve(false);
  }

  const chatId = resolveChatId(team);
  if (!chatId) {
    console.log(`[telegram] No chat id configured for team "${team}", skipping notification`);
    return Promise.resolve(false);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const firedAt = Date.now();
  timingLog(`telegram sendMessage (${team}): fired (not awaited by caller)`);

  return fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok) {
        console.error(`[telegram] sendMessage failed (${res.status}): ${await res.text()}`);
        return false;
      }
      timingLog(`telegram sendMessage (${team}): completed ${Date.now() - firedAt}ms after firing`);
      return true;
    })
    .catch((err) => {
      console.error(`[telegram] sendMessage error: ${err.message}`);
      return false;
    })
    .finally(() => clearTimeout(timer));
}

const ALL_CHAT_ENV_NAMES = [
  'TELEGRAM_CHAT_TECH',
  'TELEGRAM_CHAT_SUPPLY',
  'TELEGRAM_CHAT_DESIGN',
  'TELEGRAM_CHAT_TRAINING',
  'TELEGRAM_CHAT_SOFTWARE',
  'TELEGRAM_CHAT_DEFAULT',
];

// Logs which Telegram env vars are present (names only — never values or the token).
export function logTelegramConfig() {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    console.log('[telegram] TELEGRAM_BOT_TOKEN not set — notifications are disabled');
    return;
  }
  const set = ALL_CHAT_ENV_NAMES.filter((name) => Boolean(process.env[name]));
  const missing = ALL_CHAT_ENV_NAMES.filter((name) => !process.env[name]);
  console.log(`[telegram] bot token set; chat ids configured: ${set.length ? set.join(', ') : '(none)'}`);
  if (missing.length) console.log(`[telegram] chat ids not set: ${missing.join(', ')}`);
}

function prettify(s) {
  return s ? s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : s;
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function storeLine(store) {
  return store ? `Store ${store.storeId} · ${store.name}, ${store.city}` : 'Store unknown';
}

export function notifyTicketCreated(ticket, store) {
  const text = [
    `🎫 New ticket ${ticket.ticketId} · ${capitalize(ticket.priority)}`,
    storeLine(store),
    `Team: ${capitalize(ticket.team)} · Category: ${prettify(ticket.category)}`,
    `Issue: ${ticket.summary}`,
    `Raised by voice via Awaaz`,
  ].join('\n');
  sendTeamMessage(ticket.team, text);
}

export function notifyOrderCreated(order, store) {
  const itemLines = order.items.map((i) => `- ${i.qty}x ${i.name} (${i.sku})`).join('\n');
  const text = [`📦 New supply order ${order.orderId}`, storeLine(store), 'Items:', itemLines, 'Raised by voice via Awaaz'].join(
    '\n',
  );
  sendTeamMessage('supply', text);
}

export function notifyCallbackRequested(ticket, store, reason) {
  const text = [
    `📞 Callback needed · ${capitalize(ticket.priority)}`,
    storeLine(store),
    `Team: ${capitalize(ticket.team)} · Reason: ${prettify(reason)}`,
    `Issue: ${ticket.summary}`,
    `Raised by voice via Awaaz`,
  ].join('\n');
  sendTeamMessage(ticket.team, text);
}

export function notifyTicketStatusChanged(ticket, store) {
  const text = `🔔 Ticket ${ticket.ticketId} (${store?.name ?? ticket.storeId}) is now ${ticket.status}.`;
  sendTeamMessage(ticket.team, text);
}
