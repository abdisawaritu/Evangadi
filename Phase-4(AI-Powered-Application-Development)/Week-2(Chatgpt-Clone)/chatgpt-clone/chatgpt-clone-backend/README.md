# ChatGPT Clone — Backend

Express 5 API that stores chats in MySQL and answers with Google Gemini. ES modules, Node 22+.

## Setup

```bash
npm ci
cp .env.example .env     # Windows: copy .env.example .env   - then fill in DB_* and GEMINI_API_KEY
npm run migrate          # create / upgrade the tables
npm start                # or: npm run dev   (restarts on change)
```

The database itself must already exist (utf8mb4) and the user needs privileges on it — the app never creates databases:
`CREATE DATABASE \`chatgpt-clone\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`

All variables are documented in `.env.example` and in the root README. `.env` is git-ignored; secrets are never logged.

## Scripts

| Script | What it does |
|--------|--------------|
| `npm start` / `npm run dev` | run the API (`server.js`) |
| `npm run migrate` | apply pending migrations (advisory-locked, re-runnable, backs up legacy data first) |
| `npm run migrate:rollback` | restore the old single-table layout **without deleting anything** (new tables are renamed `*_v2`) |
| `npm test` | 91 unit + HTTP tests; no database, no API key, no network |
| `npm run test:db` | 13 real-MySQL integration tests — **opt-in**, see below |

## Layout

```
server.js                  entry: load config, check DB + migrations, listen
src/app.js                 Express app factory (helmet, CORS, rate limits, routes, error handler)
src/api/chat/              routes -> controller -> validation -> service -> repository / ai
  ai/gemini.client.js      Gemini wrapper: timeout, total budget, retries (429/503/network), safe errors
  repository/              all SQL (parameterised); transactions
src/middleware/            rate limits, central error handler (safe JSON envelope)
config/env.js              the only place that reads environment variables (validated)
config/ai.config.js        the system prompt (programming-assistant scope rule)
db/schema.sql              single source of truth for a fresh install
db/migrations/             versioned migrations (001 = conversations + messages + import of the old table)
db/migrate.js, rollback.js
test/                      node:test suites
test-support/              fakes, e2e-server.js (TEST ONLY), import-check.js
docs/learning-notes/       old scratch file moved here from index.js (kept, not deleted)
```

## Data model

`conversations(id, title, model, created_at, updated_at)` 1—N `messages(id, conversation_id → ON DELETE CASCADE, role, content MEDIUMTEXT, prompt_tokens, completion_tokens, client_id UNIQUE, legacy_id, created_at)`; every table is `utf8mb4_unicode_ci`, so emoji and any Unicode are stored exactly. `schema_migrations` records applied migrations. A reply is generated first and then the user + assistant messages are saved in **one transaction**, so a failed call never leaves a half-saved exchange; `client_id` makes a retried send idempotent.

## Upgrading an existing database

The original app kept every message in one table named `conversations`. `npm run migrate` on a database that still has that old layout writes a JSON backup in `backups/` (git-ignored — it contains your chats), renames it to `legacy_messages`, creates the new `conversations` (chats) and `messages` tables, imports every old row into one chat "Imported history", and verifies the row count and a checksum before finishing. Run it twice and the second run does nothing. `legacy_messages` and the backup are yours to delete once you are satisfied.

## Testing

```bash
npm test                                         # always safe

# Real MySQL (use a DISPOSABLE database - the tests create and then remove their own rows, but still):
npm run migrate                                  # with DB_* pointing at that database
RUN_DB_TESTS=1 npm run test:db                   # bash;  PowerShell: $env:RUN_DB_TESTS=1; npm run test:db
```

The DB tests require a strict `sql_mode` (the MySQL default) and fail with a clear message otherwise.
`test-support/e2e-server.js` is used by the frontend's browser tests: the real app and real MySQL, with a scripted fake AI. It never reads `.env` and refuses port 8889 (the usual MAMP MySQL) unless explicitly overridden.

## Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| `Database migrations are pending. Run: npm run migrate` | exactly that |
| `Port 3000 is already in use` | another program owns it; set `PORT` in `.env` (and `VITE_API_URL` in the frontend) |
| `Cannot connect to MySQL …` / access denied | check `DB_*`; the message never prints the password |
| `GEMINI_API_KEY is required` | add it to `.env` |
| "The AI service is busy right now" | provider 429/503 after retries; try again. Nothing was saved |
| `FOO must be a whole number …` at startup | a numeric variable is set to something that is not a number |
| Requests to `localhost:3000` return an HTML page | something else is listening on that port — use another `PORT` |

## Known limitations

No authentication or per-user isolation (anyone who can reach the API sees all chats) — the deployment target decides the right model; see `../PROJECT_FIXING_REPORT.md` (BE-07). Rate limiting is per IP and in memory (single instance).
