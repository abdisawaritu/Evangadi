# ChatGPT Clone — Project Fixing Report

> **STATUS: COMPLETE except the two BLOCKED items below (they need your decision).** Status vocabulary:
> `FIXED AND VERIFIED` · `FIXED BUT NOT FULLY VERIFIED` · `NOT FIXED` · `BLOCKED`.
> Source of truth for the issues: `PROJECT_ASSESSMENT_REPORT.md`.

## Ground rules followed
- Only files inside `chatgpt-clone/` are touched. No `git add / commit / mv / stash / checkout` is run (the git repo is shared with the Evangadi Forum project, which has its own uncommitted work).
- No database rows and no folders were deleted. Existing data is preserved by a non-destructive migration (old table kept as `legacy_messages`, JSON backup written first).
- No secrets are written to any file or log.

## Issue status

| ID | Priority | Issue | Status | Notes |
|----|----------|-------|--------|-------|
| BE-01 | Critical | Emoji / 4-byte characters cannot be saved | FIXED AND VERIFIED | Tables are utf8mb4_unicode_ci, connection charset utf8mb4, content MEDIUMTEXT. Verified on real MySQL 5.7.24 (MAMP) and Docker MySQL 5.7: emoji, ZWJ sequences, flags and a 100 KB message round-trip byte-for-byte (DB hex F0 9F 9A 80 = 4-byte storage). END-TO-END with the real Gemini API through the finished UI (`e2e/live-smoke.mjs`): a real reply containing a rocket and a smiley was displayed, stored byte-for-byte, and survived a full page reload (QA chat id 17, message ids 90-93). |
| BE-02 | Critical | Non-atomic save creates orphan rows | FIXED AND VERIFIED | Reply is generated first, then user+assistant rows are saved in ONE transaction (new chat too). Real-MySQL tests: failure on the 2nd insert leaves 0 rows; failed AI call leaves no orphan user row; FK failure stores nothing. Concurrent sends in one chat are serialised and alternate. Existing orphan rows are NOT touched (see Blocked decisions). |
| BE-03 | High | Inconsistent error contract, leaked internals | FIXED AND VERIFIED | One envelope: {success:true,data} / {success:false,message,code}. Provider/DB/internal errors map to safe messages (no stack, SQL or provider text). 404s and invalid JSON are JSON too. Checked by HTTP tests over a real socket and with curl against the live server. |
| BE-13 | High | Trailing space in import path (`chat.routes.js`) | FIXED AND VERIFIED | Trailing space removed from the import. CORRECTION TO THE ASSESSMENT: on Linux (Node 22, case-sensitive filesystem, Docker) a TRAILING space in an ES-module import specifier is stripped by URL parsing and still loads, so the assessment's predicted ERR_MODULE_NOT_FOUND did NOT reproduce (a space inside a name, or a CommonJS require, would fail). This is a typo and hygiene fix, effectively Low severity, not a deploy blocker. The static import checker (case-exact + whitespace, backend and frontend) runs as an automated test and is proven to flag both historical bugs. See the section Corrections to the assessment. |
| FE-01 | High | Import path casing mismatch (`Sidebar` vs `SideBar`) | FIXED AND VERIFIED | Casing now agrees (SideBar everywhere). PROVEN on a real case-sensitive Linux filesystem (Docker node:22, `ls` showed case sensitivity): npm ci, lint, 119 tests and `vite build` pass (re-run on the final code); re-introducing the old bug in the container makes `vite build` FAIL (Could not resolve ./components/Sidebar/Sidebar) and `scripts/import-check.js` flags both lines. The checker also runs as an automated test. |
| FE-02 | High | No responsive behaviour; clipped below ~800 px | FIXED AND VERIFIED | Mobile-first layout: sidebar is a collapsible panel on desktop and an off-canvas drawer (backdrop, Escape, inert when closed) at 768 px or less; `.chat{min-width:0}`, 100dvh, wrapping content. Browser E2E at 1440 / 1024 / 769 / 768 / 480 / 375 px with hostile content (300-char token, wide code, wide table): no horizontal overflow, input always visible, code and tables scroll inside their own box. A real defect found by viewing a screenshot (table columns collapsed to about 1 character at 375 px) was fixed and mutation-checked. Verified in headless Chrome only: real phones, Safari and Firefox were not tested. |
| XX-01 | High | No conversation model — New chat / Search chats | FIXED AND VERIFIED | New data model (conversations + messages, FK cascade), migrated from the old single table without data loss (48 old messages are in chat 1 Imported history, old table kept as legacy_messages). API: list/search/open/rename/delete chats plus POST /api/chat/messages (conversationId optional). UI: working New chat, debounced server-side Search chats (titles and message text), rename, delete with confirmation, per-chat model, last chat remembered. Verified by backend and real-MySQL tests (13), 22 hook tests, 14 App tests and the browser E2E (new chat isolation, no context leak across chats, search, rename, delete, reload persistence). |
| BE-04 | Medium | Weak input validation | FIXED AND VERIFIED | Validation module: content must be a non-blank string <= MAX_MESSAGE_CHARS, ids/limits/clientId/model/title validated, body limit 256 kb. Bad input -> 400/413/404 with a clear message, never 500. Unit + HTTP tests + curl. |
| BE-05 | Medium | No retry / timeout for provider errors | FIXED BUT NOT FULLY VERIFIED | Gemini wrapper: per-attempt timeout 25 s, total budget 60 s, at most 2 retries and only for 429/503/network/timeout, jittered back-off, safe error mapping, MAX_TOKENS notice, safety-block handling. Verified against a fake provider (91 backend tests plus the browser E2E failure/Retry flow). The real SUCCESS path was verified by 2 live calls (one attempt each). Real provider failures (429/503/timeout) were deliberately NOT provoked, so retry behaviour against the real service is unverified. |
| BE-06 | Medium | Context window is only the last 5 rows | FIXED AND VERIFIED | Last 24 messages (CHAT_HISTORY_MESSAGES) of the SAME chat are sent, normalised to strict user/assistant alternation. Asserted against real MySQL (what the AI receives) in test/db. |
| BE-07 | Medium | No rate limiting / security headers / auth | BLOCKED | Security headers (helmet), per-IP rate limits (chat 20/min, API 300/min), env-driven CORS allow-list and a request-body size limit are FIXED AND VERIFIED (HTTP tests and curl). Authentication and per-user data ownership are BLOCKED: the app has no user accounts and the deployment target is undecided, so it is a product decision (see Blocked items). Until then do not expose the API to the public internet: anyone who can reach it can read and delete every chat. |
| BE-08 | Medium | DB password printed at startup | FIXED AND VERIFIED | Password logging removed; startup logs only host/db/model. Scanned the real backend log, the failure-path output and tests for the real DB password and API key: 0 hits. |
| FE-05 | Medium | Poor failure UX (error bubble, retry, lost text) | FIXED AND VERIFIED | Failures are shown as a distinct error notice with a Retry button (not a fake assistant reply); the typed text is kept; the failed message is marked; Retry reuses the same clientId, so the message is stored only once (idempotency key). Verified in hook tests and browser E2E (fail then Retry then stored exactly once; Edit; double-Enter sends once). |
| FE-06 | Medium | Silent failure when history cannot load | FIXED AND VERIFIED | History/list load failures show an explicit error state with Retry, separate from the empty state. Verified in unit tests and E2E (history-load failure and list-unreachable cases). |
| FE-07 | Medium | Input loses focus after each send | FIXED AND VERIFIED | The textarea is never disabled while a reply is pending (sending is guarded instead), so focus is not lost, and the input is focused on load and again after the reply arrives. Verified in E2E (A01, A02). |
| FE-08 | Medium | Markdown gaps (GFM, highlighting, copy) | FIXED AND VERIFIED | remark-gfm added (tables, strikethrough, task lists); syntax highlighting via lazy-loaded PrismLight (own chunk, keeps the main bundle at 487 kB); copy-reply and copy-code buttons. Verified in unit tests and E2E (GFM table rendered, highlighted code, REAL clipboard content compared after copy). Raw HTML in model output is not rendered (XSS test). |
| FE-09 | Medium | Long content overflows | FIXED AND VERIFIED | overflow-wrap and min-width:0 on message content, tables and code scroll inside their own containers. Verified at six widths in the browser E2E with a 300-character unbroken token and wide code/table content. |
| FE-10 | Medium | Accessibility | FIXED AND VERIFIED | All controls are real buttons/links/select with accessible names, labelled textarea, role=log with aria-live message list, aria-live status/alert regions, nav labelled by a paragraph (no heading-order violation), visible focus rings, reduced-motion support, confirmation dialog is an alertdialog with focus trap and Escape, closed drawer is inert. Verified with Testing Library role/name queries, keyboard flows, and an automated axe-core audit (WCAG 2.x A/AA, best practices and colour contrast) of 5 states: welcome, rich content, error, delete dialog, phone chat + drawer = 0 violations. The audit found one real defect, now fixed: scrollable code blocks and wide tables could not be reached with the keyboard (they are now focusable). NOT done: a screen-reader session. |
| FE-11 | Medium | `npm run lint` fails | FIXED AND VERIFIED | `npm run lint` exits 0 (ESLint ignores dist, coverage, .e2e-dist, the stale nested frontend/ copy and __MACOSX). The junk folders themselves still exist on disk: deleting them needs your approval (see Blocked items). |
| XX-02 | Medium | No automated tests | FIXED AND VERIFIED | Backend: 91 tests (node:test; config, validation, repository, service, HTTP, Gemini wrapper, import checks) plus 13 real-MySQL integration tests (`npm run test:db`). Frontend: 119 tests (vitest, Testing Library) and 50 browser checks (puppeteer-core, production build, real Express, real MySQL, axe-core). Key guards were mutation-checked (each deliberately broken guard was caught by exactly its test). `npm run check` in the frontend runs lint, tests and build. |
| BE-09 | Low | Startup robustness | FIXED AND VERIFIED | Verified with the real process: port in use -> clear message, exit 1; wrong DB password / DB down -> clear message (no secrets), exit 1; pending migration -> 'Run: npm run migrate', exit 1; malformed numeric env (PORT=abc) -> exit 1 naming the variable. PORT from env. |
| BE-10 | Low | `token_count` semantics | FIXED AND VERIFIED | messages.prompt_tokens / completion_tokens replace the ambiguous token_count (legacy rows keep their original value in legacy_messages). Verified against the real API: the live assistant rows hold prompt_tokens 655 / completion_tokens 9 and 685 / 10 from usageMetadata; user rows are NULL by design. |
| BE-11 | Low | Dead / noisy code | FIXED AND VERIFIED | Unused import, debug log and no-op try/catch removed; table split into conversations + messages. Scratch index.js was MOVED (not deleted) to docs/learning-notes/express-middleware-scratch.js. |
| BE-12 | Low | Hard-coded CORS origin and port | FIXED AND VERIFIED | PORT and CORS_ORIGIN (comma-separated list) from env; allowed origin echoed only if listed (127.0.0.1 and 4173 included by default); unknown origin gets no CORS header; preflight tested. |
| FE-12 | Low | Markdown links open in same tab | FIXED AND VERIFIED | Markdown links render with target=_blank and rel=noopener noreferrer. Verified in unit tests and E2E (a real link opens in a new tab, javascript: URLs are not rendered as links). |
| FE-13 | Low | Placeholder controls | FIXED BUT NOT FULLY VERIFIED | Working: New chat, Search chats, sidebar collapse/drawer, model selector (appears when GEMINI_MODELS lists more than one model; with the default config it is a plain label because I did not invent model ids), attachments (text/code files up to 200 KB, 5 files, shown as chips; images/PDF rejected with a message), microphone (Web Speech API with feature detection and clear permission/unsupported messages). Removed (they had no real feature behind them): Images, Apps, Deep research, Codex, Projects entries and the fake AB avatar. Verified in unit tests and E2E, except the microphone: only a SIMULATED recogniser was exercised, and real headless Chrome shows the access-blocked message. Real speech input on a real device is unverified. Model switching was verified with fake model ids, not with a second real Gemini model. |
| FE-14 | Low | Visual / CSS polish | FIXED AND VERIFIED | One global stylesheet with design tokens, 1 px sidebar border, a single font link in index.html (no duplicate @import), unused rules removed, tab title ChatGPT Clone plus the active chat title. Checked in desktop, 768 and 375 px screenshots and unit tests. Existing design language preserved. |
| FE-15 | Low | Hard-coded API URL | FIXED AND VERIFIED | API base URL comes from VITE_API_URL (default http://localhost:3000/api); `.env.example` added. Verified by building with VITE_API_URL=http://localhost:3200/api and running the live test against that build. |
| FE-16 | Low | Repo hygiene / docs | BLOCKED | Done: frontend and backend `.env.example`, root/backend/frontend READMEs (setup, env, migrate, run, test, deploy), dead code and the scratch index.js moved to docs/learning-notes (not deleted). NOT done, needs your approval because you asked me not to delete folders: the stale nested `chatgpt-clone-frontend/frontend/`, the zip artifact folder `chatgpt-clone-frontend/__MACOSX/` and the 5 unreferenced SVGs in `public/`. Architecture.png still shows the old route layout. Exact commands are in Blocked items. |

## Result in one table

| Status | Count | Issues |
|--------|-------|--------|
| FIXED AND VERIFIED | 25 | BE-01, 02, 03, 04, 06, 08, 09, 10, 11, 12, 13 · FE-01, 02, 05, 06, 07, 08, 09, 10, 11, 12, 14, 15 · XX-01, XX-02 |
| FIXED BUT NOT FULLY VERIFIED | 2 | BE-05 (real provider failures never provoked) · FE-13 (real microphone unverified) |
| BLOCKED | 2 | BE-07 (authentication: needs your decision) · FE-16 (deleting folders: needs your approval) |
| NOT FIXED | 0 | |

"Verified" means I ran it and saw it work (see `TESTING_REPORT.md` for exactly what was run and what each check proves). The two BLOCKED items are blocked on you, not on engineering effort.

## What was wrong and what changed

- **Data layer (BE-01, 02, 06, 10, XX-01).** One table with `utf8` (3-byte) text could not store emoji, non-atomic saves left orphan rows, and there was no notion of a conversation. Now: `conversations` + `messages` (utf8mb4, FK with cascade, idempotency key `client_id`), a versioned migration (`npm run migrate`, with JSON backup, row-count + checksum verification and a rollback script), and a transactional "generate the reply first, then save both messages in one transaction" flow. The 48 existing rows (40 of yours from 9-11 Nov, plus 8 test rows my own assessment inserted on 21 Dec) were imported into chat 1 "Imported history" (checksum identical before/after); the old table is kept as `legacy_messages`.
- **API (BE-03, 04, 05, 07, 08, 09, 12, 13).** One response envelope, safe error messages with codes, strict validation, provider timeout/retry/budget, helmet + rate limits + env-driven CORS, no secrets in logs, clear startup failures (port busy, DB unreachable/wrong password, pending migration, malformed numbers).
- **Frontend (FE-01, 02, 05-12, 14, 15).** Rewritten component by component on the same visual design: working responsive layout, explicit error/empty/loading states with Retry, accessible controls, GFM markdown with lazy syntax highlighting and copy buttons, safe links, overflow handling, `VITE_API_URL`, one global stylesheet.
- **Tests (XX-02).** None existed. There are now 91 backend + 13 real-database + 119 frontend + 50 browser checks (details in `TESTING_REPORT.md`).

## New functionality

Working **New chat**; **Search chats** (server-side, titles and message text, debounced); conversation list with **rename** and **delete** (confirmation dialog); message **history per chat** that survives reload (last open chat is remembered); **model selector** (driven by the `GEMINI_MODELS` allow-list); **attachments** (text/code files embedded in the message); **microphone** dictation (Web Speech API, feature-detected); **collapsible sidebar** (desktop) and **off-canvas drawer** (phones/tablets); copy buttons; **retry/edit** after a failed send; character counter and limit; scroll-to-latest.
Removed because nothing real stood behind them: the Images / Apps / Deep research / Codex / Projects entries and the hard-coded "AB" avatar.

## Corrections to the assessment

1. **BE-13 (trailing space in an import).** The assessment predicted `ERR_MODULE_NOT_FOUND` on Linux. I tested it on Linux (Node 22, case-sensitive filesystem): a trailing space in an **ES-module import specifier is stripped by URL parsing and the file still loads**. A space inside a name, or a CommonJS `require`, would fail. So BE-13 is a typo/hygiene fix (effectively Low), not a deploy blocker. It is fixed anyway and guarded by an automated check.
2. **FE-01 (casing)** was confirmed as a real Linux failure: `vite build` fails in the container with the old import strings and passes with the fix.

## Blocked items and decisions needed from you

### 1. Authentication (BE-07)
The app has no user accounts. Rate limits, headers, CORS allow-list and body limits are in place, but **anyone who can reach the API can read and delete every chat**. That is fine on `localhost`; before exposing it publicly decide on a model (single shared password / reverse-proxy basic auth / real user accounts with per-user chats). I did not invent one because the deployment target is not decided.

### 2. Folder / row deletions (you asked me not to delete without approval)
Nothing below has been touched. Run only what you approve.

```bash
# from chatgpt-clone/chatgpt-clone-frontend
rm -rf __MACOSX          # 33 zip-extraction junk files tracked in git (FE-11/FE-16)
rm -rf frontend          # stale nested copy of the starter app (different port and response shape)
# optional: 5 SVGs in public/ that nothing references
rm public/Blossom_Light.svg public/favicon.svg public/icons.svg public/openai.svg public/openai1.svg
```

Rows inside the imported chat 1 (originals stay in `legacy_messages` either way; the app ignores dangling turns when building context, so leaving them is harmless). Two separate decisions, because they have different owners:

```sql
-- look first (both sets)
SELECT id, legacy_id, role, LEFT(content, 60) FROM messages
 WHERE conversation_id = 1 AND legacy_id IN (55, 58, 61, 62, 63, 64, 65, 66, 67, 68);

-- A) Test footprint created by the assessment's own test requests (legacy ids 61-68, 8 rows; four of them are orphan user rows)
DELETE FROM messages WHERE conversation_id = 1 AND legacy_id BETWEEN 61 AND 68;

-- B) OPTIONAL - your own earlier messages (legacy ids 55 and 58: a user row directly followed by another user row). This is YOUR data: only run it if you want those two messages gone.
DELETE FROM messages WHERE conversation_id = 1 AND legacy_id IN (55, 58);
```

The two QA chats created by the live tests (see below) can be deleted from the app UI (hover or focus the chat row, then the trash button) or with `DELETE FROM conversations WHERE id IN (17, 18);` (messages cascade).
`legacy_messages` and `chatgpt-clone-backend/backups/*.json` can be dropped/deleted once you are satisfied the import is right: `DROP TABLE legacy_messages;`.

## What I changed in your real database

| Change | Detail |
|--------|--------|
| Migration `001` | Renamed the original message table (which was called `conversations`) to `legacy_messages` (never dropped); created the new `conversations` (chats), `messages` and `schema_migrations`; imported 48 rows into chat 1 with row count and CRC32 checksum verified (108722447216 on both sides). A second `npm run migrate` is a no-op. |
| Database default charset | The migration's last step ran `ALTER DATABASE ... CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci` (default for FUTURE tables; it does not convert existing ones, so `legacy_messages` is still `utf8`). Before: `utf8`. After: `utf8mb4_unicode_ci` (confirmed by a read-only query). |
| Backup | JSON export before the migration in `chatgpt-clone-backend/backups/` (git-ignored; contains your chat text). |
| Live QA chats | **Chat 17** ("QA live check (safe to delete)...", messages 90-93: emoji + memory test) and **chat 18** ("QA scope check (safe to delete)...", messages 94-95: off-topic scope-rule test), created by the 3 live Gemini calls. Left for you to inspect or delete. |
| Integration tests | The real-DB tests create and remove only their own rows (tracked by captured ids); conversation ids 2-16 and message ids 49-89 are consumed auto-increment values (gaps are expected). The server has no binary log, so those individual inserts/deletes cannot be replayed; what CAN be proven is that all 48 legacy rows and the whole imported chat are intact. |
| Current state | `conversations` 3 rows (1 imported + QA 17 + QA 18) · `messages` 54 rows (48 + 6) · `legacy_messages` 48 rows, unchanged since the assessment's last test insert (read-only audit, see TESTING_REPORT section 9). |

## Not verified (honest list)

- **Real provider failures** (429/503/timeouts and the retry path): only a fake provider was used (BE-05).
- **Microphone with real speech**: only a simulated recogniser and the blocked-permission path were exercised (FE-13).
- **Browsers/devices**: all UI checks ran in headless Chrome (Windows). Safari, Firefox, iOS/Android and real touch devices were not tested. Screen readers were not used (an automated axe audit was run and passes).
- **Linux**: install, lint, unit tests and the build ran on Linux in Docker, but the browser E2E ran on Windows only.
- **Authentication** does not exist (BE-07).
- A second real Gemini model: model switching was verified with fake model ids because I do not know which models your key can use.
- Production hosting itself (Vercel/Render/etc.) was not attempted.

## Deployment readiness

- **Build/run:** backend `npm ci && npm run migrate && npm start` (Node 22+); frontend `npm ci && npm run build` (static files in `dist/`, set `VITE_API_URL` at build time). The server refuses to start while migrations are pending and prints the fix.
- **Config:** every setting is an env var (`.env.example` in both packages); nothing is hard-coded; secrets are never logged.
- **Cross-platform:** import casing and whitespace are checked by an automated test; install/lint/test/build verified on Linux (Docker) and Windows.
- **Remaining blockers before a public deployment:** authentication decision (BE-07), HTTPS/reverse proxy with `TRUST_PROXY` set so rate limits see real client IPs, `CORS_ORIGIN` set to the real site URL, a MySQL 5.7+/8 database with utf8mb4, and `npm audit` dev-tool advisories (vite/eslint, development-only, not force-fixed; `npm audit --omit=dev` reports 0).
