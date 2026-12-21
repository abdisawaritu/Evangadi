# ChatGPT Clone

A ChatGPT-style chat app: React + Vite frontend, Express API, MySQL storage, Google Gemini as the model.

- Multiple conversations (New chat, search, rename, delete), history that survives reloads
- Markdown replies (tables, syntax-highlighted code, copy buttons), emoji-safe storage (utf8mb4)
- Per-chat model selector, text/code file attachments, voice dictation, responsive layout (desktop / tablet / phone)
- Clear loading, error (with Retry) and empty states; keyboard and screen-reader friendly

```
chatgpt-clone/
├── chatgpt-clone-backend/    Express 5 API, MySQL migrations, tests      -> its own README
├── chatgpt-clone-frontend/   React 19 + Vite 8 app, unit and browser tests -> its own README
├── PROJECT_ASSESSMENT_REPORT.md   the original audit (29 issues)
├── PROJECT_FIXING_REPORT.md       status of every issue + what you must decide
└── TESTING_REPORT.md              what was tested, how, and what was NOT verified
```

## Requirements

| | |
|---|---|
| Node.js | 22 or newer (developed on 24) |
| MySQL | 5.7+ or 8.x, reachable from the backend |
| Gemini API key | free key from <https://aistudio.google.com/apikey> |
| Browser | any current Chrome / Edge / Safari / Firefox (voice dictation needs Chrome, Edge or Safari) |

## Quick start (local)

**1. Database.** Create an empty database with a user that has all privileges on it (the app never creates databases):

```sql
CREATE DATABASE `chatgpt-clone` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

**2. Backend.**

```bash
cd chatgpt-clone-backend
npm ci
cp .env.example .env          # Windows: copy .env.example .env   then edit .env: DB_* and GEMINI_API_KEY
npm run migrate               # creates the tables (and imports data from the old single-table layout, if present)
npm start                     # http://localhost:3000   (npm run dev restarts on file changes)
```

**3. Frontend** (second terminal).

```bash
cd chatgpt-clone-frontend
npm ci
npm run dev                   # http://localhost:5173
```

Open <http://localhost:5173>. The frontend talks to `http://localhost:3000/api` unless you set `VITE_API_URL` (see below).

> If port 3000 is already used by something else (a different dev server, for example), set `PORT=3200` in the backend `.env` and `VITE_API_URL=http://localhost:3200/api` in `chatgpt-clone-frontend/.env`, then restart both.

## Configuration

Backend (`chatgpt-clone-backend/.env`, template: `.env.example`). Only the first group is required.

| Variable | Default | Meaning |
|----------|---------|---------|
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | localhost / 3306 / root / empty / chatgpt-clone | MySQL connection |
| `GEMINI_API_KEY` | required | your key — never commit `.env` |
| `GEMINI_MODEL` | built-in default | default model id |
| `GEMINI_MODELS` | only the default | comma-separated extra model ids users may pick in the header dropdown. List only ids your key can use |
| `PORT` | 3000 | API port |
| `CORS_ORIGIN` | localhost/127.0.0.1 on 5173 and 4173 | comma-separated browser origins allowed to call the API. **Set it to your site URL in production** |
| `TRUST_PROXY` | off | set (e.g. `1`) behind a reverse proxy so rate limits see real client IPs |
| `MAX_MESSAGE_CHARS` | 32000 | longest message accepted |
| `CHAT_HISTORY_MESSAGES` | 24 | how many earlier messages of the same chat are sent to the model |
| `RATE_LIMIT_CHAT_PER_MINUTE` / `RATE_LIMIT_API_PER_MINUTE` | 20 / 300 | per-IP limits |
| `GEMINI_TIMEOUT_MS` `GEMINI_REQUEST_BUDGET_MS` `GEMINI_MAX_RETRIES` `GEMINI_MAX_OUTPUT_TOKENS` | 25000 / 60000 / 2 / 8192 | provider timeout, total budget, retries (only for 429/503/network), reply size |

A malformed number (for example `PORT=abc`) stops the server at startup with a message naming the variable.

Frontend (`chatgpt-clone-frontend/.env`, template: `.env.example`): `VITE_API_URL` — base URL of the API, default `http://localhost:3000/api`. It is baked into the bundle at **build** time and is public, so never put secrets in it.

## API summary

All responses are `{ "success": true, "data": … }` or `{ "success": false, "message": "…", "code": "…" }`.

| Method & path | Purpose |
|---------------|---------|
| `GET /api/health` | liveness + database check |
| `GET /api/chat/config` | models, default model, message limit, request budget |
| `GET /api/chat/conversations?q=&limit=&offset=` | list / search chats (title and message text) |
| `POST /api/chat/conversations` | create an empty chat |
| `GET /api/chat/conversations/:id` | one chat with its messages |
| `PATCH /api/chat/conversations/:id` | rename / change model |
| `DELETE /api/chat/conversations/:id` | delete a chat and its messages |
| `POST /api/chat/messages` | send a message `{ content, conversationId?, clientId?, model? }` — creates the chat if `conversationId` is omitted; resending the same `clientId` never stores twice |

> **Changed from the original app:** `GET /api/chat/conversations` used to return every message and `POST /api/chat/conversations` used to send a message. Messages now belong to chats; sending is `POST /api/chat/messages`. Only the bundled frontend used the API.

## Tests

```bash
cd chatgpt-clone-backend  && npm test                  # 91 tests, no database or key needed
cd chatgpt-clone-frontend && npm run check             # lint + 119 tests + production build
```

Real-MySQL integration tests and the browser end-to-end suite (50 checks, real Chrome) need a **disposable** MySQL database — see the two package READMEs and `TESTING_REPORT.md`. Nothing in the test tooling touches your normal database unless you point it there.

## Production build and deployment notes

```bash
# backend
cd chatgpt-clone-backend && npm ci --omit=dev && npm run migrate && NODE_ENV=production npm start

# frontend (static files in dist/ - serve with any static host; SPA fallback not needed, there is one page)
cd chatgpt-clone-frontend && npm ci && VITE_API_URL=https://api.example.com/api npm run build
```

- The server refuses to start while migrations are pending and prints the command to run.
- Put the API behind HTTPS and a reverse proxy; set `TRUST_PROXY`, `CORS_ORIGIN` and use a strong DB password.
- **There is no authentication.** Anyone who can reach the API can read and delete every chat. Fine on localhost; decide on an auth model before exposing it publicly (see `PROJECT_FIXING_REPORT.md`, BE-07).
- Paths and imports are case-exact and checked automatically, so the project builds on Linux/CI as well as Windows/macOS.

## Upgrading from the original single-table database

The original app kept every message in one table named `conversations`. `npm run migrate` detects that old layout, writes a JSON backup to `chatgpt-clone-backend/backups/` (git-ignored), renames the old table to `legacy_messages` (never dropped), and imports its rows into one chat called "Imported history", verifying the row count and a checksum. `npm run migrate:rollback` restores the old layout without deleting anything.

## Known limitations

See `PROJECT_FIXING_REPORT.md` ("Blocked items", "Not verified") and `TESTING_REPORT.md` section 7. In short: no authentication; real-provider failure handling and real microphone input are unverified; UI tested in headless Chrome only; two folders of repository junk (`chatgpt-clone-frontend/__MACOSX`, `chatgpt-clone-frontend/frontend`) await your approval to delete.
