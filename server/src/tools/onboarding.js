import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { interactions } from '../db/index.js';
import { sendTeamMessage } from '../notify/telegram.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_CSV_PATH = path.join(__dirname, 'sample-onboarding.csv');

const CACHE_MS = 60_000;

// Short-lived cache of raw rows (no daysPending baked in — that's derived fresh on every
// read so a long-lived fallback copy below never reports stale ages).
let rawCache = null;
// The last successfully fetched rows, kept indefinitely — if the sheet is briefly
// unreachable, we'd rather serve slightly-stale real data than nothing.
let lastGoodRawRows = null;
// Only used if the sheet has never been reachable at all (e.g. misconfigured in a fresh
// deploy), loaded once and cached.
let sampleRawRows = null;

const HEADER_MAP = {
  storeid: 'storeId',
  storename: 'storeName',
  city: 'city',
  step: 'step',
  ownerteam: 'ownerTeam',
  status: 'status',
  pendingsince: 'pendingSince',
  notes: 'notes',
};

const FIELDS = ['storeId', 'storeName', 'city', 'step', 'ownerTeam', 'status', 'pendingSince', 'notes'];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

function normalizeHeader(h) {
  return h.toLowerCase().replace(/[\s_]/g, '');
}

// Maps arbitrary sheet headers (any case/spacing/order, missing columns allowed) onto our
// fixed field set, so this never has to change to match the real sheet's exact header text.
function rowsToObjects(rows) {
  const [header, ...dataRows] = rows;
  if (!header) return [];

  const keys = header.map((h) => HEADER_MAP[normalizeHeader(h)] ?? null);

  return dataRows.map((row) => {
    const obj = Object.fromEntries(FIELDS.map((f) => [f, '']));
    keys.forEach((key, i) => {
      if (key) obj[key] = (row[i] ?? '').trim();
    });
    obj.status = obj.status.toLowerCase();
    return obj;
  });
}

const MONTH_ABBR = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function parsePendingDate(raw) {
  if (!raw) return null;
  const value = raw.trim();
  if (value === '' || value === '—' || value === '–' || value === '-') return null;

  let m = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));

  m = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));

  // Sheet also uses "30 Nov 2026" / "2 Dec 2026" style dates.
  m = value.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/);
  if (m) {
    const month = MONTH_ABBR[m[2].slice(0, 3).toLowerCase()];
    if (month !== undefined) return new Date(Date.UTC(Number(m[3]), month, Number(m[1])));
  }

  return null;
}

function daysSince(date) {
  if (!date) return null;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / (24 * 60 * 60 * 1000)));
}

function withDaysPending(rows) {
  return rows.map((r) => ({ ...r, daysPending: daysSince(parsePendingDate(r.pendingSince)) }));
}

async function fetchRawRows() {
  const sheetId = process.env.ONBOARDING_SHEET_ID;
  if (!sheetId) throw new Error('ONBOARDING_SHEET_ID is not set');
  const gid = process.env.ONBOARDING_SHEET_GID || '0';

  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch onboarding sheet: ${res.status}`);
  const text = await res.text();
  return rowsToObjects(parseCsv(text));
}

function loadSampleRawRows() {
  if (!sampleRawRows) sampleRawRows = rowsToObjects(parseCsv(readFileSync(SAMPLE_CSV_PATH, 'utf-8')));
  return sampleRawRows;
}

async function loadOnboardingRows() {
  if (rawCache && Date.now() - rawCache.at < CACHE_MS) return withDaysPending(rawCache.rows);

  try {
    const rows = await fetchRawRows();
    rawCache = { rows, at: Date.now() };
    lastGoodRawRows = rows;
    return withDaysPending(rows);
  } catch (err) {
    if (lastGoodRawRows) {
      console.error(`[onboarding] sheet fetch failed, serving last known-good copy: ${err.message}`);
      return withDaysPending(lastGoodRawRows);
    }
    console.error(`[onboarding] sheet fetch failed, no known-good copy yet, serving bundled sample: ${err.message}`);
    return withDaysPending(loadSampleRawRows());
  }
}

export async function listOnboardingRows() {
  return loadOnboardingRows();
}

// Among a store's not-done steps, the one pending longest is the one actually blocking progress.
function findBlockingStep(rows) {
  const pending = rows.filter((r) => r.status !== 'done');
  if (pending.length === 0) return null;
  return pending.sort((a, b) => (b.daysPending ?? 0) - (a.daysPending ?? 0))[0];
}

function toStepEntry(r) {
  return { step: r.step, ownerTeam: r.ownerTeam, daysPending: r.daysPending };
}

// Groups every step so the agent can answer about any one of them, not just the headline
// blocker. "pending" is a catch-all for anything that's neither done nor in_progress, so an
// unexpected status value never silently vanishes from the response.
function groupSteps(rows) {
  return {
    done: rows.filter((r) => r.status === 'done').map(toStepEntry),
    inProgress: rows.filter((r) => r.status === 'in_progress').map(toStepEntry),
    pending: rows.filter((r) => r.status !== 'done' && r.status !== 'in_progress').map(toStepEntry),
  };
}

export async function getOnboardingStatus({ storeId }) {
  let rows;
  try {
    rows = await loadOnboardingRows();
  } catch (err) {
    return { status: 'error', reason: err.message };
  }

  if (storeId) {
    const targetId = String(storeId);
    const storeRows = rows.filter((r) => r.storeId === targetId);
    if (storeRows.length === 0) {
      const knownStoreIds = [...new Set(rows.map((r) => r.storeId))].filter(Boolean);
      return { status: 'not_found', storeId: targetId, knownStoreIds };
    }

    const blocking = findBlockingStep(storeRows);
    return {
      status: 'ok',
      storeId: targetId,
      storeName: storeRows[0].storeName,
      city: storeRows[0].city,
      ...groupSteps(storeRows),
      blockingStep: blocking?.step ?? null,
      ownerTeam: blocking?.ownerTeam ?? null,
      daysPending: blocking?.daysPending ?? null,
    };
  }

  const byStore = new Map();
  for (const row of rows) {
    if (!row.storeId) continue;
    if (!byStore.has(row.storeId)) byStore.set(row.storeId, []);
    byStore.get(row.storeId).push(row);
  }

  const list = [];
  for (const [sid, storeRows] of byStore) {
    const blocking = findBlockingStep(storeRows);
    if (!blocking) continue;
    list.push({
      storeId: sid,
      storeName: storeRows[0].storeName,
      city: storeRows[0].city,
      blockingStep: blocking.step,
      ownerTeam: blocking.ownerTeam,
      daysPending: blocking.daysPending,
    });
  }
  list.sort((a, b) => (b.daysPending ?? 0) - (a.daysPending ?? 0));

  return { status: 'ok', stores: list };
}

export async function nudgeTeam({ storeId, step, confirmed }, context) {
  let rows;
  try {
    rows = await loadOnboardingRows();
  } catch (err) {
    return { status: 'rejected', reason: err.message };
  }

  const targetId = String(storeId);
  const row = rows.find((r) => r.storeId === targetId && r.step === step);
  if (!row) return { status: 'rejected', reason: `No onboarding step "${step}" found for store ${targetId}` };
  if (row.status === 'done') {
    return { status: 'rejected', reason: `Step "${step}" for store ${targetId} is already done` };
  }

  const dayWord = row.daysPending === 1 ? 'day' : 'days';
  const readback = `${row.ownerTeam} team: store ${targetId} (${row.storeName}, ${row.city}) — "${step}" pending ${row.daysPending} ${dayWord}`;
  if (confirmed !== true) return { status: 'needs_confirmation', readback };

  const text = `⏰ Reminder from COO: Store ${targetId} (${row.storeName}, ${row.city}) — '${step}' pending ${row.daysPending} ${dayWord}. Please update.`;
  sendTeamMessage(row.ownerTeam, text);
  await interactions.log({
    storeId: targetId,
    query: readback,
    language: null,
    outcome: 'nudge',
    sources: [],
    latencyMs: context.consumeLatency(),
  });

  return { status: 'sent', storeId: targetId, step, ownerTeam: row.ownerTeam, daysPending: row.daysPending };
}
