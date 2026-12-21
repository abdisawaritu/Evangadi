# ChatGPT Clone — Frontend

React 19 + Vite 8 single-page app. It needs the backend API (see `../chatgpt-clone-backend`).

## Setup

```bash
npm ci
cp .env.example .env     # optional; Windows: copy .env.example .env
npm run dev              # http://localhost:5173
```

| Variable | Default | |
|----------|---------|---|
| `VITE_API_URL` | `http://localhost:3000/api` | base URL of the backend API. Public and compiled into the bundle at **build** time — never put a secret here |

The backend only accepts browser origins listed in its `CORS_ORIGIN` (defaults cover `localhost`/`127.0.0.1` on ports 5173 and 4173).

## Scripts

| Script | What it does |
|--------|--------------|
| `npm run dev` | dev server with hot reload |
| `npm run build` | production build to `dist/` (static files; set `VITE_API_URL` first) |
| `npm run preview` | serve `dist/` locally (port 4173) |
| `npm run lint` | ESLint (ignores `dist`, `.e2e-dist`, the stale nested `frontend/` copy and `__MACOSX`) |
| `npm test` / `npm run test:watch` | 119 unit and component tests (vitest + jsdom + Testing Library) |
| `npm run check` | lint + tests + build — run this before every commit / in CI |
| `npm run test:e2e` | 51 browser checks in real Chrome (see below) |
| `node scripts/import-check.js` | verifies every relative import matches the file's exact on-disk casing (catches bugs that only appear on Linux) |

## What the UI does

- **Sidebar:** New chat, Search chats (server-side, titles and message text, debounced), rename and delete (with confirmation), "Load more". Collapses on desktop; becomes an off-canvas drawer at 768 px and below (Escape or backdrop closes it).
- **Chat:** optimistic user bubble, typing indicator, per-message Copy, Markdown with GitHub tables, syntax-highlighted code with a Copy button (the highlighter loads only when a reply contains code), links open in a new tab, raw HTML is never rendered.
- **Composer:** Enter sends, Shift+Enter adds a line, character counter and limit, **attach** text/code files (≤ 200 KB each, ≤ 5; images and PDFs are refused with an explanation), **microphone** dictation via the browser's Web Speech API (Chrome, Edge, Safari; where unsupported the button explains why instead of failing silently).
- **Model selector** appears when the backend lists more than one model (`GEMINI_MODELS`); the choice is saved per chat.
- **Failures:** a failed send keeps your text, shows the reason, and offers **Retry** (stored exactly once) or **Edit**; a chat that cannot be loaded shows "Try again" instead of looking empty.
- **Remembered:** the last open chat (browser `localStorage`, key `chatgpt-clone:active-chat`).

## Source layout

```
src/App.jsx                 page shell; wires sidebar, header, list, composer
src/hooks/useChatApp.js     all chat state (view, thread, outbox/retry, search, race-safe async results)
src/api/client.js           the only code that talks to the backend (+ ApiError)
src/components/             SideBar, ChatHeader, MessageList, ChatMessage, ChatInput, Markdown, CodeBlock,
                            CopyButton, ConfirmDialog   (each with a CSS module and tests)
src/utils/                  attachments, speech, clipboard, language, clientId
src/test/                   test setup and an in-memory fake API
e2e/                        browser tests (run.mjs), shared helpers, live-smoke.mjs
scripts/import-check.js     import-casing checker
```

## Browser end-to-end tests

`npm run test:e2e` builds the production bundle, starts the real Express app (with a **scripted fake AI**, so no key or quota) on port 3100 and the built site on 4173, then drives Chrome through desktop flows, six viewport widths (1440 to 375 px), touch/phone flows, microphone, API security and an axe-core accessibility audit. It needs:

- Chrome/Chromium (found automatically, or set `CHROME_PATH`);
- a **disposable, already migrated** MySQL database (never your real one): `E2E_DB_HOST E2E_DB_PORT E2E_DB_USER E2E_DB_PASSWORD E2E_DB_NAME` (it refuses port 8889). Migrate it first with `npm run migrate` in the backend using the same settings.

```bash
docker run -d --name e2e-mysql -e MYSQL_ROOT_PASSWORD=secret -e MYSQL_DATABASE=scratch -p 33057:3306 mysql:5.7
# backend: DB_HOST=127.0.0.1 DB_PORT=33057 DB_USER=root DB_PASSWORD=secret DB_NAME=scratch npm run migrate
E2E_DB_HOST=127.0.0.1 E2E_DB_PORT=33057 E2E_DB_USER=root E2E_DB_PASSWORD=secret E2E_DB_NAME=scratch npm run test:e2e
```

`E2E_ONLY=B,C` runs chosen groups (A desktop, B layout, C phone, D mic, E API, F accessibility, G slow font host). The run deletes only the chats it created and saves screenshots to `e2e/screenshots/` (git-ignored).

`e2e/live-smoke.mjs` is a separate **opt-in** check against your real backend, database and Gemini key. It spends exactly two real model calls and leaves one clearly named chat ("QA live check (safe to delete)…") in the database:

```bash
# backend running, and a build served on :4173  (npm run build && npm run preview -- --host localhost --port 4173)
LIVE_OK=1 LIVE_API=http://localhost:3000/api LIVE_WEB=http://localhost:4173 node e2e/live-smoke.mjs
```

## Notes

- `__MACOSX/` and the nested `frontend/` folder are leftovers from the original zip; they are ignored by lint and tests and can be deleted once you approve (see `../PROJECT_FIXING_REPORT.md`).
- `npm audit --omit=dev` reports 0 vulnerabilities. Remaining advisories are in dev tooling only (vite, eslint) and were not force-upgraded.
- Voice dictation, real-device touch behaviour and Safari/Firefox were not verified; details in `../TESTING_REPORT.md`.
