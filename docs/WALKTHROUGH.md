# Awaaz — Code Walkthrough

A plain-English guide to every file in this project, so you can explain the code yourself.
Read the "Request flow" section first — it tells the story of one voice exchange end to end —
then use the file list below as a reference for any specific piece.

## Request flow: mic → Gemini → tool → DB → Telegram → dashboard

1. **Mic capture** (`web/src/lib/audio.js`, `pcm-recorder-worklet.js`). The browser records
   your mic, converts it to 16kHz 16-bit PCM in small chunks, and encodes each chunk as base64.
2. **Over the wire** (`web/src/lib/socket.js` → `server/src/index.js`). Each audio chunk is sent
   as a WebSocket message (`{type:"audio", data}`). The server reads the `storeId`/`role` off
   the connection URL once, then forwards every audio chunk straight to Gemini.
3. **Gemini Live session** (`server/src/live/session.js`). This is the brain of the app. It
   opens one Gemini Live connection per browser tab, with a system prompt (`agent/prompt.js`)
   and a list of tools (`agent/tools.js`) it's allowed to call — different ones for store staff
   vs the COO.
4. **Gemini decides to call a tool** — e.g. the user describes a dryer fault. Gemini sends back
   a `toolCall` message naming the function and arguments. `session.js` runs the matching
   function from `server/src/tools/` (e.g. `createTicket.js`).
5. **Tool hits the database** (`server/src/db/`). Tools read/write through a repository layer
   that works identically whether data lives in plain memory (`memory.js`, for local dev) or
   real Firestore (`firestore.js`, for production) — the tool code never knows which one it's
   talking to.
6. **Tool notifies HQ** (`server/src/notify/telegram.js`). When something is actually created
   (a ticket, an order, a callback), the tool also fires a Telegram message to the right team's
   chat — this never blocks the voice reply; it's fire-and-forget.
7. **Result goes back to Gemini**, which turns it into a spoken reply (audio) and a few short
   text events (`agent_text`, `sources`, `action`) the server forwards straight to the browser.
8. **Dashboard** (`web/src/pages/Store.jsx`). The browser plays the audio, prints the
   conversation as chat bubbles, and shows a small "action card" under the agent's message for
   anything concrete that happened (a ticket ID, an order, a callback). Anyone can also check
   `GET /api/metrics` or `GET /api/tickets` directly for a text view of what's happened so far.

## Root

- **CLAUDE.md** — the project brief: what Awaaz is, the tech stack, folder layout, and the
  rules this codebase was built under (no secrets in code, one step at a time, etc).
- **package.json** — the server's dependencies and npm scripts (`npm run dev`, `seed`,
  `ingest`, the Telegram helper scripts).
- **.env.example** — every environment variable the app reads, with blank values, so you know
  exactly what to fill in in your own `.env`.

## scripts/ (one-off command-line tools, not part of the running server)

- **free-port.js** — kills whatever's already listening on the server's port before `dev`/
  `start` runs, so a stale process never blocks a fresh restart.
- **ingest.js** — reads every file in `kb/`, splits it into ~600-character chunks, turns each
  chunk into an embedding via Gemini, and saves the result to `server/src/kb/index.json`. Run
  this whenever you change the KB docs.
- **seed.js** — fills the database with sample stores/tickets/orders. In memory mode this is a
  no-op (the server already seeds itself); it's really for populating a real Firestore project.
- **telegram-chat-ids.js** — asks Telegram for recent messages and prints each chat's name and
  ID, so you can copy the right ID into `.env`.
- **telegram-test.js** — sends one real test message to your default Telegram chat, to confirm
  the bot token and chat ID actually work.

## kb/ (the knowledge base itself — sample SOP documents, not code)

Seven made-up manuals the voice agent searches for answers: **dryer-manual.md** (error codes
E1–E6), **washer-troubleshooting.md** (leaks, drainage, spin, door lock), **ironing-boiler-sop.md**
(startup/shutdown/pressure), **chemical-usage-sop.md** (dosage, stain guide, reorder SKUs),
**pos-software-faq.md** (billing, printer, daily closing), **training-policy.md** (onboarding,
retraining), **past-whatsapp-fixes.md** (real-style Q&A from past support chats). Each has a
title and `## Page N` sections, which is how citations like "dryer manual, page 3" work.

## server/src/ — the backend

- **index.js** — the entry point. Starts Express (REST API) and a WebSocket server (`/ws`) on
  one HTTP server, reads `storeId`/`role` off each new connection, and wires incoming audio/
  latency messages to that connection's Gemini session.

### agent/ — what the AI is told to do

- **prompt.js** — the system prompts. One for store staff (search the KB, confirm before
  creating anything, escalate on safety/anger/policy), one for the COO (onboarding status only,
  short executive answers). Built dynamically per connection so it can mention the actual store.
- **tools.js** — the formal list of functions Gemini is allowed to call, with descriptions and
  parameter schemas (this is what makes Gemini able to call `create_ticket`, not just chat).
  Store sessions get one tool set, COO sessions get a different, smaller one.

### live/ — the realtime connection to Gemini

- **session.js** — opens and manages one Gemini Live connection per browser tab: streams mic
  audio in, streams spoken replies out, runs whichever tool Gemini asks for, and tracks
  per-session state (so an unresolved KB search with no outcome gets logged automatically when
  the user hangs up).

### tools/ — the actual functions Gemini can call

- **catalog.js** — the list of chemical/supply products and their per-order quantity limits.
- **createTicket.js** — creates a support ticket, but only after the confirm-then-act readback
  step, and only if an identical open ticket doesn't already exist for that store today.
- **placeSupplyOrder.js** — validates SKUs/quantities against the catalog and places an order,
  with the same confirm-then-act pattern.
- **getTicketStatus.js** — looks up this store's open and assigned tickets.
- **logOutcome.js** — records whether a KB answer actually solved the problem (self_served) or
  not (unresolved), right after the agent asks "did that fix it?".
- **requestHumanCallback.js** — escalates to a real person: creates a high-priority ticket with
  `handoff: true` and pings HQ on Telegram immediately. Safety issues skip the confirmation step
  entirely; everything else asks first.
- **onboarding.js** — reads the COO's new-store-onboarding Google Sheet (as CSV), figures out
  which step is most overdue per store, and sends a Telegram reminder to the right team when
  asked to nudge one.

### db/ — the data layer

- **index.js** — picks which driver (memory or Firestore) to use based on `DB_DRIVER`, and
  calls its one-time startup `init()`.
- **memory.js** — a plain in-process version of the database (arrays and a Map). Good for
  local development; everything resets on restart.
- **firestore.js** — the real version, backed by Google Cloud Firestore. Same functions, same
  shapes, so nothing else in the app needs to know which one is active.
- **seedData.js** — the made-up sample stores/tickets/orders used by both the memory driver's
  auto-seed and the `seed` script.
- **README.md** — a short reference for the schema (what fields each entity has) and how to
  switch from memory to Firestore.

### kb/ (server-side, not the markdown folder) — turning docs into searchable answers

- **embed.js** — a tiny wrapper around Gemini's embedding model, used by both the ingest script
  and live search so they always embed text the same way.
- **search.js** — loads the pre-computed embeddings from `index.json` and ranks them by
  similarity to whatever the user asked, returning the best few matches with their source page.

### notify/ — talking to Telegram

- **telegram.js** — sends a message to the right team's Telegram chat (by team name, slugified
  into an env var name), and builds the actual message text for new tickets, new orders, status
  changes, and callback requests. Silently skips (never crashes) if no bot token is configured.

### routes/ — the plain REST API

- **index.js** — `GET`/`POST`/`PATCH` endpoints for stores, tickets, orders, interactions, the
  onboarding sheet (debug view), and `/metrics` (self-serve rate, ticket rate, latency, etc).
  This is the same data the voice agent uses, just reachable by browser or `curl` too.

## web/src/ — the frontend

- **App.jsx** — just renders the one page (`Store`).
- **main.jsx** — the standard React entry point that mounts `App` into the page.

### pages/

- **Store.jsx** — the whole UI: role/store pickers, the big mic button, the live conversation
  view with source chips and action cards, the latency badge, and a debug event log.

### lib/ — browser-side building blocks, kept separate from the UI component

- **socket.js** — opens/closes the WebSocket to the server and sends audio/latency messages.
- **audio.js** — turns the mic into 16kHz PCM chunks (via the worklet below) and plays back
  Gemini's 24kHz audio replies in order, with a `clear()` for when the user interrupts.
- **pcm-recorder-worklet.js** — the actual audio-thread code that converts raw mic samples to
  16-bit PCM and measures how loud each chunk is (used for latency detection).
- **latency.js** — watches mic volume to guess when the user stopped talking, starts a timer,
  and stops it on the first reply chunk — that's the number shown as "last/avg" latency.
- **conversation.js** — turns the stream of server events into the list of chat bubbles the UI
  renders (who said what, which sources were cited, which actions happened).
