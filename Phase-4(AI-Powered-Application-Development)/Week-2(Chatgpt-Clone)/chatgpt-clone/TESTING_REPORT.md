# ChatGPT Clone — Testing Report

Everything below was actually run. Where something could **not** be verified, it says so (section 7). Issue statuses live in `PROJECT_FIXING_REPORT.md`.

- **Machine:** Windows 11, Node 24.14.1, headless Google Chrome driven by `puppeteer-core`.
- **Databases:** (a) your real MAMP MySQL 5.7.24 (`chatgpt-clone`, port 8889), (b) a disposable Docker MySQL 5.7 (`mysql57-rehearsal`, port 33057) for destructive/rehearsal/E2E work.
- **Linux:** Docker `node:22-bookworm-slim` with a case-sensitive filesystem (source copy without `.env`, `node_modules` or backups).
- **Real Gemini:** 3 live calls in total (section 4).

## 1. Results at a glance

| Suite | Where / how | Result |
|-------|-------------|--------|
| Backend unit + HTTP tests (`npm test`) | 6 files: validation 13, chat-utils 16, chat-service 19, gemini-client 14, http-api 21, config-and-imports 8 | **91 / 91 pass** |
| Backend real-MySQL integration (`RUN_DB_TESTS=1 npm run test:db`) | 13 tests: strict sql_mode, emoji bytes, atomic save, idempotency, cascade delete, search, pagination, context window… | **13 / 13 pass** on Docker MySQL 5.7 (fresh schema **and** a schema migrated from the legacy table) and on the real MAMP DB (left it unchanged: 1 chat / 48 messages before and after) |
| Frontend lint (`npm run lint`) | ESLint 10 | **clean (exit 0)** |
| Frontend unit/component tests (`npm test`) | vitest + jsdom + Testing Library, 9 files: App 14, useChatApp 22, ChatInput 18, SideBar 15, ChatMessage 13, MessageList 8, utils 18, api client 9, import-check 2 | **119 / 119 pass** |
| Frontend production build (`npm run build`) | Vite 8 | **OK** — main bundle 487 kB (155 kB gzip); syntax highlighter is a separate lazy 95 kB chunk |
| Import casing / whitespace check | `node scripts/import-check.js` (also a test) | **OK** |
| Browser E2E (`npm run test:e2e`; its closing line "deleted 13 of 14 chats" is expected — test A08 deletes one chat through the UI, so cleanup gets a 404 for it) | production build + real Express + real MySQL (Docker) + scripted fake AI, real Chrome | **50 / 50 pass** (A desktop flows 23, B layout at six widths 12, C phone/touch 5, D mic 2, E API/security 2, F axe accessibility 5, Z console health 1) |
| Linux check (Docker, case-sensitive FS) | `npm ci`, backend tests, frontend lint/test/build/import-check | **all pass**; re-introducing the old FE-01 casing bug makes `vite build` fail and the checker flag it |
| Live Gemini smoke (`LIVE_OK=1 node e2e/live-smoke.mjs`) | real backend + real MAMP MySQL + real Gemini + real browser | **5 / 5 checks pass** |
| `npm audit --omit=dev` (frontend) | | **0 vulnerabilities** (dev-tool advisories in vite/eslint remain; development-only, not force-fixed) |

Final full re-run after the last code change: frontend lint + 119 tests + build, import check and E2E 50/50 (all exit 0), plus the Linux container re-run (backend 91/91, frontend 119/119, build). The last frontend-only changes (accessibility fix, E2E wait) did not touch the backend; backend 91/91 and DB 13/13 were last run immediately before them and the backend source is unchanged since.

## 2. Coverage of the requested test areas

| Requested area | How it was tested | Verified? |
|----------------|-------------------|-----------|
| Frontend build | `npm run build` on Windows and on Linux (Docker); production bundle is what E2E drives | Yes |
| Backend startup | Real `node server.js` against the real DB ("API ready … db: chatgpt-clone"); failure modes below | Yes |
| Startup failure modes | port already in use, wrong DB password, DB unreachable, pending migration, malformed numeric env (`PORT=abc`, `30OO`, `-1`, `1e3` …): each exits 1 with a clear message that names the variable but not its value; log scan for the real DB password and API key: 0 hits | Yes |
| API | 21 HTTP tests (node:test against the real Express app with a fake repository and fake AI) + curl against the real backend: health, config, list, search, create, rename, delete, send; 400/404/413/429 envelopes, bad JSON, CORS allow/deny + preflight, helmet headers | Yes |
| DB persistence | 13 real-MySQL tests; migration rehearsed on Docker (fresh, legacy, partial/failed-then-resumed, rollback) then run on the real DB with backup, row count and CRC32 checksum equal before/after; browser reload tests read the chat back | Yes |
| Send / receive | E2E A02, A04, A09, A16–A18; live smoke (real model) | Yes (fake AI for most, real Gemini for 3 calls) |
| Emoji | DB hex check (`F0 9F 9A 80` stored), DB tests (ZWJ, flags, math-alphanumerics, 100 KB), E2E A02/A03, **live** reply containing 🚀 😀 stored and reloaded byte-for-byte | Yes |
| Conversation create / switch / history | E2E A05 (new chat has no memory leak; switching shows each chat's own messages), A18 (late reply never lands in another chat), A04 (memory within a chat), real-DB context-window test | Yes |
| Search, rename, delete | E2E A06, A07, A08; DB tests (cascade, LIKE escaping) | Yes |
| Error handling | E2E A09–A12 (5xx then Retry stores once, Edit, history-load failure, backend unreachable), backend envelope tests, safe provider-error mapping tests | Yes (provider errors simulated) |
| Responsive UI | E2E B (1440 / 1024 / 769 / 768 / 480 / 375 px, hostile content: 300-char token, wide code, wide table) and C (touch drawer, Escape, backdrop, rename/delete on phone); screenshots reviewed by eye | Yes (headless Chrome only) |
| Accessibility | axe-core on 5 states (welcome, rich content, error, delete dialog, phone chat + drawer): 0 violations; Testing Library role/name queries; keyboard flows | Automated + keyboard yes; real screen reader no |
| Security | XSS/script/`javascript:` links (unit + E2E A14), SQL via parameters (tests), headers, CORS allow-list, rate limits (HTTP test), body limit, no stack/SQL/provider text in errors, secrets never logged or committed (scan below) | Yes |
| Regression | section 6 | Yes |

## 3. Failures found by testing, and what was done about them

| # | What failed | Root cause | Fix / outcome |
|---|-------------|------------|---------------|
| 1 | `node --test test/db/` failed on Node 24 | directory argument form no longer supported | script uses the glob `"test/db/*.db.test.js"` |
| 2 | DB test depended on strict `sql_mode` silently | tests could pass on a lax server | test now asserts strict mode with a clear message |
| 3 | `PORT=abc` silently fell back to 3000 | lenient number parsing | config fails startup naming the variable; 8 new tests |
| 4 | Unit-test ambiguity (`/Alpha chat/` matched 3 elements; shadowed `rerender`; `upload` ignored by `accept`) | test-code mistakes, not product bugs | tests corrected |
| 5 | E2E first run: 10 failures | (a) the first `h2` was the sidebar's "Chats" — a real **heading-order accessibility defect** → label is now a `<p>` inside a labelled `nav`; (b) selectors matched the typing indicator / sidebar text; (c) triple-click did not select text | product fixed for (a); selectors/helpers fixed for the rest → 45/45 |
| 6 | **Real UI defect seen in a screenshot:** at 375 px table columns collapsed to ~1 character (`overflow-wrap:anywhere`) | CSS | table-cell rule + a width assertion; **mutation-checked** (without the fix B-375b fails with "table columns collapsed to 37px") |
| 7 | "emoji becomes `??`" via curl | Windows curl mangles non-ASCII arguments, not the backend | re-verified from Node: exact round-trip, DB bytes correct |
| 8 | Port 3000 answered with a Next.js page during the live test | another (not mine) process listens on 127.0.0.1/::1 :3000 | I did not touch it; ran my backend on 3200 for the live test |
| 9 | Final re-run: E2E D01 (simulated mic) failed once ("Please" ≠ "Please summarise this") | **test race**: the fake recogniser fires `onresult` outside React, so the text renders a moment later; the assertion read it immediately | test now waits for the value; 3 repeated runs + a full run pass |
| 10 | **axe-core found a real keyboard-access defect:** scrollable code blocks and wide-table wrappers could not be focused, so a keyboard user could not scroll them (WCAG 2.1.1) | missing `tabindex` on scroll containers | `tabIndex=0` on the code `<pre>` and the table wrapper (`role=group`, `aria-label`); 1 new unit test; axe goes from 3 failing states to 0 |
| 11 | Assessment claim BE-13 ("trailing space → `ERR_MODULE_NOT_FOUND` on Linux") did not reproduce | ES-module specifiers drop a trailing space during URL parsing | recorded as a correction; the typo is fixed anyway |

**Mutation checks** (break the guard on purpose, confirm a test catches it, restore): `useChatApp` — view check on a reply, stale list-response check, retry reusing the same `clientId`: each caught by exactly its test. Table CSS: B-375b catches its removal. axe: the same checks failed before the focusable fix and pass after.

## 4. Live checks against the real Gemini API and your real database

Run on port 3200 because something else owns port 3000 here. Real model `gemini-3.5-flash-lite`.

| Call | What | Result |
|------|------|--------|
| 1 | New chat via the browser: "reply with ONE short sentence that contains 🚀 and 😀" | Real reply `Automated response received successfully 🚀 😀.` displayed, stored (message id 91, `F0 9F 9A 80` present), and shown again after a full reload |
| 2 | Same chat: "Which single word did my first message start with?" | `Your first message started with the word "QA".` → conversation memory works with the real model |
| 3 | New chat: "Give me a recipe for injera bread." (regression W5, system-prompt scope rule) | Polite refusal limited to programming/CS scope with an offer to help with code — behaviour unchanged. `config/ai.config.js` is byte-identical to git HEAD |

Token usage was recorded from the real `usageMetadata` (BE-10): 655 prompt / 9 completion and 685 / 10 tokens for the two assistant rows of chat 17; user rows are NULL by design.

**Left in your real database (please review or delete):**

| What | IDs |
|------|-----|
| Chat "QA live check (safe to delete)…" | conversation **17**, messages 90–93 |
| Chat "QA scope check (safe to delete)…" | conversation **18**, messages 94–95 |

Real DB after all testing: `conversations` 3 rows (imported chat 1, QA 17, QA 18) · `messages` 54 rows (48 imported + 6 QA) · `legacy_messages` 48 rows, checksum unchanged (108722447216). Delete with the app's trash button or `DELETE FROM conversations WHERE id IN (17, 18);` (messages cascade). Auto-increment gaps (chat ids 2–16, message ids 69–89) are consumed by the self-cleaning integration tests.

## 5. Secret-handling checks

- `.env` is git-ignored and not tracked (`git ls-files` shows only `.env.example` files).
- Scanned every project file (including built bundles; excluding `node_modules`, `.git` and `.env` itself) for the real DB password and the Gemini API key: the API key matched nothing. The DB password's only matches were coincidental substrings in unrelated test data and vendored library code; no file stores either credential.
- **Advice:** use a strong, unique DB password before exposing anything beyond localhost.
- Backend startup/failure logs were scanned for both values: 0 hits. The backend never prints the password; a unit test asserts that a configuration error does not echo secrets, and the startup log scan above covers the real values.

## 6. Regression pass against the assessment's "working" list (W1–W18)

| W | Feature | Result now |
|---|---------|-----------|
| W1 | Backend boots, DB OK | Pass (real start, health returns `database: up`) |
| W2 | History loads | Pass — and now per chat. **API change:** `GET /api/chat/conversations` returns the chat list; a chat's messages are `GET /api/chat/conversations/:id` |
| W3 | Send saves user + assistant, 201 | Pass. **API change:** sending is `POST /api/chat/messages` (the old `POST /api/chat/conversations` now creates an empty chat). Only the bundled frontend used the API and it was updated |
| W4 | Memory | Pass — test + live call 2; window is now 24 messages of the same chat |
| W5 | Scope-rule system prompt | Pass — live call 3; prompt byte-identical |
| W6 | Blank → 400, bad JSON → 400, big body → 413 | Pass (HTTP tests, curl) |
| W7 | CORS 5173 incl. preflight | Pass (also 4173 and 127.0.0.1; unknown origin gets no header) |
| W8 | SQL parameterised | Pass (all values bound; `LIMIT`/`OFFSET` validated integers) |
| W9 | XSS safe | Pass (unit + E2E A14) |
| W10 | `.env` not committed | Pass |
| W11 | Loads history, scrolls to bottom, no console errors | Pass (E2E A22, Z01) |
| W12 | Optimistic bubble, typing indicator, no double submit | Pass (A16, A17) — the box now stays enabled (focus kept) and sending is guarded instead |
| W13 | Whitespace-only not sent | Pass (ChatInput tests) |
| W14 | Markdown basics | Pass, plus tables/strikethrough/tasks/highlighting |
| W15 | Network/5xx shows an error | Pass — now a distinct error notice with Retry |
| W16 | Empty state | Pass (A01) |
| W17 | Desktop layout consistent | Pass (screenshots at 1440 and 1024 reviewed; same visual design) |
| W18 | Build succeeds, lint clean | Pass (main bundle 487 kB vs 408 kB before: added GFM, conversations UI; highlighter is lazy) |

## 7. Not verified — please read

1. **Real provider failures** (429 / 503 / timeout / safety block) and the retry/back-off against the real service: simulated only (BE-05). I deliberately did not provoke outages.
2. **Real microphone / speech-to-text:** only a simulated recogniser and the permission-blocked path in headless Chrome (FE-13).
3. **Other browsers and devices:** Safari, Firefox, Edge, real iOS/Android, real touch hardware. Everything UI-related ran in headless Chrome on Windows. Linux ran install/lint/unit/build, not the browser E2E.
4. **Screen readers** and manual keyboard-only usability beyond the automated flows.
5. **A second real Gemini model:** model switching was tested with fake model ids; I did not guess ids your key may not support.
6. **Authentication / multi-user isolation** — does not exist (BE-07).
7. **Real hosting** (Render, Vercel, etc.), HTTPS and a reverse proxy.
8. **Load / concurrency beyond** the keyed per-chat mutex tests and double-submit tests.
9. The E2E suite uses a scripted fake AI, so its reply content proves the plumbing, not model quality.

## 8. How to re-run everything

```bash
# backend (Node 22+)
cd chatgpt-clone-backend
npm ci
npm test                                                   # 91 tests, no DB or key needed
# against a DISPOSABLE migrated MySQL (never your real data):
DB_HOST=127.0.0.1 DB_PORT=33057 DB_USER=root DB_PASSWORD=... DB_NAME=scratch npm run migrate
RUN_DB_TESTS=1 DB_HOST=... DB_PORT=... DB_USER=... DB_PASSWORD=... DB_NAME=scratch npm run test:db

# frontend
cd ../chatgpt-clone-frontend
npm ci
npm run check                                              # lint + 119 tests + build
node scripts/import-check.js                               # import casing / whitespace
E2E_DB_HOST=127.0.0.1 E2E_DB_PORT=33057 E2E_DB_USER=root E2E_DB_PASSWORD=... E2E_DB_NAME=scratch npm run test:e2e
#   E2E_ONLY=B,C (groups)  ·  refuses port 8889  ·  deletes only the chats it created

# live smoke (spends 2 real Gemini calls, leaves 1 chat) - start the backend first, then:
LIVE_OK=1 LIVE_API=http://localhost:3000/api LIVE_WEB=http://localhost:4173 node e2e/live-smoke.mjs
```

## 9. Read-only audit of the real database (before publishing)

A script that refuses anything except `SELECT` / `SHOW` compared the live MAMP database (`chatgpt-clone`, MySQL 5.7.24) with the migration's own history and the JSON backups. No password was printed and nothing was written.

| Check | Result |
|-------|--------|
| Tables present | `conversations` (new, chats), `messages` (new), `legacy_messages` (the original table, renamed), `schema_migrations` |
| Original table name | The original app stored messages in a table called **`conversations`**; there was never an original `messages` table. It is now `legacy_messages` |
| `legacy_messages` | 48 rows (ids 21-68), `utf8` / `utf8_general_ci` (not converted). Row-by-row identical (id, role, content, token_count, timestamp) to all 5 JSON backups |
| Where the 48 rows came from | 40 rows (ids 21-60, created 9-11 Nov) existed before any testing: the assessment, written before anything was changed, recorded 21 user + 19 assistant. The other 8 (ids 61-68, 21 Dec 15:30-15:37 UTC) are test rows the assessment's own requests inserted (6 user + 2 assistant), which gives today's 27 user + 21 assistant |
| Imported copy | 48 / 48 rows of `messages` (chat 1) match `legacy_messages` exactly (role, content, timestamp) |
| Rows created after the migration | 6 messages (ids 90-95) in chats 17 and 18; both QA chats still exist |
| Migration history | one row in `schema_migrations`: `001_conversations_and_messages`, applied 2026-12-21 16:13:09 UTC |
| Encoding | database default changed `utf8` -> `utf8mb4_unicode_ci` (migration step); new tables and all their text columns are `utf8mb4_unicode_ci`; `legacy_messages` stays `utf8`; the MySQL server default is still `utf8` |
| Last write to `legacy_messages` | `UPDATE_TIME` is 15:37:31 UTC, the moment the assessment's last test row was inserted; nothing wrote to it afterwards (the migration only renamed and read it). Caveat: MySQL 5.7 keeps InnoDB `UPDATE_TIME` in memory, so this proves "since the server last started" |
| Not provable | Individual inserts/deletes made by the integration tests (conversation ids 2-16, message ids 49-89): the server's binary log is off. The surviving data shows nothing of yours was removed |
| Quirk | `information_schema` shows the same creation time (7 Nov) for the new `conversations` table and `legacy_messages`; this is most likely Windows file-time reuse when a renamed file's name is re-created, not evidence that the table was untouched — its columns and rows are the new schema's |
