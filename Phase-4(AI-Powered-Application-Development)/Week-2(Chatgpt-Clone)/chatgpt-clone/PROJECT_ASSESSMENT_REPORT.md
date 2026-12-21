# ChatGPT Clone — Project Assessment Report

**Date:** 2026-12-21 · **Scope:** `chatgpt-clone-backend/` and `chatgpt-clone-frontend/` (assessment only — **no project source files were modified**)

---

## 0. Read this first

### 0.1 Test footprint I left in your database

Testing the chat endpoint writes rows. I created **8 rows (ids 61–68)** in `chatgpt-clone.conversations` and made **6 live Gemini requests**. I did not delete anything.

| id | role | what it is |
|----|------|-----------|
| 61 | user | "My name is Zed…" — **orphan** (Gemini returned 503) |
| 62 / 63 | user / assistant | complete pair (recall test) |
| 64 / 65 | user / assistant | complete pair (off-topic test) |
| 66 | user | "Reply with … rocket emoji" — **orphan** (reply could not be saved, see BE-01) |
| 67 | user | "…what is Express middleware?" — **orphan** (Gemini returned 503) |
| 68 | user | "Say hello in exactly three words." — **orphan** (reply could not be saved) |

> **Heads-up:** the app sends the last 5 rows to the model as context. Rows 66–68 are now the newest rows, and 66 asks for a rocket emoji, so **your next real message in the app will probably fail with a 500** (BE-01 + BE-02 compounding). Suggested cleanup (not run):
> `DELETE FROM conversations WHERE id BETWEEN 61 AND 68;`
> Two older orphans exist from your own earlier use (ids **55** and **58**: a user row immediately followed by another user row). Optional: `DELETE FROM conversations WHERE id IN (55, 58);`

Other side effects: the Vite dev server may have refreshed its cache inside `chatgpt-clone-frontend/node_modules/.vite` (git-ignored). The production build was written to a temp folder, not `dist/`. Both servers I started (ports 3000 and 5173) are stopped.

### 0.2 Evidence tags used throughout

| Tag | Meaning |
|-----|---------|
| **[RT]** | Verified at runtime (curl, real headless Chrome, DB queries) |
| **[RT-mock]** | Verified in the real browser, but the backend response was mocked (using the exact response shapes captured from the real server) so no DB rows or Gemini calls were needed |
| **[ST]** | Verified by static inspection only (code/config/git); not reproduced on this machine |
| **[NT]** | Not tested — reason given |

### 0.3 Priority definitions

**Critical** = core flow fails or data is corrupted · **High** = major defect or deploy blocker · **Medium** = real defect with workaround or limited blast radius · **Low** = polish, cleanup, or decision-dependent.

---

## 1. Executive summary

The app is a **good learning-stage clone with a working core pipeline**: React UI → Express → MySQL → Gemini → saved reply → rendered markdown. On this machine the backend boots, history loads, memory within a short window works, and the system-prompt scope rule works. Of **6 live chat sends, 2 fully succeeded, 2 hit a Gemini 503, and 2 produced a reply that could not be saved** (BE-01) — the send path works, but not reliably. The desktop layout (≥ ~1100 px) looks like ChatGPT.

It is **not reliable yet**, for reasons that compound each other:

1. **Any model reply containing an emoji cannot be saved** (table is `utf8`, 3-byte). The reply is lost, the user sees a generic error, and the API returns the raw MySQL error. Reproduced 3 ways. *(BE-01)*
2. **Failed requests leave orphan user rows**, which are replayed to the model as dangling turns. This already happened in your real data (21 user vs 19 assistant rows before I touched anything) and corrupted answers. *(BE-02)*
3. **Errors are unreadable to users**: the backend sends `Message`, the frontend reads `message`, so every failure shows "Request failed with status code 5xx". *(BE-03)*
4. **Two deploy blockers that only appear outside Windows**: a trailing-space import in the backend (fails on Linux *and* macOS) and two import-casing mismatches in the frontend (fail on case-sensitive systems: Linux, CI, Docker, Vercel/Netlify). *(BE-13, FE-01)*
5. **13 visible controls do nothing**, including "New chat", and the layout is unusable below ~800 px. *(FE-02, XX-01, FE-13)*

Counts: **29 issues — 2 Critical · 5 High · 13 Medium · 9 Low** (full register in §6; two of the High items, BE-13 and FE-01, are deploy blockers that only bite off Windows).

---

## 2. Project structure notes

```
chatgpt-clone/
├─ chatgpt-clone-backend/            Express 5.3 · mysql2 3.24 · @google/genai 3.0 · dotenv 18
│  ├─ server.js                      real entry point (port 3000)
│  ├─ index.js                       DEAD scratch server (port 3001) — not used
│  ├─ config/ai.config.js            system prompt (programming-assistant scope)
│  ├─ db/{db.config.js,schema.sql}
│  └─ src/api/{main.routes.js, chat/{chat.routes.js, controller/, services/}}, src/middleware/error-handler.js
└─ chatgpt-clone-frontend/           React 19 · Vite 8 · axios · react-markdown · lucide-react   ← LIVE APP
   ├─ src/                           live code (App + 5 components, CSS modules)
   ├─ frontend/                      STALE nested copy from the starter zip (port 3777, other response shape, no node_modules)
   ├─ __MACOSX/                      macOS zip junk — 33 files tracked in git
   └─ Architecture.png               intended design: Frontend → POST /api/chat → fetch history → LLM → save → reply
```

Architecture conformance: the implemented pipeline matches `Architecture.png` (receive → fetch history → build context → LLM → save → respond). Only drift: the diagram says `POST /api/chat`; the real route is `POST /api/chat/conversations`.

Environment verified: Node 24.14.1, MySQL 5.7.24 (MAMP, port 8889), database `chatgpt-clone` with a single table `conversations`; Gemini model `gemini-3.5-flash-lite` and the API key in `.env` are valid (proven by 4 successful Gemini responses; 2 further calls got a transient 503).

---

## 3. Feature status (working · partial · non-working · missing)

### 3.1 Working features

| # | Feature | Evidence |
|---|---------|----------|
| W1 | Backend boots; DB connection OK (despite the trailing-space import — see BE-13 for Linux) | [RT] |
| W2 | `GET /api/chat/conversations` returns the last 100 rows, oldest→newest (`id, role, content, created_at`) | [RT] curl + browser |
| W3 | `POST /api/chat/conversations` happy path: saves user + assistant rows, returns 201 with both | [RT] ×2 |
| W4 | Conversation memory within the last-5-rows window ("What is my name?" → Zed / Express) | [RT] |
| W5 | System-prompt scope rule (injera recipe → polite redirect to programming) | [RT] |
| W6 | Blank / whitespace question → 400; malformed JSON → 400; oversized body (>100 KB) → 413 | [RT] |
| W7 | CORS for `http://localhost:5173` incl. preflight for POST+JSON | [RT] |
| W8 | SQL safety: all user values are parameterised; the only interpolated value (`LIMIT`) is `parseInt`-sanitised | [ST] |
| W9 | XSS safety: raw HTML/`<script>`/`onerror` in a reply is shown as text; `javascript:` links are stripped | [RT-mock] |
| W10 | Secrets: `.env` is git-ignored and has never been committed in any branch | [RT] git |
| W11 | Frontend loads history on start, renders all bubbles, auto-scrolls to bottom, **no console errors on load**; favicon and title OK | [RT] |
| W12 | Optimistic user bubble, 3-dot loading indicator, input disabled while waiting (no double-submit; only 1 POST sent) | [RT] real + [RT-mock] |
| W13 | Whitespace-only input does not send; submit/mic icon toggles correctly | [RT] |
| W14 | Markdown: headings, bold/italic, lists, blockquote, inline code, fenced code, links | [RT] visual |
| W15 | Network-down / 5xx on send shows a bubble in the chat (text is poor — FE-05) | [RT] real + [RT-mock] |
| W16 | Empty state ("What are you working on?") renders centred | [RT-mock] |
| W17 | Desktop layout at 1440×900 is clean and visually consistent | [RT] screenshot |
| W18 | Frontend production build succeeds (408 kB JS / 129 kB gzip, 3.7 s); lint of live `src/` is clean | [RT] |

### 3.2 Partially working

| # | Feature | What works | What fails |
|---|---------|-----------|-----------|
| P1 | **Send a message** | Normal replies | Emoji replies → 500 and lost (BE-01); provider 503 → no retry (BE-05); failures leave orphans (BE-02). **I could not get one clean real-browser send** — two attempts failed (Gemini 503, then BE-01). The same path works via curl and with a mocked 201 in the browser. |
| P2 | **Chat memory** | Recalls facts for ~2 exchanges | Window is 5 rows incl. orphans (BE-06); can't be reset (XX-01) — the injera answer began "Hello Zed!" |
| P3 | **Error handling** | Errors are caught and displayed | Generic text, raw internals leaked, inconsistent envelope (BE-03, FE-05) |
| P4 | **Markdown rendering** | Core markdown | No tables/strikethrough/task lists, no syntax colours, no copy button (FE-08) |
| P5 | **Layout** | ≥ ~1100 px | Clipped/unusable on tablet and phone (FE-02) |
| P6 | **Persistence** | Messages survive reload | One global thread; failed sends don't persist; the orphan user row reappears alone (XX-01, FE-05) |
| P7 | **Sidebar** | Renders and looks right | Entirely static (FE-13) |

### 3.3 Non-working features (verified)

All **[RT]** unless noted. "No effect" = clicked in headless Chrome; DOM, URL, network and console unchanged.

| # | Control | Result |
|---|---------|--------|
| N1 | Sidebar **New chat** | No effect (only appends `#` to the URL) |
| N2 | Sidebar **Search chats**, **Images**, **Apps**, **Deep research**, **Codex**, **Projects** | No effect (`<a href="#">`, no handlers) |
| N3 | Sidebar collapse icon (top-left) and compose icon (top-right) | No effect |
| N4 | Header **"ChatGPT ▾"** model selector | No effect |
| N5 | Header avatar **"AB"** | No effect; text hard-coded |
| N6 | Input **"+"** (attach) and **mic** | No effect |
| N7 | Saving any reply containing an emoji | Fails — BE-01 |
| N8 | Tablet / phone layout | Broken — FE-02 |

### 3.4 Missing or incomplete functionality

Only things the **UI, the code, or `Architecture.png` implies** — not a wish-list.

| Implied by | What is missing / incomplete | Issue |
|-----------|------------------------------|-------|
| Sidebar **New chat**, **Search chats** | A real multi-conversation model: create, list, switch, search, reset context | XX-01 |
| Sidebar **Images, Apps, Deep research, Codex, Projects** | Nothing exists behind these entries | FE-13 |
| Sidebar collapse icon (`PanelLeftClose`) | No collapsing sidebar (also needed for small screens) | FE-02, FE-13 |
| Header **"ChatGPT ▾"** and avatar | No model switcher / user profile | FE-13 |
| Input **"+"** and **mic** | No attach or voice input | FE-13 |
| `SideBar.module.css` L68–113 (`footer/user/avatar/userName/userPlan`) | A user footer block was styled but its JSX was never written | FE-14 |
| `ChatMessage.jsx` L3–4 (commented-out highlighter; dependency installed) | Syntax highlighting was started and left disabled | FE-08 |
| Markdown output from an LLM | GFM (tables, strikethrough, task lists); a copy-code button is a small optional enhancement | FE-08 |
| Error paths in `App.jsx` | Retry, failed-message state, history-load error state | FE-05, FE-06 |
| Provider calls in `chat.services.js` | Retry/backoff and timeouts | BE-05 |
| Both `package.json` files | Any automated tests | XX-02 |
| Repo root / both packages | Backend README, `.env.example`, schema setup/migration step, a real frontend README | FE-16 |

**Not implied by the UI — for awareness only, not defects:** streaming responses, authentication/user accounts, regenerate/edit/stop-generation. (Rate limiting and auth become relevant only if the app is deployed — BE-07.)

---

## 4. UI/UX problems

| ID | Problem | Evidence |
|----|---------|----------|
| FE-02 | Layout unusable below ~800 px (content clipped, no way to scroll) | [RT] |
| FE-05 | Error shown as a normal-looking assistant message; typed text is lost; no retry | [RT] |
| FE-06 | Backend down on page load looks like an empty chat — no error at all | [RT-mock] |
| FE-07 | Input loses focus after every send | [RT] |
| FE-08 | Tables render as raw `\| a \| b \|` text; code has no syntax colours or copy button | [RT] |
| FE-09 | Long tokens/URLs overflow the bubble; wide code bleeds past the message column | [RT] |
| FE-10 | Keyboard/screen-reader gaps (non-focusable controls, no labels) | [RT] |
| FE-12 | Links open in the same tab and navigate away from the chat | [RT] |
| FE-13 | 13 dead controls that look functional | [RT] |
| FE-14 | Sidebar border is 5 px (looks like a typo for 1 px); duplicated global CSS | [RT]/[ST] |
| XX-01 | Consecutive orphan user bubbles in history; a single endless thread | [RT] screenshot |

Screenshots (temporary folder, may be cleaned by the OS): `<temporary scratch folder>/shot-*.png`

---

## 5. Technical bugs and errors (summary; details in §6)

- **Backend/API:** BE-01 emoji charset · BE-02 orphans · BE-03 error contract · BE-04 validation 500s · BE-05 no retry/timeout · BE-06 5-row window · BE-13 trailing-space import
- **Database:** BE-01 charset · BE-10 `token_count` meaning · schema file has no charset, no migrations
- **Auth:** none exists — BE-07 (open API, no rate limit)
- **Frontend:** FE-01 import casing · FE-02 responsive · FE-05/06/07/08/09 behaviours · FE-11 lint failure
- **Console errors:** none on load. Only errors seen were the expected `5xx` network errors during failure tests.
- **Startup behaviour:** wrong DB password → error logged but process exits **code 0**; port already in use → raw stack trace [RT] (BE-09)
- **Dev-only note (not a bug):** two `GET /conversations` calls on load (200 then 304) are React StrictMode's double effect in dev.

---

## 6. Issue register — root cause, fix, priority, files

Line numbers refer to the files as they are today.

> **Path convention.** Backend paths are relative to `chatgpt-clone-backend/`, and `…/` means `chatgpt-clone-backend/src/api/chat/`. Frontend paths starting with `src/` are relative to `chatgpt-clone-frontend/`; bare component names (`SideBar.jsx`, `ChatHeader.jsx`, `ChatInput.jsx`, `ChatMessage.jsx`, `MessageList.jsx`) live in `chatgpt-clone-frontend/src/components/<ComponentName>/`. The stale nested `chatgpt-clone-frontend/frontend/` copy is **never** the target of any fix. Paths written in full are exact.

### Backend & database

#### BE-01 · Critical · Emoji / 4-byte characters cannot be saved — [RT]
- **Evidence:** `INSERT` of "🚀" into a temp copy of the table → `ER_TRUNCATED_WRONG_VALUE_FOR_FIELD`. Live: a reply containing 🚀 → HTTP 500 with message `Incorrect string value: '\xF0\x9F\x9A\x80' …` returned to the client; reply lost after tokens were spent. Reproduced again from the browser with an innocent prompt.
- **Root cause:** database and table are `utf8` (= 3-byte `utf8mb3`); `schema.sql` declares no charset so it inherits the MAMP default. Gemini uses emoji regularly. Strict SQL mode turns it into a hard error.
- **Fix:** convert DB + table to `utf8mb4` (`ALTER TABLE conversations CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`), add `DEFAULT CHARSET=utf8mb4` to `schema.sql`, set `charset: "utf8mb4"` in the pool options.
- **Files:** `chatgpt-clone-backend/db/schema.sql` · `chatgpt-clone-backend/db/db.config.js` · new one-off migration `.sql`.

#### BE-02 · Critical · Non-atomic save creates orphan user rows that poison later answers — [RT]
- **Evidence:** DB had 21 user vs 19 assistant rows before testing (ids 55, 58 orphaned). Existing assistant row 57 says *"your question got split into two parts"*. In testing, after a 503 the next reply opened with *"I have noted it down"* (answering the orphan), and a later answer began *"Hello Zed!"*. Row 68's reply (which began with 🚀) was lost to BE-01; that orphan 66 — still in the history window and asking for a rocket emoji — prompted it is **inferred, not isolated**.
- **Root cause:** `createConversationService` inserts the user row (L106) **before** calling Gemini (L111); nothing rolls it back on failure. `getRecentConversationRows` (L12–27) returns whatever the last rows are, so dangling `user,user` turns are sent to Gemini.
- **Fix:** call Gemini first, then insert both rows in **one transaction** (or delete/mark the user row on failure). When building history, enforce strict user/model alternation (skip user rows that have no reply). One-off cleanup of existing orphans.
- **Files:** `chatgpt-clone-backend/src/api/chat/services/chat.services.js` (L12–27, L87–134).

#### BE-03 · High · Error contract is inconsistent and leaks internals — [RT]
- **Evidence:** errors are `{"status":"false","Message":"…"}`; success is `{"success":…,"message":…}`. POST success uses the **string** `"true"`, GET uses boolean `true`. `Message` contains the raw Google JSON (`{"error":{"code":503…`) or the raw MySQL error. Unknown routes return an **HTML** 404. The frontend reads `message` (lower-case) so it never sees the real text.
- **Root cause:** `error-handler.js` L3–6 uses a different shape; no JSON 404 handler; upstream errors passed through verbatim.
- **Fix:** one envelope `{ success:false, message, code }`; map Gemini 429/503 → 503 "The AI service is busy, please retry"; map DB/unknown errors → generic 500 and log details server-side only; add a JSON 404 handler; use booleans everywhere.
- **Files:** `chatgpt-clone-backend/src/middleware/error-handler.js` · `…/controller/chat.controller.js` (L13–17) · `…/services/chat.services.js` · `chatgpt-clone-backend/server.js` (add 404 handler) · `chatgpt-clone-frontend/src/App.jsx` (L168–171).

#### BE-04 · Medium · Weak input validation returns 500 and leaks JS errors — [RT]
- **Evidence:** `{}` → 500 `Cannot read properties of undefined (reading 'trim')`; `{"question":123}` → 500 `question.trim is not a function`; `null` → 500; no body/Content-Type → 500 `Cannot destructure property 'question' of 'req.body'`. Only `""`/whitespace gives a proper 400. No length cap below the 100 KB body limit.
- **Root cause:** `const { question } = req.body` runs unguarded (controller L8); `question.trim()` assumes a string (service L90).
- **Fix:** validate `typeof === "string"`, trim, max length (e.g. 4,000 chars), `req.body ?? {}` → 400 with a clear message; optionally lower `express.json({ limit })`.
- **Files:** `…/controller/chat.controller.js` (L8) · `…/services/chat.services.js` (L90) · `chatgpt-clone-backend/server.js` (L14).

#### BE-05 · Medium · No retry/timeout for transient provider errors — [RT]
- **Evidence:** 2 of 6 live Gemini calls returned `503 UNAVAILABLE ("high demand")`; one took ~15 s to fail (UI spinner the whole time). Neither the server nor axios has a timeout.
- **Root cause:** single attempt, no backoff (`chat.sendMessage` L60); `axios.create` has no `timeout` (App.jsx L14).
- **Fix:** retry 1–2× with backoff on 429/503; server-side timeout; axios timeout with a friendly message.
- **Files:** `…/services/chat.services.js` (L48–60) · `chatgpt-clone-frontend/src/App.jsx` (L14–19).

#### BE-06 · Medium · Context window is only the last 5 rows — [ST] (consistent with observed behaviour)
- **Root cause:** `getRecentConversationRows(5)` (service L103) — ~2 exchanges, fewer when orphans occupy slots.
- **Fix:** after BE-02, use ~20 valid turns or a token budget.
- **Files:** `…/services/chat.services.js` (L103).

#### BE-07 · Medium (High if deployed) · No auth, rate limiting, or security headers — [RT]
- **Evidence:** anyone who can reach port 3000 can read the whole history (GET) and spend Gemini quota (POST). `X-Powered-By: Express` present; no helmet-style headers. CORS only restricts browsers, not curl.
- **Root cause:** `server.js` mounts only `cors` and `express.json`; the app was built as a single-user local exercise, so no auth, limits or headers were added.
- **Fix:** rate limit POST, `helmet`, disable `x-powered-by`; add auth only if the app will be shared/deployed.
- **Files:** `chatgpt-clone-backend/server.js` · new middleware · `package.json`.

#### BE-08 · Medium · Startup log prints the DB password — [RT]
- **Root cause:** `db.config.js` L16–22 logs `process.env.*` including `DB_PASSWORD`.
- **Fix:** delete the log or print host/db only.
- **Files:** `chatgpt-clone-backend/db/db.config.js` (L16–22).

#### BE-13 · High (deploy blocker) · Trailing space in an import path — [ST]; boots fine on Windows [RT]
- **Evidence:** `import … from "./controller/chat.controller.js ";` (note the space). Windows ignores trailing spaces in file names so it resolves here; Linux/macOS look for a file literally ending in a space → `ERR_MODULE_NOT_FOUND`. **Not reproduced** (no Linux available).
- **Root cause:** typo in the import specifier.
- **Fix:** remove the space.
- **Files:** `chatgpt-clone-backend/src/api/chat/chat.routes.js` (L5).

#### BE-09 · Low · Startup robustness — [RT]
- DB failure: logs the error but exits **code 0**; port in use: raw stack trace; typo "locahost"; port hard-coded.
- **Root cause:** `startServer`'s `catch` only logs and never exits non-zero; the `app.listen` callback `throw`s outside any handler, so a port clash becomes an uncaught exception.
- **Fix:** `process.exit(1)` in the catch; friendly `EADDRINUSE` message; `PORT` from env.
- **Files:** `chatgpt-clone-backend/server.js` (L19–34).

#### BE-10 · Low · `token_count` doesn't mean what its name says — [RT] data
- Assistant rows store the whole request's `totalTokenCount` (880–3,259 for short replies, incl. system prompt + history); user rows are always 0; GET doesn't return it.
- **Root cause:** the service saves `usageMetadata.totalTokenCount` (system prompt + history + reply) into `token_count` and never sets it for user rows.
- **Fix:** store prompt/response tokens separately or rename the column; decide whether the UI needs it.
- **Files:** `…/services/chat.services.js` (L62–67, L116–119) · `db/schema.sql`.

#### BE-11 · Low · Dead / noisy code — [ST]
- `backend/index.js` (scratch server on port 3001 with a route that throws on purpose); unused `import { Connection } from "mysql2"` (services L1); debug `console.log(totalTokenCount)` (L62); try/catch blocks that only rethrow (controller L10–20, L24–34; service L88, L131); table named `conversations` actually stores *messages*.
- **Root cause:** leftovers from learning/exercise iterations committed without cleanup.
- **Fix:** delete `index.js`; remove the unused import and the debug log; drop the no-op try/catch blocks; rename the table to `messages` together with XX-01.
- **Files:** `chatgpt-clone-backend/index.js` · `chatgpt-clone-backend/src/api/chat/services/chat.services.js` · `chatgpt-clone-backend/src/api/chat/controller/chat.controller.js`.

#### BE-12 · Low · Hard-coded CORS origin and port — [RT] headers; browser block [NT]
- Server answers `Access-Control-Allow-Origin: http://localhost:5173` for *every* origin, so Vite's fallback port 5174 or `127.0.0.1` would be blocked by the browser (I could not load the app from `127.0.0.1` — Vite didn't bind it — so the browser-side block is inferred from headers).
- **Root cause:** `cors({ origin: "http://localhost:5173" })` and `app.listen(3000)` use literals; a single string origin is echoed for every request.
- **Fix:** `CORS_ORIGIN` / `PORT` env vars (comma-separated allow-list).
- **Files:** `chatgpt-clone-backend/server.js` (L8–12, L25).

### Frontend

#### FE-01 · High (deploy blocker) · Import path casing mismatch — [ST]; works on Windows [RT build passes]
- **Evidence:** `App.jsx` L5 imports `./components/Sidebar/Sidebar`; on disk and in git it is `SideBar/SideBar.jsx`. `SideBar.jsx` L11 imports `./Sidebar.module.css`; file is `SideBar.module.css`. A script checking all 13 relative imports against exact directory entries found exactly these two. Fails on case-sensitive systems — Linux, CI, Docker, Vercel/Netlify, case-sensitive volumes (macOS's default APFS is case-insensitive, so it likely resolves there). **Not reproduced** (no case-sensitive FS available).
- **Root cause:** the folder/files are named `SideBar` while the import strings say `Sidebar`; Windows ignores case, so nothing complained.
- **Fix:** make the casing agree (rename folder/files with `git mv` in two steps on Windows, or correct the two import strings).
- **Files:** `chatgpt-clone-frontend/src/App.jsx` (L5) · `chatgpt-clone-frontend/src/components/SideBar/SideBar.jsx` (L11).

#### FE-02 · High · No responsive behaviour; clipped below ~800 px — [RT]
- **Evidence:** at 768 and 375 px the content is 803 px wide inside the viewport (avatar, code blocks, input cut off; nav labels wrap); `body{overflow:hidden}` means no horizontal scroll. Zero `@media` rules exist.
- **Root cause:** `.chat` (flex item) lacks `min-width:0`, so the input/code blocks force ≥ ~662 px; sidebar is a fixed 260 px, always shown; `height:100vh`.
- **Fix (validated at runtime by injecting CSS against a mocked history with a realistic wide code block; no files changed):** `main{min-width:0}` + hide the sidebar at ≤768 px + `min-width:0` on the message `.content`. With **only the first two**, the code block still overshot the viewport at 375 px (right edge 397 px); with all three, 1440 / 768 / 375 px render without clipping and the code block scrolls inside its own box. Productionise as a real collapsible sidebar driven by the existing collapse icon (hiding it alone leaves no way to open it); use `100dvh`.
- **Files:** `chatgpt-clone-frontend/src/App.css` (`.chat`) · `…/components/SideBar/SideBar.module.css` + `SideBar.jsx` · `src/App.jsx` (toggle state) · `ChatMessage.module.css` / `ChatInput.module.css` (mobile padding).

#### FE-05 · Medium · Poor failure UX — [RT]
- Error text appears in an ordinary assistant bubble (indistinguishable from a reply); text is generic (BE-03); the typed message is cleared immediately (`ChatInput.jsx` L12–13) so it can't be retried; the temp user bubble isn't marked failed; after reload the error vanishes and the user's message reappears alone (orphan).
- **Root cause:** the `catch` in `handleSendMessage` fabricates an `assistant` message from `error.response?.data?.message` (always undefined — BE-03) and never marks the temp user message; `ChatInput` clears its text right after calling the handler (L12–13).
- **Fix:** distinct error style with a **Retry** button; restore input text on failure; mark failed bubbles.
- **Files:** `src/App.jsx` (L158–177) · `MessageList.jsx` · `ChatMessage.jsx` + `.module.css` · `ChatInput.jsx`.

#### FE-06 · Medium · Silent failure when history can't load — [RT-mock]
- Backend down → page shows "What are you working on?" and nothing else; only a `console.error`.
- **Root cause:** the fetch `catch` only logs; the empty state shows whenever `conversations.length === 0`, so "no history" and "failed to load" look identical.
- **Fix:** `loadError` state with message + retry.
- **Files:** `src/App.jsx` (L79–86) · `MessageList.jsx`.

#### FE-07 · Medium · Input loses focus after each send — [RT]
- **Root cause:** `disabled={isLoading}` on the input (`ChatInput.jsx` L28); after re-enable, `activeElement` is `BODY`.
- **Fix:** use `readOnly` + guard in `handleSubmit`, or refocus with a ref when loading ends.
- **Files:** `src/components/ChatInput/ChatInput.jsx` (L22–29).

#### FE-08 · Medium · Markdown gaps — [RT]
- Tables, `~~strike~~`, task lists render as raw text (no `remark-gfm`; not in `package.json`). Code blocks have 0 syntax-colour spans: the highlighter import is **commented out** (`ChatMessage.jsx` L3–4) though `react-syntax-highlighter` is a dependency. No copy-code button.
- **Root cause:** react-markdown's core has no GFM support and `remark-gfm` was never added; the highlighter import was commented out and `components` is unset.
- **Fix:** add `remark-gfm`; enable the highlighter via `components.code`; optionally add a copy button (small enhancement, not implied by the UI).
- **Files:** `src/components/ChatMessage/ChatMessage.jsx` · `ChatMessage.module.css` · `chatgpt-clone-frontend/package.json`.

#### FE-09 · Medium · Long content overflows — [RT]
- A 260-char unbroken string spills out of the user bubble past the avatar and off-screen; a 300-char token overflows an assistant message; a wide code block extends past the message column.
- **Root cause:** `.content{white-space:pre-wrap}` with no `overflow-wrap`; flex children without `min-width:0`.
- **Fix:** `overflow-wrap:anywhere; min-width:0` on `.content`; keep `pre{overflow:auto}` inside a constrained container. (Runtime-verified: `min-width:0` on `.content` keeps the code block inside the message column at 1440/768/375 px. `overflow-wrap` was not separately tested.)
- **Files:** `src/components/ChatMessage/ChatMessage.module.css` (L32–47, L134–142).

#### FE-10 · Medium · Accessibility — [RT]
- Tab order = 1 icon button → 7 links → input. Header model selector, avatar, "+", mic are non-focusable `div`s with `cursor:pointer`. Sidebar items are `<a href="#">` used as buttons (changes the URL). Sole `<button>` and the input have no accessible name. No `aria-live` for new messages.
- **Root cause:** controls were built from `div`/`a` for styling convenience; no semantic elements, labels or live regions.
- **Fix:** real `<button>`s with `aria-label`; label the input; `aria-live="polite"` on the list.
- **Files:** `SideBar.jsx` · `ChatHeader.jsx` · `ChatInput.jsx` · `MessageList.jsx`.

#### FE-11 · Medium · `npm run lint` fails (exit 1) for reasons unrelated to live code — [RT]
- 11 errors: 9 in `__MACOSX/**/._*.jsx` (binary junk, 33 files tracked in git) + 2 in the stale `frontend/` copy. **Live `src/` lints clean.**
- **Root cause:** zip-extraction artifacts and the starter copy were committed, and `eslint.config.js` only ignores `dist`.
- **Fix:** delete `__MACOSX/` and `frontend/` (after your confirmation) and/or add them to `globalIgnores`.
- **Files:** `chatgpt-clone-frontend/__MACOSX/` · `chatgpt-clone-frontend/frontend/` · `chatgpt-clone-frontend/eslint.config.js` (L8).

#### FE-12 · Low · Markdown links open in the same tab — [RT]
- `target` and `rel` are empty.
- **Root cause:** react-markdown renders a plain `<a href>` and no custom `a` component is supplied.
- **Fix:** custom `a` component with `target="_blank" rel="noopener noreferrer"`.
- **Files:** `chatgpt-clone-frontend/src/components/ChatMessage/ChatMessage.jsx`.

#### FE-13 · Low (decision needed) · Placeholder controls — [RT]
- Images, Apps, Deep research, Codex, Projects, collapse icon, compose icon, model selector, avatar ("AB" hard-coded, `ChatHeader.jsx` L12), "+" attach, mic. **Options:** remove them, or implement the ones you want (collapse icon pairs with FE-02).
- **Root cause:** the UI was built as a visual copy of ChatGPT; no handlers or routes were written for these controls.
- **Fix:** decision-dependent — remove or implement (see Decision 3).
- **Files:** `chatgpt-clone-frontend/src/components/SideBar/SideBar.jsx` · `chatgpt-clone-frontend/src/components/ChatHeader/ChatHeader.jsx` · `chatgpt-clone-frontend/src/components/ChatInput/ChatInput.jsx`.

#### FE-14 · Low · Visual/CSS polish — [RT]/[ST]
- Sidebar `border-right: 5px` (`SideBar.module.css` L7) renders as a thick bar. `index.css` and `App.css` duplicate `:root`, reset and `body`, and both `@import` the same Google Font (render-blocking ×2). `.main` in `index.css` (L36–41) is never used (app uses `.chat`). Sidebar CSS defines `footer/user/avatar/userInfo/userName/userPlan` (L68–113) that no JSX uses — looks like a planned user footer. Tab title is `chatgpt-clone`.
- **Root cause:** styles copied from the Vite template plus a first draft, never consolidated.
- **Fix:** one global stylesheet; one font load (a `<link>` with preconnect in `index.html`); `1px` border; delete unused rules (or build the planned user footer); a proper tab title.
- **Files:** `chatgpt-clone-frontend/src/index.css` · `chatgpt-clone-frontend/src/App.css` · `chatgpt-clone-frontend/src/components/SideBar/SideBar.module.css` · `chatgpt-clone-frontend/index.html`.

#### FE-15 · Low · Hard-coded API URL — [ST]
- `const API_BASE_URL = "http://localhost:3000/api"`.
- **Root cause:** URL literal in source.
- **Fix:** `import.meta.env.VITE_API_URL` with a `.env.example`.
- **Files:** `chatgpt-clone-frontend/src/App.jsx` (L11).

#### FE-16 · Low · Repo hygiene — [ST]
- 5 of 6 `public/` SVGs unreferenced (only `openai-dark.svg` is used); `react-syntax-highlighter` unused until FE-08; frontend README is the Vite template; no backend README or `.env.example`; schema has no migration/setup step; `Architecture.png` route differs from code; stale nested `frontend/` (port 3777, different response shape).
- **Root cause:** starter-template and zip leftovers; documentation was never written beyond the template README.
- **Fix:** delete unreferenced assets; write short READMEs (setup, schema, env vars) and `.env.example` for both packages; document the real route.
- **Files:** `chatgpt-clone-frontend/public/*` · `chatgpt-clone-frontend/README.md` · new `chatgpt-clone-backend/README.md` · new `.env.example` in each package.

### Cross-cutting

#### XX-01 · High · No conversation model — "New chat" cannot work — [RT]
- **Evidence:** every message lives in one table/thread; "New chat" and "Search chats" are visible but dead; context can't be reset (injera answer began "Hello Zed!").
- **Root cause:** schema has no conversation concept (table `conversations` holds messages); API has only list-all + append.
- **Fix:** `conversations(id,title,created_at)` + `messages(id,conversation_id,role,content,…)`; endpoints to create/list/open/delete; sidebar history list; New chat resets context. *This is a feature, not a patch — see Decision 2.*
- **Files:** `db/schema.sql` (+migration) · `src/api/main.routes.js` · `chat/chat.routes.js` · controller · services · `src/App.jsx` · `SideBar.jsx`.

#### XX-02 · Medium · No automated tests in either package — [ST]
- Neither `package.json` has a test script or test files. Every bug above was found manually.
- **Root cause:** built incrementally as exercises; no test tooling configured.
- **Fix:** add backend API tests (Node test runner + supertest, DB + Gemini mocked) and a few frontend component tests as fixes land.
- **Files:** `chatgpt-clone-backend/package.json` · `chatgpt-clone-frontend/package.json` · new `chatgpt-clone-backend/test/` · new `chatgpt-clone-frontend/src/**/*.test.jsx`.

---

## 7. Not tested (and why)

| Item | Why |
|------|-----|
| Linux / case-sensitive-filesystem behaviour (BE-13, FE-01), and macOS for BE-13 | Only Windows available; flagged **[ST]** |
| Clean end-to-end send *in the browser* against real Gemini | 2 attempts failed (503, then BE-01); curl path passed twice; UI path verified with a mocked 201 in the real browser |
| Browser CORS block from `127.0.0.1` / port 5174 | Vite didn't bind `127.0.0.1`; headers verified only |
| Truncated replies at `maxOutputTokens: 4096` | Would need long-answer live calls; not attempted |
| Concurrent requests / two tabs interleaving rows | Not exercised; no locking exists in the code |
| Firefox/Safari, real phones/touch, screen readers | Only headless Chrome used |
| Production serve (`vite preview`) and deployment | Out of scope for this pass; only `vite build` run |
| Stale nested `frontend/` app | Deliberately not run (confirmed stale: port 3777, different response shape) |
| Mid-session DB outage | Only startup failure tested |
| Streaming, auth/users, regenerate/edit/copy-message, stop-generation | Not implemented and **not implied by the UI** — listed for awareness only, not defects |

---

## 8. Ordered fixing roadmap

Each phase leaves the app working and testable. Verify each with the check shown.

| Phase | Goal | Issues | "Done" check |
|-------|------|--------|-------------|
| **0 · Prep** | Clean slate | Decide DB cleanup (§0.1); create a fix branch | App history shows no orphan bubbles |
| **1 · Data integrity & core send path** | Stop losing/corrupting messages | **BE-01** charset → **BE-02** atomic save + alternating history → **BE-04** validation → **BE-03** error envelope & friendly messages → **BE-05** retry/timeout | Emoji reply saves; forced Gemini failure leaves **0** orphan rows; `{}` → 400; 503 shows a readable message |
| **2 · Deploy blockers & hygiene** | Make it portable and clean | **BE-13**, **FE-01** casing, **FE-11** remove `__MACOSX`/stale copy, **BE-08** password log, **BE-12/FE-15** env config, **BE-09**, **BE-11**, **FE-16** docs/`.env.example` | `npm run lint` exits 0; build passes on a case-sensitive FS (e.g. WSL/CI); `npm start` works from a Linux container |
| **3 · Frontend resilience** | Honest UI under failure | **FE-05** error bubble + retry + restore text, **FE-06** load error, **FE-07** focus | Kill backend → visible error + Retry; type → send → keep typing without clicking |
| **4 · Rendering quality** | Chat output reads well | **FE-08** GFM + highlighting + copy, **FE-09** overflow, **FE-12** links | Table renders; long URL wraps; code has colours |
| **5 · Responsive + a11y** | Works on any screen/keyboard | **FE-02** (+ collapsible sidebar), **FE-10**, **FE-14** | 375/768/1440 screenshots clean, no horizontal clip; full keyboard path |
| **6 · Conversations** *(needs Decision 2)* | Make "New chat" real | **XX-01**, **BE-06**, **BE-10** | New chat starts fresh context; history list switches threads |
| **7 · Placeholders** *(needs Decision 3)* | No dead buttons | **FE-13** | Every visible control works or is gone |
| **8 · Hardening & tests** | Safe to share | **BE-07**, **XX-02** | Rate limit returns 429; tests run in CI |

Why this order: Phase 1 first because every later test (and your own use) is otherwise disrupted by lost replies and poisoned history. Phase 2 is cheap and removes the "works on my machine" risk early. Phase 6 is deliberately late: it's the only large change (schema + API + UI) and should land on a stable base.

---

## 9. Decisions I need from you before fixing

1. **Row cleanup:** OK to delete my test rows 61–68 (and optionally old orphans 55, 58)?
2. **Conversation model (XX-01):** build real multi-chat (new tables/endpoints/sidebar list), or keep the single-thread design and just remove "New chat"/"Search chats"?
3. **Placeholder controls (FE-13):** remove Images/Apps/Deep research/Codex/Projects/model selector/attach/mic, or implement some?
4. **Deletion of `chatgpt-clone-frontend/__MACOSX/` and `chatgpt-clone-frontend/frontend/`:** confirm they're disposable (the `.zip` of the project also sits one level up).
5. **Deployment target:** local-only learning project, or will it be hosted? (Hosted raises BE-07, BE-13, FE-01 to must-fix.)

---

## 10. Appendix — how this was tested

- **Backend:** started `node server.js`; `curl` for 12 request shapes (valid, blank, missing, null, numeric, malformed JSON, no body, oversized, unknown route, other methods, CORS ×4, headers); read-only MySQL inspection (`SHOW CREATE TABLE`, counts, role distribution, sql_mode); emoji insert tested on a session-only `TEMPORARY TABLE`; startup tested with a wrong DB password and with the port already in use. Server logs were viewed with the DB password masked; the raw log was deleted afterward.
- **Live AI:** 6 real requests — 2 full successes, 2 × Gemini 503, 2 × emoji-save 500.
- **Frontend:** `npm run lint` (as configured, and `src/` only), `vite build` into a temp folder, a script comparing every relative import to exact on-disk casing, then headless Chrome (puppeteer-core installed in a temp folder, outside the project) at 1440/768/375 px: console + network capture, 13-control click audit, Tab-order audit, real Enter-key and button sends, plus mocked-backend scenarios (503 error, backend down on POST and on GET, empty history, long/unsafe content, slow reply) using response shapes captured from the real server. The responsive fix was validated by injecting CSS at runtime only.
- **Scripts/screenshots (temporary, outside the project):** `<temporary scratch folder>/` (`driver\pass1.mjs`–`pass3.mjs`, `casing-check.mjs`, `shot-*.png`).
