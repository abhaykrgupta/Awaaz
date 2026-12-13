# Awaaz

A Hinglish voice agent that answers store staff from company SOPs and turns problems into
tickets and orders for the right HQ team.

Built for the "Build with Google Gemini" hackathon (Voice-Powered Enterprise Knowledge &
Decision Agent).

- Live demo: [https://awaaz-998970372564.asia-south1.run.app](https://awaaz-998970372564.asia-south1.run.app)
  — `/store` for the voice UI, `/dashboard` for the HQ view.
- Demo video: [https://youtu.be/czl7iTWQCkM](https://youtu.be/czl7iTWQCkM)
- GitHub: [https://github.com/abhaykrgupta/Awaaz](https://github.com/abhaykrgupta/Awaaz)

## Why I built this

I work as a software engineer at a multi-store franchise, and I see this problem every day:
hundreds of store WhatsApp groups, the same questions answered again and again, urgent machine
issues getting buried, and store staff who would rather speak in Hindi than type in English. I
wanted to see if a voice agent could be the first point of contact — answer from the company's
own manuals, and send only real problems to the right team, with a human always in control.

## Try the live demo in 1 minute

- Use headphones, allow mic access, pick a role and store on `/store`, tap the mic once, and talk.
- Interrupt Awaaz anytime by speaking over it — it stops and listens.
- Before it creates a ticket, order, or nudge, it reads back what it's about to do and waits
  for a clear "haan" / "yes." (Safety emergencies like smoke or sparks skip this and escalate
  immediately.)
- Open `/dashboard` in a new tab to watch tickets/orders land live. Leaving `/store` mid-call
  warns you first, with that same "open in a new tab" option instead of ending the call.

Try saying, as store staff: "Dryer mein E4 error aa raha hai" · "Detergent aur hangers order
karna hai" · "Machine se dhuan aa raha hai"

Try saying, as the COO: "Store 460 ka status kya hai?" · "Kitne open tickets hain?" ·
"Self-serve rate kya hai?"

It's a shared demo, so you may hit a limit (`sessionLimiter.js`, `session.js`):

| Limit | What you'll see |
|---|---|
| 5 sessions running server-wide | "Awaaz is busy right now — please try again in a minute." |
| 2 concurrent sessions per IP | "You already have an active session. Please finish that one before starting another." |
| 30 new sessions per IP/hour | "Too many connection attempts from this network. Please try again later." |
| 5 minutes per call | "Session time limit reached — ending this call now. Call back anytime." |
| 60s of silence | "Ending this session after a minute of silence — call back anytime." |

## Quick start (fork & run locally)

Prerequisites: Node 22.

```bash
git clone https://github.com/abhaykrgupta/Awaaz.git
cd Awaaz
npm install
npm install --prefix web
cp .env.example .env
```

**Only `GEMINI_API_KEY` is required** — everything else below has a working default or is optional.

| Variable | Required? | What it does | Where to get it |
|---|---|---|---|
| `GEMINI_API_KEY` | **Required** | Gemini Live + embeddings access | [Google AI Studio](https://aistudio.google.com) → Get API key |
| `LIVE_MODEL` | Optional, defaulted | Gemini Live model id | Pre-filled in `.env.example` |
| `EMBED_MODEL` | Optional, defaulted | Gemini embedding model id for KB search | Pre-filled in `.env.example` |
| `PORT` | Optional, default `8080` | Server port | — |
| `MAX_SESSIONS` | Optional, default `5` | Max concurrent Gemini Live sessions server-wide | — |
| `MAX_SESSION_MINUTES` | Optional, default `5` | Hard cap on one voice session's length | — |
| `DB_DRIVER` | Optional, default `memory` | `memory` (resets on restart) or `firestore` | — |
| `GCP_PROJECT_ID` | Optional | Firestore project id | Only needed if `DB_DRIVER=firestore` |
| `TELEGRAM_BOT_TOKEN` | Optional | Enables HQ notifications | [@BotFather](https://t.me/BotFather) |
| `TELEGRAM_CHAT_TECH` / `_SUPPLY` / `_DESIGN` / `_TRAINING` / `_SOFTWARE` / `_DEFAULT` | Optional | Per-team (and fallback) chat id | `npm run tg:ids` |
| `ONBOARDING_SHEET_ID` / `_GID` | Optional, `_GID` default `0` | COO onboarding tracker sheet + tab | From the Sheet's URL |
| `TICKET_WEBHOOK_URL` | Optional | Enables the outbound ticket/order webhook | Your own endpoint — see Integrations |
| `TICKET_WEBHOOK_SECRET` | Optional | Sent as the `X-Webhook-Secret` header | Any random string you also check |
| `GOOGLE_GENAI_USE_VERTEXAI` | Optional, default `false` | Vertex AI instead of a Gemini API key | — |
| `GOOGLE_CLOUD_PROJECT` / `GOOGLE_CLOUD_LOCATION` | Optional | GCP project/region for Vertex AI | Only needed if the above is `true` |

Optional Firestore instead of in-memory: `DB_DRIVER=firestore` + `GCP_PROJECT_ID`,
`gcloud auth application-default login`, then `npm run seed` (`server/src/db/README.md` has
the full schema).

```bash
npm run dev       # server on http://localhost:8080
npm run dev:web   # Vite dev server, usually http://localhost:5173
```

Open the Vite URL, then `/store` or `/dashboard`.

| Script | What it does |
|---|---|
| `npm run dev` | Server locally, auto-restart on file changes |
| `npm run dev:web` | Vite dev server (proxies `/api` and `/ws` to `:8080`) |
| `npm run build` | Builds the React app into `web/dist` — what the Docker image serves |
| `npm start` | Runs the server against the built `web/dist` (production mode) |
| `npm run ingest` | Re-embeds `kb/*.md` into `server/src/kb/index.json` after editing the KB |
| `npm run seed` | Seeds Firestore (no-op in memory mode, which seeds itself) |
| `npm run eval` | KB retrieval accuracy eval (`scripts/eval-kb.js`) — see Results below |
| `npm run tg:ids` | Prints recent Telegram chat ids to copy into `.env` |
| `npm run tg:test` | Sends one test message to `TELEGRAM_CHAT_DEFAULT` |

## The problem

Multi-store franchise networks mostly run frontline support through one WhatsApp group per
store, with every HQ team head sitting in all of them. Messages are unstructured text, so the
same question gets asked repeatedly, nothing routes to the right team automatically, and
nothing is tracked once sent — an urgent machine fault can sit buried under chit-chat for hours.
The manuals staff need are written in English, while staff speak Hindi or Hinglish on the
floor, so existing knowledge often doesn't reach the people who need it. This repo demos the
idea on a laundry franchise with about 900 stores (all names, SKUs, and store data are made up).

## The solution — what's built

- **Real-time voice with interruption** — mic audio streams continuously to Gemini Live over
  WebSocket; when Gemini detects you talking over it, it sends `interrupted` and the browser
  clears its playback queue (`server/src/live/session.js`, `web/src/lib/audio.js`).
- **Hinglish / Hindi / English, one fixed voice** — the prompt makes the agent match the
  user's language and script every turn, in grammar consistent with its one pinned voice
  ("Puck") (`server/src/agent/prompt.js`, `session.js`).
- **Cross-language retrieval with citations** — `search_knowledge` always queries in English
  against embedded English SOPs; the agent must cite its source (e.g. "dryer manual, page 3")
  and never invents a fix (`server/src/kb/search.js`).
- **Actions with confirm-then-act and guards** — tickets, orders, callbacks, and nudges are
  real DB writes, gated behind a spoken readback + confirmation, an echo guard, and a safety
  bypass — see Safety and abuse protection below (`server/src/tools/`, `session.js`).
- **Human hand-off** — `request_human_callback` opens a high-priority ticket with
  `handoff: true` and notifies HQ immediately, for anger, policy questions, or a KB search that
  found nothing twice in a row.
- **Visible, honestly-labeled latency** — a live "last / avg" badge timed from detected
  end-of-speech to the agent's first audio chunk, with a tooltip noting it's a browser-side
  estimate, not a server round-trip (`web/src/lib/latency.js`).
- **Abuse protection** — session, per-IP, and request-rate limits — see below.
- **HQ dashboard** — KPI cards, tickets/orders panels, onboarding status, and a live
  interaction feed, polling the same REST API the voice tools use (`web/src/pages/Dashboard.jsx`).
- **COO onboarding view** — ask by voice which new-store step is stuck and nudge the owning
  team; same data as a table on the dashboard (`OnboardingPanel.jsx`).
- **Leave-call warning** — navigating away from `/store` or closing/refreshing mid-call warns
  first, with options to stay, end the call and go, or open the dashboard in a new tab instead
  (`web/src/pages/Store.jsx`).

### Example conversations

**1. Hinglish dryer fault → fix with citation → ticket**

> **Staff:** Dryer mein E4 aa raha hai, garam nahi ho raha.
> **Awaaz** *(`search_knowledge`)*: Dryer manual, page 3 — E4 ka matlab exhaust ya lint filter
> block hai. Filter saaf karo, exhaust duct check karo. Isse theek hua?
> **Staff:** Nahi, same problem hai.
> **Awaaz** *(`create_ticket`, readback)*: Tech team, medium priority — dryer E4, filter clean
> karne ke baad bhi heat nahi. Ticket bana du?
> **Staff:** Haan, bana do.
> **Awaaz** *(`create_ticket`, confirmed)*: Ticket T-1042 ban gaya, tech team contact karegi.

**2. Supply order by item names**

> **Staff:** 2 bleach aur ek hanger pack chahiye.
> **Awaaz** *(`update_order_draft`)*: 2 Bleach 10L aur 1 pack Hangers draft mein add ho gaye.
> Aur kuch chahiye?
> **Staff:** Nahi, yahi order kar do.
> **Awaaz** *(`place_supply_order`, readback)*: Confirm karu — 2 Bleach 10L, 1 pack Hangers?
> **Staff:** Haan, confirm.
> **Awaaz** *(`place_supply_order`, confirmed)*: Order O-2031 ban gaya, supply team ko bhej diya.

**3. COO checking a stuck onboarding step**

> **COO:** Store 460 kahan atka hai?
> **Awaaz** *(`get_onboarding_status`)*: Store 460, QuickDry Laundry Hub — "board design" step
> design team ke paas 6 din se pending hai.
> **COO:** Design team ko nudge kardo.
> **Awaaz** *(`nudge_team`, readback)*: Design team ko bhejun — store 460, board design, 6 din
> se pending?
> **COO:** Haan, bhej do.
> **Awaaz** *(`nudge_team`, confirmed)*: Reminder design team ko bhej diya.

## System design

```mermaid
flowchart LR
  Browser["Browser<br/>mic + playback + UI"] -- "WebSocket /ws<br/>16kHz PCM audio" --> Server["Node / Express server"]
  Server -- "Gemini Live API" --> Gemini["Gemini Live<br/>native audio"]
  Gemini -- "tool_call" --> Server
  Server --> Tools["Tool handlers<br/>server/src/tools"]
  Tools --> DB["DB repo layer<br/>memory or Firestore"]
  Tools --> Sheet["Google Sheet (CSV)<br/>onboarding tracker"]
  Tools --> Telegram["Telegram Bot API<br/>per-team chat"]
  Tools --> Webhook["Outbound webhook<br/>TICKET_WEBHOOK_URL"]
  Server -- "audio + text + action events" --> Browser
  DB --> REST["REST API /api/*"]
  REST --> Dashboard["HQ Dashboard (React)"]
```

**One voice turn, step by step:**

1. Browser records the mic, converts to 16kHz PCM, streams base64 chunks over `/ws` (`web/src/lib/audio.js`).
2. Server forwards audio into a per-connection Gemini Live session with a role-specific prompt and tool list (`session.js`).
3. For an SOP question, Gemini calls `search_knowledge`, which embeds the query and ranks it against the pre-embedded KB (`kb/search.js`).
4. For an action, Gemini calls a tool like `create_ticket`; the handler validates, checks the confirm step, writes through the DB repo layer.
5. On a create or status change, the tool fires Telegram and, if configured, the webhook — both fire-and-forget, never blocking the reply.
6. The result goes back to Gemini, which replies with audio plus text events the browser renders as bubbles and action cards.
7. The same REST endpoints behind these tools (`server/src/routes/index.js`) also feed the dashboard, polling every few seconds.

### The 13 tools

Split into a store tool set and a smaller COO tool set (`server/src/agent/tools.js`).

| Tool | Role | What it does | Guard in code |
|---|---|---|---|
| `search_knowledge` | Store | Embeds the query and returns the top 3 KB chunks by cosine similarity | Read-only; model must cite the returned source |
| `create_ticket` | Store | Creates a ticket routed to an HQ team | Confirmation read-back + duplicate check (same category, same store, within 24h) |
| `get_catalog` | Store | Lists chemical/consumable products with units and limits | Read-only |
| `update_order_draft` | Store | Adds/removes/sets items in the store's in-progress order draft | Validation — resolves item name/alias/typo via `catalog.js`, enforces `maxQtyPerOrder` |
| `get_order_draft` | Store | Returns the current draft | Read-only; acts as the agent's memory of the order so far |
| `place_supply_order` | Store | Places the current draft as a real order, then clears it | Confirmation read-back; rejects if the draft is empty |
| `get_ticket_status` | Store | Returns this store's open/assigned tickets | Read-only |
| `log_outcome` | Store | Records whether a KB answer actually solved the issue | Validation — outcome must be `self_served` or `unresolved` |
| `request_human_callback` | Store | Escalates to a human: high-priority ticket with `handoff: true`, immediate HQ notification | Confirmation read-back, except `reason: "safety"` — bypasses confirmation, fires immediately |
| `get_onboarding_status` | COO | Reads the onboarding sheet; one store's blocking step, or every store with a pending step | Read-only; returns known store IDs on a not-found lookup |
| `nudge_team` | COO | Sends a Telegram reminder to the team owning a stuck onboarding step | Confirmation read-back; rejects if the step doesn't exist or is already done |
| `list_tickets` | COO | Lists tickets across stores, filtered by status/team/store | Validation — filters checked against fixed enums |
| `get_metrics_summary` | COO | Self-serve rate, ticket rate, callback count, avg/p90 latency, open tickets, orders today | Read-only; same function backs `GET /api/metrics` |

### Data model

One repository interface (`server/src/db/index.js`), in-process (`memory.js`) or Firestore
(`firestore.js`) — full schema in `server/src/db/README.md`.

- **stores** — `storeId, name, city, ownerName`. Seeded, not created at runtime.
- **tickets** — `ticketId, storeId, team, category, summary, priority, status, handoff, createdAt, resolvedAt`.
- **orders** — `orderId, storeId, items: [{sku, name, qty}], status, createdAt`. Only `placed`
  is ever set today — no code transitions an order further.
- **interactions** — `interactionId, storeId, query, language, outcome, sources, latencyMs, createdAt`.
- **orderDrafts** — one in-progress cart per `storeId`, built up across turns, cleared on placing.

### Safety and abuse protection

- **Confirm-then-act** — `create_ticket`, `place_supply_order`, `request_human_callback`,
  `nudge_team` all require a readback, then a second call with `confirmed: true`
  (`CONFIRM_GATED_TOOLS`, `session.js`).
- **Echo guard** — before honoring `confirmed: true`, checks whether the mic transcript since
  the readback is mostly just the readback echoed back (TTS bleeding into the mic), and refuses
  to count that as a real "yes" (`isEchoOfReadback`, `session.js`).
- **Safety bypass** — `request_human_callback` with `reason: "safety"` skips the confirm step
  and fires immediately, by design (`requestHumanCallback.js`).
- **Session limits** — `MAX_SESSIONS` (default 5) server-wide, 2 concurrent per IP, 30 new
  sessions per IP/hour (`sessionLimiter.js`); each call capped at `MAX_SESSION_MINUTES`
  (default 5) and auto-ends after 60s of silence (`session.js`).
- **Rate limiting** — `/api/*` POST/PATCH capped at 30 per IP per minute, in-memory per
  instance (`rateLimiter.js`).

## Integrations

**Telegram per-team alerts** — `telegram.js` messages the right team's chat on ticket created,
order placed, callback requested, or ticket status changed. Chat id resolves from the team name
(`TELEGRAM_CHAT_<TEAM>`, falling back to `TELEGRAM_CHAT_DEFAULT`); skips silently if no bot
token is set. Create a bot via [@BotFather](https://t.me/BotFather), add it to each chat,
`npm run tg:ids` to find chat ids, `npm run tg:test` to confirm.

**Outbound webhook** — if `TICKET_WEBHOOK_URL` is set, `webhook.js` POSTs the same four events
as Telegram, fire-and-forget with a 5s timeout and one retry. `TICKET_WEBHOOK_SECRET`, if set,
goes out as an `X-Webhook-Secret` header. Example payload (`ticket_created`):

```json
{
  "event": "ticket_created",
  "timestamp": "2026-12-12T10:15:00.000Z",
  "ticketId": "T-1042",
  "store": { "storeId": "212", "name": "Clean & Press - Indiranagar", "city": "Bangalore" },
  "team": "tech",
  "category": "dryer_fault",
  "priority": "medium",
  "summary": "Dryer E4, filter cleaned but still no heat",
  "status": "open",
  "handoff": false,
  "createdAt": "2026-12-12T10:15:00.000Z"
}
```

A minimal receiver as a Google Apps Script web app, appending each event to a Sheet (create a
tab named "Webhook Log", Extensions → Apps Script, paste this, Deploy → New deployment → Web
app, execute as yourself, access "Anyone," put the deployment URL in `TICKET_WEBHOOK_URL`):

```javascript
function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Webhook Log');
  sheet.appendRow([
    new Date(),
    data.event,
    data.ticketId || data.orderId || '',
    data.store ? data.store.storeId : '',
    data.team || '',
    data.priority || '',
    data.summary || '',
    data.status || '',
  ]);
  return ContentService.createTextOutput('ok');
}
```

Apps Script can't read custom headers, so this receiver can't check `X-Webhook-Secret` — leave
it unset here, or verify a token in the JSON body instead.

**Google Sheet onboarding tracker** — `onboarding.js` reads a sheet (`storeId, storeName, city,
step, ownerTeam, status, pendingSince, notes`) as a public CSV, shared "anyone with the link can
view." Caches 60s, falls back to the last good copy if unreachable, then to a bundled sample CSV
if never reachable at all. Copy the sheet id and tab `gid` into `ONBOARDING_SHEET_ID` / `_GID`.

## Results and metrics

`npm run eval` against `scripts/eval-questions.json` (20 hand-written questions — mixed
Hindi/Hinglish/English, across machines, chemicals, POS, and training, each with an expected doc):

- **Top-1 hit rate: 20/20 (100%)**
- **Top-3 hit rate: 20/20 (100%)**
- **Avg search latency: ~520ms** (Gemini embedding call + local ranking against the 32-chunk KB)

Honest caveat: 20 questions is a small, hand-written set, not an independently sourced
benchmark — enough to catch an obvious retrieval regression, not a rigorous accuracy number.
It doesn't tune itself to pass; re-run it any time.

**Self-serve rate** is the share of logged interactions with outcome `self_served` (user
confirmed the fix worked, via `log_outcome`). **Latency** is timed in the browser from detected
end-of-speech to the agent's first audio chunk — a browser-side estimate, not a server
round-trip — reported as avg/p90 (`web/src/lib/latency.js`, `getMetricsSummary.js`).

_Open the live `/dashboard` for current self-serve rate, latency, and ticket volume — resets
whenever the demo service restarts, since it runs on in-memory data._

## Works for any franchise

Nothing in the voice pipeline or confirm-then-act logic is laundry-specific — swapping
franchises is a content change, not a code change:

| To change | Edit this |
|---|---|
| Knowledge base | `kb/*.md`, then `npm run ingest` |
| Products / SKUs | `server/src/tools/catalog.js` |
| Business wording | `server/src/agent/prompt.js` |
| Store list | `server/src/db/seedData.js` |
| HQ team names | `team` enums in `agent/tools.js` and `tools/*.js`, plus `TELEGRAM_CHAT_<TEAM>` |
| Onboarding steps | the Sheet's own rows/columns, not code |

For example: a **QSR/cafe chain** (fryer/espresso faults, ingredient reorders), a **salon chain**
(styling equipment, retail reorders, service training), or a **retail/pharmacy chain**
(POS/scanner faults, stock reorders) — same confirm-then-act flow throughout.

## Deploy

Live on Cloud Run as one service in `asia-south1`, built from the `Dockerfile` — one Express
server serves the built React app, the REST API, and `/ws`. Min and max instances both 1 with
session affinity (voice state lives in that one process) and a 3600s timeout, so the WebSocket
is never cut off mid-call.

`scripts/deploy.sh` enables the required GCP APIs; syncs `GEMINI_API_KEY` (required),
`TELEGRAM_BOT_TOKEN`, and `TICKET_WEBHOOK_SECRET` (optional) into Secret Manager from your local
`.env` — never echoed or passed as a CLI arg; forwards the rest (`MAX_SESSIONS`,
`MAX_SESSION_MINUTES`, Telegram chat ids, the onboarding sheet id, Vertex vars,
`TICKET_WEBHOOK_URL`) as plain env vars; and deploys. `DB_DRIVER=memory` is hardcoded for Cloud
Run, so data auto-seeds on boot and resets on every restart. Safe to re-run any time.

```bash
./scripts/deploy.sh
```

Needs `gcloud` authenticated with a project set and billing linked. Local, no Docker:
`npm run build && npm start` on any Node 22 host with the same `.env`.

## Roadmap

**Near term** — knowledge capture from resolved tickets into the KB; Firestore as the default
persistence layer; adaptive noise-floor calibration for loud stores instead of a fixed
threshold; real order status updates (`dispatched`/`delivered`), not just `placed`.

**Channels** — a WhatsApp calling channel; phone/IVR access; a mobile app.

**Platform** — per-store login and dashboard auth; registering this as an ADK agent in Gemini
Enterprise; Vertex AI as the default auth path; analytics on recurring issues; more Indic
languages beyond Hindi, Hinglish, and English.

**Business** — other franchise, dealer, or field-service networks beyond laundry.

## Limitations

- Live demo data is in-memory and resets on restart/redeploy.
- No auth on the dashboard or voice UI; store and role are picked from a dropdown.
- Language/script matching is enforced by prompt instructions, not a code-level check.
- Noise handling uses one fixed RMS threshold, not per-environment calibration.
- No automatic reconnect if the Gemini Live session drops mid-call.

## Project structure

```
server/src/agent    system prompts and the Gemini tool declarations
server/src/live     the Gemini Live session: audio in, tool calls, audio out, session limits
server/src/tools    the 13 tool implementations (tickets, orders, onboarding, …)
server/src/db       repository layer — memory or Firestore, same interface
server/src/kb       embeds and searches the knowledge base
server/src/notify   Telegram notifications and the outbound webhook
server/src/routes   the REST API behind the dashboard, plus the write rate limiter
web/src             React app: store voice UI + HQ dashboard
kb/                 sample SOP/manual markdown docs (made-up data)
scripts/            ingest, seed, Telegram helpers, the KB eval, deploy.sh
Dockerfile          multi-stage build used for the Cloud Run deploy
```

## Note

All stores, SKUs, manuals, and onboarding data in this repo are made up for the demo — no real
company data or company names are used.

## License

MIT — see [LICENSE](LICENSE).
