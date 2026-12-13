# Awaaz

A Hinglish voice agent that answers store staff from company SOPs and turns problems into
tickets and orders for the right HQ team.

Built for the "Build with Google Gemini" hackathon (Voice-Powered Enterprise Knowledge &
Decision Agent).

- Live demo: [https://awaaz-998970372564.asia-south1.run.app](https://awaaz-998970372564.asia-south1.run.app)
  — add `/store` for the voice UI, `/dashboard` for the HQ view. Use headphones; allow mic access.
- Demo video: _add link_
- Prototype deck: _add link_
- Screenshot: `assets/screenshot.png` _(add it)_

## Quick start (fork & run)

Prerequisites: Node 22.

```bash
git clone <your-fork-url>
cd Awaaz
npm install
npm install --prefix web
cp .env.example .env
```

Open `.env` and fill in what you need. **The only variable required to run at all is
`GEMINI_API_KEY`** — everything else has a working default or is optional.

| Variable | Required? | What it does | Where to get it |
|---|---|---|---|
| `GEMINI_API_KEY` | **Required** | Gemini Live + embeddings access | [Google AI Studio](https://aistudio.google.com) → Get API key |
| `LIVE_MODEL` | Optional, defaulted | Gemini Live model id for the voice session | Pre-filled in `.env.example` |
| `EMBED_MODEL` | Optional, defaulted | Gemini embedding model id for KB search | Pre-filled in `.env.example` |
| `PORT` | Optional, default `8080` | Server port | — |
| `DB_DRIVER` | Optional, default `memory` | `memory` (resets on restart) or `firestore` | — |
| `GCP_PROJECT_ID` | Optional | Firestore project id | Only needed if `DB_DRIVER=firestore` |
| `TELEGRAM_BOT_TOKEN` | Optional | Enables HQ notifications | [@BotFather](https://t.me/BotFather) on Telegram |
| `TELEGRAM_CHAT_TECH` / `_SUPPLY` / `_DESIGN` / `_TRAINING` / `_SOFTWARE` | Optional | Per-team chat id for routing | `npm run tg:ids` after adding the bot to each chat |
| `TELEGRAM_CHAT_DEFAULT` | Optional | Fallback chat id | Same as above |
| `ONBOARDING_SHEET_ID` | Optional | COO onboarding tracker | The id segment in the Google Sheet's URL |
| `ONBOARDING_SHEET_GID` | Optional, default `0` | Which tab of the sheet | The `gid=` value in the sheet tab's URL |
| `TICKET_WEBHOOK_URL` | Optional | Enables the outbound ticket/order webhook | Your own endpoint, e.g. a Google Apps Script web app URL |
| `TICKET_WEBHOOK_SECRET` | Optional | Shared secret sent as the `X-Webhook-Secret` header | Any random string you also check on the receiving end |
| `MAX_SESSIONS` | Optional, default `5` | Max concurrent Gemini Live sessions server-wide | — |
| `MAX_SESSION_MINUTES` | Optional, default `5` | Hard cap on one voice session's length | — |

Start the server and the web app in two terminals:

```bash
npm run dev       # server on http://localhost:8080
npm run dev:web   # Vite dev server, usually http://localhost:5173
```

Open the Vite URL, then `/store` (store staff voice UI) or `/dashboard` (HQ dashboard). On
`/store`, try saying:

- "Dryer error E4 check kaise karein?"
- "Bleach 10L order karna hai"
- "Washer 1 leak kar raha hai"

### Optional: Telegram

Create a bot with [@BotFather](https://t.me/BotFather) and copy its token into
`TELEGRAM_BOT_TOKEN`. Add the bot to each HQ team's Telegram chat, then run `npm run tg:ids` to
print recent chats and their ids and copy each into `TELEGRAM_CHAT_<TEAM>`. Run `npm run tg:test`
to confirm it works.

### Optional: Google Sheet (COO onboarding tools)

Create a sheet with columns `storeId, storeName, city, step, ownerTeam, status, pendingSince,
notes`, and share it as "anyone with the link can view" — `server/src/tools/onboarding.js`
fetches it as a public CSV. Copy the sheet id and the tab's `gid` from its URL into
`ONBOARDING_SHEET_ID` / `ONBOARDING_SHEET_GID`.

### Optional: Ticket/order webhook

If `TICKET_WEBHOOK_URL` is set, Awaaz POSTs a JSON event to it whenever a ticket is created,
a ticket's status changes, an order is placed, or a human callback is requested
(`server/src/notify/webhook.js`) — in addition to the Telegram notification, not instead of it.
It's fire-and-forget with a 5s timeout and one retry, so a slow or unreachable endpoint never
delays the voice reply. If `TICKET_WEBHOOK_SECRET` is also set, it's sent as an `X-Webhook-Secret`
header so your endpoint can verify the request came from Awaaz.

Example payload (`ticket_created`):

```json
{
  "event": "ticket_created",
  "timestamp": "2026-12-12T10:15:00.000Z",
  "ticketId": "T-1042",
  "store": { "storeId": "212", "name": "QuickDry Laundry Hub", "city": "Pune" },
  "team": "tech",
  "category": "dryer_fault",
  "priority": "medium",
  "summary": "Dryer E4, filter cleaned but still no heat",
  "status": "open",
  "handoff": false,
  "createdAt": "2026-12-12T10:15:00.000Z"
}
```

A minimal receiver as a Google Apps Script web app, appending each event as a row in a Sheet
(create a tab named "Webhook Log" first, then Extensions → Apps Script, paste this, Deploy →
New deployment → Web app, execute as yourself, access "Anyone", and put the deployment URL in
`TICKET_WEBHOOK_URL`):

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

Apps Script web apps can't read custom request headers, so `doPost` above has no way to check
`X-Webhook-Secret` — if you use Apps Script as the receiver, either leave `TICKET_WEBHOOK_SECRET`
unset, or verify a token passed in the JSON body instead. The header check is meant for a real
server endpoint you control.

### Optional: Firestore

`gcloud auth application-default login`, create a Firestore database (Native mode) in a GCP
project, then set `DB_DRIVER=firestore` and `GCP_PROJECT_ID=<your-project-id>` in `.env`. Run
`npm run seed` to populate sample data (in-memory mode seeds itself instead).

## The problem

Multi-store franchise networks mostly run frontline support through one WhatsApp group per
store, with every HQ team head sitting in all of them. Messages are unstructured text, so the
same question gets asked repeatedly, nothing routes to the right team automatically, and
nothing is tracked once sent — an urgent machine fault can sit buried under chit-chat for hours.
On top of that, the manuals staff need are written in English, while staff speak Hindi or
Hinglish on the floor, so existing knowledge often doesn't reach the people who need it. This
repo demos the idea on a laundry franchise with about 900 stores (all names, SKUs, and store
data are made up).

## Why I built this

_Add your own note here — what made you want to build this, in your own words._

## The solution — what I built

- **Real-time voice with interruption** — mic audio streams to a Gemini Live session over
  WebSocket; the server's `interrupted` event tells the browser to clear its playback queue the
  instant the user talks over the agent (`server/src/live/session.js`, `web/src/lib/audio.js`).
- **Hinglish / Hindi / English** — the system prompt makes the agent match the user's language
  and script on every turn, not just the first one (`server/src/agent/prompt.js`).
- **Cross-language retrieval with citations** — `search_knowledge` always queries in English
  against embedded English SOPs, and the agent must name its source (e.g. "dryer manual, page
  3") before answering, never inventing a fix (`server/src/kb/search.js`).
- **Actions** — tickets, supply orders, human callbacks, and COO nudges are real writes to the
  database that also notify the right HQ team on Telegram (`server/src/tools/`).
- **Spoken read-back before every action** — ticket/order/callback/nudge tools return
  `needs_confirmation` with a readback first, and only create something once called again with
  `confirmed: true`.
- **Human hand-off** — `request_human_callback` opens a high-priority ticket with
  `handoff: true` and notifies HQ immediately, for anger, policy questions, or a KB search that
  found nothing twice in a row.
- **Safety handling** — on a hazard, the agent gives safety instructions first, then calls the
  callback tool with `confirmed: true` right away, the one case that skips the read-back step.
- **Visible latency** — the browser shows a live "last / avg" badge timed from end-of-speech to
  first audio chunk; the same samples roll into avg/p90 on the dashboard (`web/src/lib/latency.js`).
- **HQ dashboard** — KPI cards, tickets/orders panels, and a live interaction feed, polling the
  same REST API the voice agent's tools use (`web/src/pages/Dashboard.jsx`).
- **COO onboarding view** — a COO can ask by voice which new-store step is stuck and nudge the
  owning team, and see the same data as a table on the dashboard (`OnboardingPanel.jsx`).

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
  Tools --> Telegram["Telegram Bot API"]
  Server -- "audio + text + action events" --> Browser
  DB --> REST["REST API /api/*"]
  REST --> Dashboard["HQ Dashboard (React)"]
```

**One voice turn, step by step:**

1. The browser records the mic, converts it to 16kHz PCM, and streams base64 chunks over the
   `/ws` WebSocket (`web/src/lib/audio.js`).
2. The server forwards audio into a per-connection Gemini Live session carrying a role-specific
   system prompt and tool list (`server/src/live/session.js`).
3. For an SOP question, Gemini calls `search_knowledge`, which embeds the query and ranks it
   against the pre-embedded KB (`server/src/kb/search.js`).
4. For an action, Gemini calls a tool like `create_ticket`; the handler validates, checks for a
   confirm step, and writes through the DB repo layer.
5. On an actual create, the tool fires a Telegram message to the owning team
   (`server/src/notify/telegram.js`) — fire-and-forget, never blocking the voice reply.
6. The result goes back to Gemini, which replies with audio plus short text events the browser
   renders as chat bubbles and action cards.
7. The same REST endpoints behind these tools (`server/src/routes/index.js`) also feed the HQ
   dashboard, polling every few seconds.

### The 13 tools

Split into a store tool set and a smaller COO tool set (`server/src/agent/tools.js`).

| Tool | Role | What it does | Guard in code |
|---|---|---|---|
| `search_knowledge` | Store | Embeds the query and returns the top 3 KB chunks by cosine similarity | Read-only; model must cite the returned source |
| `create_ticket` | Store | Creates a ticket routed to an HQ team | Confirmation read-back + duplicate check (same category, same store, within 24h) |
| `get_catalog` | Store | Lists chemical/consumable products with units and limits | Read-only |
| `update_order_draft` | Store | Adds/removes/sets items in the store's in-progress order draft | Validation — resolves item name/alias/typo via `catalog.js`, enforces `maxQtyPerOrder` per item |
| `get_order_draft` | Store | Returns the current draft | Read-only; acts as the agent's memory of the order so far |
| `place_supply_order` | Store | Places the current draft as a real order, then clears it | Confirmation read-back; rejects if the draft is empty |
| `get_ticket_status` | Store | Returns this store's open/assigned tickets | Read-only |
| `log_outcome` | Store | Records whether a KB answer actually solved the issue | Validation — outcome must be `self_served` or `unresolved` |
| `request_human_callback` | Store | Escalates to a human: high-priority ticket with `handoff: true`, immediate HQ notification | Confirmation read-back, except `reason: "safety"` which bypasses confirmation and fires immediately |
| `get_onboarding_status` | COO | Reads the onboarding Google Sheet; returns one store's blocking step or every store with a pending step | Read-only; returns known store IDs on a not-found lookup |
| `nudge_team` | COO | Sends a Telegram reminder to the team that owns a stuck onboarding step | Confirmation read-back; rejects if the step doesn't exist or is already done |
| `list_tickets` | COO | Lists tickets across stores, filtered by status/team/store | Validation — filters checked against fixed enums |
| `get_metrics_summary` | COO | Self-serve rate, ticket rate, callback count, avg/p90 latency, open tickets, orders today | Read-only; same function backs `GET /api/metrics` |

### Data model

Entities live behind one repository interface (`server/src/db/index.js`), either in-process
(`memory.js`) or in Firestore (`firestore.js`) — see `server/src/db/README.md` for the full
schema.

- **stores** — `storeId, name, city, ownerName`. Seeded, not created at runtime.
- **tickets** — `ticketId, storeId, team, category, summary, priority, status, handoff, createdAt, resolvedAt`.
- **orders** — `orderId, storeId, items: [{sku, name, qty}], status, createdAt`.
- **interactions** — `interactionId, storeId, query, language, outcome, sources, latencyMs, createdAt`.
- **orderDrafts** — one in-progress cart per `storeId`, built up across turns, cleared on placing.

### Metrics

`server/src/tools/getMetricsSummary.js` computes these from the `interactions` log, shared by
the `get_metrics_summary` voice tool and `GET /api/metrics`. **Self-serve rate** is the share of
logged interactions with outcome `self_served` (user confirmed the KB answer fixed it).
**Latency** is timed in the browser from end-of-speech (mic volume drop) to the agent's first
audio chunk (`web/src/lib/latency.js`), sent to the server per-turn, and reported as avg/p90.

_Add your real numbers here once you've run a demo session and checked the dashboard._

## Works for any franchise

Nothing in the voice pipeline or confirm-then-act logic is laundry-specific. Swapping to another
franchise is a content change, not a code change:

| To change | Edit this |
|---|---|
| Knowledge base (SOPs, manuals) | `kb/*.md` |
| Products / SKUs | `server/src/tools/catalog.js` |
| Business wording the agent uses | `server/src/agent/prompt.js` |
| Store list | `server/src/db/seedData.js` |
| HQ team names (ticket routing + Telegram) | the `team` enums in `server/src/agent/tools.js` and `server/src/tools/*.js`, plus `TELEGRAM_CHAT_<TEAM>` in `.env` |
| Onboarding steps | the Google Sheet's own rows/columns, not code |

For example:

- **QSR / cafe chain** — fryer or espresso machine faults instead of dryer/washer errors,
  ingredient and packaging reorders instead of chemicals, same POS issue flow.
- **Salon chain** — styling equipment faults, retail product reorders, staff training on
  services instead of laundry SOPs.
- **Retail / pharmacy chain** — POS/scanner faults, stock reorders (FMCG or medicines), and
  compliance/training questions routed the same way.

## Deploy

Live on Cloud Run as one service in `asia-south1`, built straight from the `Dockerfile` in
this repo — a single Express server serves the built React app, the REST API, and the `/ws`
WebSocket. `GEMINI_API_KEY` and `TELEGRAM_BOT_TOKEN` live in Secret Manager and are mounted as
env vars at runtime; `DB_DRIVER=memory` on Cloud Run too, so the database auto-seeds on boot
and resets whenever the service restarts. The service runs with min and max instances both set
to 1 with session affinity on (state lives in that one process) and a 3600s request timeout,
so the long-lived WebSocket connection is never cut off mid-conversation.

Deploying (or redeploying) is one command:

```bash
./scripts/deploy.sh
```

It needs `gcloud` already authenticated with a project set and billing linked. It reads your
local `.env`, syncs `GEMINI_API_KEY`/`TELEGRAM_BOT_TOKEN` into Secret Manager, enables the
required APIs, and deploys — safe to re-run any time, it just rolls out a new revision. It
prints the service URL when it's done.

### Optional: Vertex AI instead of a Gemini API key

Set `GOOGLE_GENAI_USE_VERTEXAI=true` plus `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION` in
`.env` to route both the Live session and embeddings through Vertex AI instead
(`server/src/genaiClient.js`). Off by default — the Gemini API key is still the default path.

For local dev without Docker, the manual equivalent is:

```bash
npm run build
npm start
```

on any Node 22 host with the same `.env` variables set.

## Next phase (roadmap)

- A WhatsApp calling channel, so staff aren't limited to the browser mic.
- More Indic languages beyond Hindi, Hinglish, and English.
- Per-store login and dashboard auth, instead of picking a store from a dropdown.
- Analytics on recurring issues, to see which fault or question keeps coming back.
- Knowledge capture from resolved tickets, feeding fixes back into the KB.
- More franchise-ops coverage — legal and franchise-sales questions, currently routed to a human.

## Limitations

- No auth on the dashboard or the voice UI today — store and role are picked from a dropdown.
- Gemini Live session length is bounded by the API's own limits; reconnects stitch in recent
  context but don't resume the exact same session.
- Free-text item matching (`catalog.js`) is fuzzy; unusual phrasing can land on a suggestion
  list instead of an exact match.
- Live demo uses in-memory data, so it resets when the service restarts.

## Project structure

```
server/src/agent   system prompts and the Gemini tool declarations
server/src/live    the Gemini Live session: audio in, tool calls, audio out
server/src/tools   the 13 tool implementations (tickets, orders, onboarding, …)
server/src/db      repository layer — memory or Firestore, same interface
server/src/kb      embeds and searches the knowledge base
server/src/notify  Telegram notifications
server/src/routes  the REST API behind the dashboard
web/src            React app: store voice UI + HQ dashboard
kb/                sample SOP/manual markdown docs (made-up data)
scripts/           one-off CLI tools: ingest, seed, Telegram helpers, deploy.sh
Dockerfile         multi-stage build used for the Cloud Run deploy
```

## Note

All stores, SKUs, manuals, and onboarding data in this repo are made up for the demo — no real
company data or company names are used.

## License

MIT — see [LICENSE](LICENSE).
