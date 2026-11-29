# Milestone 3 — RAG Frontend Implementation Guide

Permanent reference for building the RAG ("Knowledge Base") frontend. Read this first when continuing in a new conversation; then check **§9 Progress tracking** for the current state and **§10 Final verification** for the completed result.

> **Current status: Phases 0–8 complete and verified; README updated; committed as the Milestone 3 frontend checkpoint after backend checkpoint `4744ae0` (not pushed).**

> Status legend: ✅ done and verified · ⏳ in progress · ⬜ planned · ❓ pending decision

---

## 1. Project overview

**Goal:** replace the placeholder page at `/rag-documents` with the "Private PDF library": upload PDFs, see their processing status, preview a PDF, run semantic search inside one PDF, and ask questions answered by AI from that PDF only (with citations), and delete PDFs.

**Scope**
- Frontend only (`frontend/`). The RAG backend is complete (Stages 0–7, commit `4744ae0`).
- One new page plus its components and an API service. The only existing file to change is `src/App.jsx` (swap the placeholder element) — and, in Phase 8, the root `README.md` notes that say RAG is a placeholder.
- Milestone 1 (auth) and Milestone 2 (questions/answers) must not change (§7).

---

## 2. Existing frontend architecture (verified)

| Item | Details |
|---|---|
| Stack | React 19, Vite 8, react-router-dom 7, axios 1.21.1, CSS Modules, lucide-react (icons), react-markdown 10, framer-motion. Node v24. |
| Entry | `src/main.jsx` → `<StrictMode><App/>` (effects run twice in dev). |
| Routing | `src/App.jsx`. Public: `/`, `/auth`. Protected (inside `<Layout/>`, each wrapped in `<ProtectedRoute>`): `/dashboard`, `/questions/ask`, `/my-questions`, `/question/:questionHash`, **`/rag-documents` → currently `<h1>RAG Documents Page</h1>` placeholder**. |
| Shell | `components/Layout/Layout.jsx` (Sidebar + Navbar + Footer + `<Outlet/>`); title/subtitle per path — **already has** `/rag-documents` → "Knowledge base" / "Private PDF library: reader, semantic search, and AI answers with citations per document." `components/Sidebar/Sidebar.jsx` **already has** "Knowledge Base" → `/rag-documents` (FileText icon). No change needed in either. |
| Auth | `contexts/AuthContext.jsx` (`useAuth()` → `user`, `isAuthenticated`, `loading`, `logout`); token and user in `localStorage` (`token`, `user`). `ProtectedRoute` redirects to `/auth`. |
| API client | `services/core/api.client.js`: `apiClient` (axios) with `baseURL = VITE_API_BASE_URL \|\| http://localhost:3777`, **`timeout: 10000`**, **default `Content-Type: application/json`**; request interceptor adds `Authorization: Bearer <token>`; response interceptor on 401 (non-auth URLs) clears storage and redirects to `/auth`. **Do not modify** (shared with M1/M2). |
| Service pattern | `services/<feature>/<feature>.service.js`: async functions returning `response.data` (backend envelope), errors rethrown as the axios error; exported as an object (`questionService`, `answerService`). Per-request timeout overrides are used (e.g. `ANSWER_FIT_TIMEOUT_MS = 60_000`). |
| Page pattern | Page-local `useState`/`useEffect`; each page defines `getErrorMessage(error)` reading `error.response.data.msg` (fallbacks). No global store. |
| Reusable pieces | `components/RagAnswerBody/RagAnswerBody.jsx` — renders an answer string as Markdown with copyable fenced code blocks (**exists, unused so far; intended for the AI answer**). `styles/pageStates.module.css` — `pageStates__message(--loading/--empty/--error)`, `pageStates__panel`. `lib/utils.js` — `timeAgo`, `isAuthoredByUser`. |
| Styling | CSS Modules per component (`Name/Name.jsx` + `Name.module.css`), BEM-like class names; design tokens in `src/index.css` (`--primary #f97316`, `--surface`, `--border`, `--success(-light)`, `--warning(-light)`, `--error(-light)`, `--radius-*`, `--shadow-*`). |
| Tooling | `npm run dev` (Vite, default `http://localhost:5173`), `npm run build`, `npm run lint`. `vitest.config.js` exists but **no test tooling is installed** (`vitest`, `jsdom`, Testing Library absent; `src/test/setup.js` missing) — `npm test` cannot run today. |

---

## 3. Design reference

Location: **`frontend/ui-designs/rag-documents/`** (9 PNGs). One page, inside the authenticated layout.

| File | What it shows |
|---|---|
| `rag-documents-page.png` | Intro card ("KNOWLEDGE BASE" eyebrow, "Private PDF library", description); **Library** panel (left) with upload box and one READY document; right panel prompt "Choose a document from the library…". |
| `rag-list-loading.png` | Library shows "Loading your library…". |
| `rag-list-empty.png` | "Your library is empty. Upload a PDF to index it for search and Q&A." |
| `rag-list-error.png` | Full-width red banner "Could not load documents." above the panels; library shows the empty text. |
| `rag-uploading.png` | Choose file disabled, "Uploading…" button, selected file row with name + size ("frontend-guide.pdf 2.40 MB"). |
| `rag-selected-pending.png` | Selected doc with PROCESSING badge; right panel: "This document is not ready for preview or AI tools. Current status: **processing**." |
| `rag-preview-loading.png` | Ready doc selected: **Reader** ("Inline preview of the selected PDF." / "Loading document preview…"), **Semantic search** (label "Search query", placeholder "Describe the topic or phrase you are looking for", Search button), **Ask with AI** (note about citations and copyable code blocks, "Question" textarea, placeholder "Ask a clear question in plain language. If the document does not cover it, the model should say so.", Ask button). |
| `rag-search-error.png` | Red box under Search: "Search failed." |
| `rag-ask-error.png` | Red box under Ask: "Could not get an answer." |

**UI details:** upload box text "Accepted format: PDF. Maximum file size is enforced by the server."; Upload button disabled until a file is chosen; "No file selected."; library item = title + status badge (READY green, PROCESSING amber) + trash button; selected item has an orange border.

**Not covered by the designs (see §6):** search results list, successful AI answer + citations, FAILED badge, delete confirmation, upload success feedback. **Inconsistency:** most mockups show navbar title "Forum"; `rag-documents-page.png` shows "Knowledge base" — keep the existing `Layout.jsx` title ("Knowledge base").

---

## 4. Backend integration

Full contract: **`backend/docs/RAG_API_FRONTEND_INTEGRATION.md`** (verified with live responses). Postman: `backend/postman/Evangadi_RAG_Collection.json` + `RAG_POSTMAN_TESTING_GUIDE.md`; test files in `backend/postman/fixtures/` (`rag-sample.pdf`, `rag-image-only.pdf`, `rag-fake-signature.pdf`, `rag-not-a-pdf.txt`).

**Conventions**
- All routes require `Authorization: Bearer <JWT>` (added by `apiClient`). Users only see their own documents; a foreign document is 404.
- Success: `{ success: true, message, data }`. Error: `{ msg }`. Fields are `snake_case`; `user_id`/`storage_path` are never returned.
- `documentId` must be a positive integer, else 400.
- Status codes: 400 validation / not ready, 401 auth, 404 not found, 500 server, 503 Gemini unavailable (retry later).
- CORS: backend allows only the origins in `CORS_ORIGINS` (all origins if unset). Local `backend/.env` is set to `CORS_ORIGINS=http://localhost:5173` — run the frontend on that origin (if Vite picks another port, add it to the comma-separated list and restart the backend). `Content-Disposition` is exposed.

**Document object:** `document_id, title, mime_type, byte_size, status ("ready" | "failed"; "processing" only during the upload request), error_message (string|null), created_at, updated_at`.

| # | Method & path | Request | 2xx response `data` | Notes |
|---|---|---|---|---|
| 1 | `POST /api/rag/documents` | `multipart/form-data`, field **`file`** (PDF: MIME + `.pdf` + `%PDF-`, ≤ 10 MB; ≤ 20 docs/user) | 201 document object; `message` "Document uploaded and processed." (`status:"ready"`) **or** "Document uploaded but processing failed." (`status:"failed"`, `error_message`) | Processing runs inside the request (seconds). 400 msgs: "Only PDF uploads are allowed", "Uploaded file is not a valid PDF.", "PDF is too large for the upload limit (10 MB).", "PDF file is required (field name: file)", "You can upload at most 20 PDFs. Delete one to add another." |
| 2 | `GET /api/rag/documents/:id/search?query=&k=` | `query` 1–2000 chars; `k` 1–20 (default 5) | 200 `{ query, results: [{ chunk_id, chunk_index, score, excerpt, page_start, page_end }] }` best first; `results` may be `[]` | Not ready → 400 "Document is not ready for search (status: …)." |
| 3 | `POST /api/rag/documents/:id/query` | JSON `{ "query": "…" }` (1–2000 chars) | 200 `{ answer, citations: [{ ref, chunk_index, chunk_id, page_start, page_end }], chunks_used: [chunk_id…] }` | `answer` is Markdown with `[n]` markers; `ref` is 1-based into `chunks_used`. `citations: []` ⇒ not answered by the document (may be the fixed text "I could not find information about this in the document."). Not ready → 400 "Document is not ready for querying (status: …)." 503 on Gemini failure. |
| 4 | `GET /api/rag/documents/:id` | — | 200 document object | 404 "Document not found". |
| 5 | `GET /api/rag/documents/:id/file` | — | 200 PDF bytes (`application/pdf`, `inline`) | Needs the Bearer header ⇒ fetch with `responseType: "blob"` and show via `URL.createObjectURL` in an `<iframe>`. Errors arrive as a Blob containing `{ msg }`. 404 "Document file not found" for failed docs. |
| 6 | `GET /api/rag/documents` | — | 200 array of document objects, newest first, `[]` if none | No pagination (max 20). |
| 7 | `DELETE /api/rag/documents/:id` | — | 200 `{ id }`; message "Document deleted successfully." | Permanent (row, search data, PDF). Second delete → 404. |

**Client-side requirements found during inspection**
1. Upload must send `headers: { "Content-Type": "multipart/form-data" }` — with the client's JSON default, axios 1.21.1 converts `FormData` to JSON (`node_modules/axios/lib/defaults/index.js:57`).
2. Override the 10 s timeout for upload (≈120 s) and query (≈60 s); also for the file blob.
3. Ignore stale responses when the selected document changes; revoke object URLs; guard StrictMode double effects.
4. Jump-to-page via `#page=N` on a blob URL works in Chromium PDF viewers only — treat as optional.

---

## 5. Implementation roadmap

Rules for every phase: stop after the phase, report, wait for approval; lint must stay at the baseline (16 pre-existing errors, none in new files); build must pass.

| Phase | Objective | Files | Checkpoint | Status |
|---|---|---|---|---|
| 0 | Baseline: commit backend Stage 7, record build/lint baseline, confirm backend ready | — | Clean tree; baseline recorded | ✅ |
| 1 | RAG API service: list, get, upload (multipart + long timeout), search, query (timeout), getFile (blob), delete; blob-error → `msg` helper | `src/services/rag/rag.service.js` (new) | Build passes, lint baseline unchanged | ✅ |
| 2 | Page + library: intro card, 2-column layout, list loading/empty/error, status badges (READY / PROCESSING / **red FAILED**), selection, right-panel prompts; replace placeholder route | `src/pages/RagDocuments/RagDocuments.jsx` + `.module.css` (new); `src/components/RagLibrary/` (new); `src/App.jsx` (modify) | Matches `rag-documents-page`, `rag-list-loading/empty/error` | ✅ |
| 3 | Upload: picker, name + size, PDF/10 MB hints, Uploading state, ready/failed result, list refresh, **auto-select the new document (also when failed)** | `RagLibrary` | Matches `rag-uploading` | ✅ |
| 4 | Delete: trash + **inline confirmation**, list update, clear selection | `RagLibrary` | Manual check | ✅ |
| 5 | Reader: blob fetch, iframe, loading, not-ready panel (failed → `error_message`), missing-file error, cleanup | `src/components/RagReader/` (new) | Matches `rag-preview-loading`, `rag-selected-pending` | ✅ |
| 6 | Semantic search: form (1–2000 chars), **result cards (page range, score, excerpt)**, error box | `src/components/RagSearchPanel/` (new) | Matches `rag-search-error` | ✅ |
| 7 | Ask with AI: textarea, `RagAnswerBody`, **clickable citation chips**, not-found handling, error box | `src/components/RagAskPanel/` (new) | Matches `rag-ask-error` | ✅ |
| 8 | Verification & docs: full test plan (§8), update this guide (§10) and the root `README.md` (done after Phase 8 on request) | this guide, `README.md` | Final report | ✅ |

---

## 6. Approved design and implementation decisions

✅ **Approved by the user** (before Phase 1). These are binding for Phases 1–8.

| # | Topic | Approved decision | Applies to |
|---|---|---|---|
| 1 | Search results (no mockup) | **Individual cards**, each showing the **page range** (`page_start`–`page_end`), the **similarity score**, and the **excerpt**. | Phase 6 |
| 2 | AI answer (no mockup) | Render `answer` with the existing **`RagAnswerBody`**; show **clickable citation chips** built from `citations` (page range per chip). | Phase 7 |
| 3 | Delete confirmation | **Small inline confirmation** on the library item (no `window.confirm`). | Phase 4 |
| 4 | Error messages | **Friendly message** (design wording, e.g. "Search failed.", "Could not get an answer.", "Could not load documents.") **plus the safe, specific backend `msg`** when one is returned (e.g. "query must be at most 2000 characters"). | Phases 2–7 |
| 5 | FAILED documents | **Red FAILED badge** in the library; the backend's **`error_message`** is shown for the selected failed document. | Phases 2, 5 |
| 6 | Testing | **Existing lint, build and manual testing only. Do not install new dependencies** (no vitest/jsdom/Testing Library). | All phases |
| 7 | After upload | **Automatically select the newly uploaded document — also when its processing failed** (so the FAILED state and reason are shown immediately). | Phase 3 |

Citation chip click (resolved in Phase 7, per the user's Phase 7 request "navigate to the corresponding PDF page where supported"): the Reader re-creates its viewer at `<objectURL>#page=<page_start>` and scrolls into view. Honoured by Chromium and Firefox viewers; other browsers stay on page 1. Chips without `page_start` are shown but not clickable.

Already settled (backend, binding for the frontend): `snake_case` fields; no `user_id`/`storage_path`; 10 MB limit; query length 2000; default `k` = 5; processing failures return 201 with `status: "failed"`.

Already settled (backend, binding for the frontend): `snake_case` fields; no `user_id`/`storage_path`; 10 MB limit; query length 2000; default `k` = 5; processing failures return 201 with `status: "failed"`.

---

## 7. Project protection rules

1. **Milestones 1 and 2 must remain unchanged.** Do not edit `Auth`, `Dashboard`, `Landing`, `MyQuestions`, `PostQuestion`, `QuestionDetails`, `AuthContext`, `auth/question/answer` services, `api.client.js`, `Navbar`, `Sidebar`, `Layout`, `Footer`, `ProtectedRoute`, `index.css`, `pageStates.module.css`.
2. Only existing file to modify for the feature: `src/App.jsx` (route element + import). README update in Phase 8.
3. No redesign of existing pages; follow the RAG mockups and existing tokens/components.
4. No unrelated refactoring; **do not fix the 16 pre-existing lint errors** unless explicitly asked.
5. **No dependency changes** (decision 6: no new packages, including test tooling). Any future need requires explicit approval.
6. Backend is complete — do not change it from the frontend work; report backend issues instead.
7. Never commit secrets; never push. Commits only when the user asks; stage files explicitly (no `git add .`).
8. Work one phase at a time; stop and report after each.

---

## 8. Testing strategy

**Per phase (static)**
- `npm run build` → must pass (baseline: exit 0; one pre-existing ">500 kB chunk" warning).
- `npm run lint` → must still be **16 errors, all in the baseline files** (see §9); zero in new files.
- `git diff --stat` → only planned files changed.

**Automated frontend tests:** not used (decision 6 — no new dependencies; `npm test` cannot run because vitest is not installed). Verification relies on lint, build and the manual checks below. Backend behaviour stays covered by the backend suite (`backend`: `npm test`, 137 tests).

**How the UI was actually verified (Phases 2–8):** headless Google Chrome driven over the DevTools protocol by plain Node scripts (no packages; Node 24 built-in `WebSocket`), against the user's running Vite dev server (:5173) and backend (:3777), logged in as a synthetic `@example.test` test user, with real files chosen through the file input, real Gemini answers, and selected requests held/failed/faked via request interception to reach loading and error states. Scripts live only in the session scratchpad (not in the repo); every run deleted its test documents. Results per phase are in §9 and §10.

**Manual integration (real backend + database + Gemini)** — start backend (`backend`: `npm run dev`, port 3777) and frontend (`frontend`: `npm run dev`, port 5173):

| Scenario | Input | Expected |
|---|---|---|
| List states | empty account / backend stopped | empty text / "Could not load documents." |
| Upload ready | `rag-sample.pdf` | READY, appears in list |
| Upload failed processing | `rag-image-only.pdf` | FAILED + reason |
| Upload rejected | `rag-fake-signature.pdf`, `rag-not-a-pdf.txt`, > 10 MB file | Error message, nothing added |
| Reader | ready doc | PDF visible inline |
| Search | "late fee" | "five birr per day" passage, pages shown |
| Ask (answerable) | "How many books can a student borrow at a time?" | "three books … fourteen days" with page citations |
| Ask (absent) | "Who is the library director?" | No citations, "not in the document" |
| Delete | any doc | Removed from list, workspace reset |
| Isolation | second user | Cannot see first user's documents |
| Session | expired/removed token | Redirect to `/auth` |

**Regression (M1/M2)** — register, login, logout; Dashboard feed, keyword and AI semantic search; post question incl. draft coach; question details, answer, answer-fit; My Questions. Confirm `git diff` shows no changes to M1/M2 files.

---

## 9. Progress tracking

**Git**
- Branch `main`, 2 commits ahead of `origin/main` (not pushed).
- Latest checkpoint: **`4744ae0`** `feat(rag): stage 7 hardening, Postman collection and frontend API guide`.
- Previous: `fe41a3a` (RAG backend stages 1–6), `01c14ae` (stages 0–1).

**Backend status:** ✅ complete — 7 endpoints, 137/137 automated tests, Postman E2E 52 requests / 118 assertions passed, live Gemini verified. Known deferred limitations (documented, not to be handled in frontend work): no rate limiting, synchronous upload processing, non-atomic 20-doc limit, no PDF parse timeout, all vectors loaded per search/query.

**Frontend baseline (Phase 0, recorded after `4744ae0`)**
- `npm run build`: exit 0, ~0.7 s; CSS 69.89 kB, JS 673.41 kB (211.76 kB gzip); warning "Some chunks are larger than 500 kB" (pre-existing).
- `npm run lint`: exit 1, **16 errors, 0 warnings**, all pre-existing:
  - `src/components/RagAnswerBody/RagAnswerBody.jsx` — 11 × `no-unused-vars` (`_n`, lines 20–53)
  - `src/contexts/AuthContext.jsx` — `react-hooks/set-state-in-effect` (25), `no-useless-catch` (40, 57), `react-refresh/only-export-components` (90)
  - `src/services/auth/auth.service.js` — `no-unused-vars` (58)

**Local environment (verified before Phase 1)**
- Backend runs via **nodemon** (`npm run dev` in `backend/`) on port 3777. Nodemon watches `.js/.mjs/.cjs/.json` only — **after editing `backend/.env`, restart it** (e.g. `rs` in its terminal, or touch `index.js`).
- `backend/.env` (gitignored, local only): `CORS_ORIGINS=http://localhost:5173` added; unused `RAG_SEARCH_K` removed (search behaviour unchanged: default `k` = 5 in code). Verified on :3777 after the nodemon restart: origin `http://localhost:5173` allowed (preflight 204, `authorization, content-type` allowed); other origins get no `Access-Control-Allow-Origin`; RAG list and M2 questions respond 200.
- `RAG_SEARCH_K` is no longer in any code or configuration (`.env.example` cleaned in commit `4744ae0`, local `.env` cleaned now); only this note mentions it.

**Phase status**

| Phase | Status |
|---|---|
| 0 Baseline | ✅ complete (commit `4744ae0`) |
| 1 API service | ✅ complete (uncommitted) — see "Phase 1 result" below |
| 2 Page + library | ✅ complete (uncommitted) — see "Phase 2 result" below |
| 3 Upload | ✅ complete (uncommitted) — see "Phase 3 result" below |
| 4 Delete | ✅ complete (uncommitted) — see "Phase 4 result" below |
| 5 Reader | ✅ complete (uncommitted) — see "Phase 5 result" below |
| 6 Semantic search | ✅ complete (uncommitted) — see "Phase 6 result" below |
| 7 Ask with AI | ✅ complete (uncommitted) — see "Phase 7 result" below |
| 8 Final verification & docs | ✅ complete (uncommitted) — see §10 |

**Phase 1 result** — `src/services/rag/rag.service.js` exports `ragService` with `getDocuments()`, `getDocument(id)`, `uploadDocument(file)`, `searchDocument(id, query, k?)`, `queryDocument(id, query)`, `getDocumentFile(id, { signal }?)` (returns a Blob), `deleteDocument(id)`, plus timeout constants `RAG_UPLOAD_TIMEOUT_MS` (120 s), `RAG_QUERY_TIMEOUT_MS` (60 s), `RAG_SEARCH_TIMEOUT_MS` (30 s), `RAG_FILE_TIMEOUT_MS` (60 s). All methods return the backend envelope (file → Blob) and rethrow the axios error; for the file request a Blob error body is parsed so `error.response.data.msg` works like everywhere else. Verified: ESLint 0 problems in the file, full lint identical to baseline (16), build passes; all 7 functions exercised against the live backend through the real `apiClient` (21/21 checks, incl. 201 failed upload, 400/404 messages, Blob error parsing, abort signal); test documents deleted afterwards.

**Decisions:** ✅ all approved (§6).

**Phase 2 result**
- `src/pages/RagDocuments/RagDocuments.jsx` (+ `.module.css`): intro card, page-level error banner ("Could not load documents." + backend detail), two-column grid (stacks below 960 px), `WorkspacePanel` (inline in the page for now) with: no selection → prompt; `failed` → "could not be processed" + `error_message` (red); `processing`/other → design message "not ready for preview or AI tools. Current status: …"; `ready` → **temporary placeholder** (title + "reader, semantic search and Ask with AI will appear here") to be replaced in Phases 5–7. Documents request follows the MyQuestions pattern (setState only after the response; stale responses ignored) — satisfies the `react-hooks/set-state-in-effect` lint rule.
- `src/components/RagLibrary/RagLibrary.jsx` (+ `.module.css`): presentational; props `status` ("loading" | "error" | "success"), `documents`, `selectedId`, `onSelect`; items are `<button aria-pressed>`; also exports `RagStatusBadge` (READY green, PROCESSING/PENDING amber, FAILED red). **No upload box yet** (Phase 3 adds it to this component); no delete button yet (Phase 4).
- `src/App.jsx`: `/rag-documents` now renders `<RagDocuments />` (import + element only).
- Verification: ESLint 0 problems in new files, full lint identical to baseline (16), build passes; headless-Chrome check against the live backend + user's Vite (21/21): empty, populated (newest first, READY/FAILED badges), select failed (reason shown), select ready (placeholder), loading (request held), 500 error and network error banners (friendly + detail), processing (simulated list item), keyboard-focusable items, no console errors. One layout bug found and fixed during verification (status text split inside the flex notice box).

**Phase 3 result**
- `src/components/RagLibrary/RagUploadBox.jsx` (new, shares `RagLibrary.module.css`): hint text, hidden `<input type="file" accept="application/pdf,.pdf">` opened by **Choose file**, **Upload** button (disabled until a valid file; "Uploading..." while busy; both buttons disabled during upload), selected-file row (name + size, "2.40 MB" format, small files in KB) or "No file selected.", one red message area (`role="alert"`). Client validation before any request: `.pdf` name **and** MIME `application/pdf`, not empty, ≤ 10 MB ("This file is 11.00 MB. The maximum size is 10 MB."). Owns the chosen file + message; `onUpload(file)` resolves `""` on success (file cleared) or the error text (file kept for retry). Choosing a new file clears old messages.
- `RagLibrary.jsx`: renders `RagUploadBox` under the header; new props `isUploading`, `onUpload`. CSS appended for the box.
- `RagDocuments.jsx`: `handleUpload` (ref guard + `isUploading` → no duplicate submits) calls `ragService.uploadDocument`; on 201 (ready **or** failed) inserts the returned document at the top of the list, **selects it**, and bumps `reloadKey` so the list is re-fetched from the server (effect depends on `reloadKey`; a newer reload cancels an older in-flight one). Errors: "Upload failed. <backend msg>" (e.g. "Uploaded file is not a valid PDF."), "Upload failed. Network Error", timeout → "…server took too long…".
- Verification: ESLint 0 problems in RAG files, full lint identical to baseline (16), build passes; headless Chrome against the live backend + user's Vite (23/23): initial state, .txt rejected and 11 MB rejected client-side with no request, valid selection (name + size), Uploading state (request held) with both buttons disabled, double clicks → exactly one POST, READY result auto-selected + list re-fetched + box reset, FAILED result auto-selected with `error_message`, server 400 shown with file kept, network error, no console errors. Screenshot matches `rag-uploading.png`.

**Phase 4 result**
- `RagLibrary.jsx`: each `<li>` is now the card (selected style moved to the `li`) containing a row with the **select button** (`aria-pressed`, title + badge) and a separate **trash button** (`aria-label="Delete <title>"`, Lucide `Trash2`) — buttons are siblings, never nested. Local UI state: `confirmingId`, `deletingId`, `deleteError {id, message}`. Trash opens an inline confirmation inside the item ("Delete this document? This cannot be undone." + **Cancel** / **Delete**). While deleting: "Deleting...", Cancel and every trash button disabled; one delete at a time. Errors appear in the confirmation (`role="alert"`); Cancel clears them. New prop `onDelete(id)` → `Promise<string>` ("" on success).
- `RagDocuments.jsx`: `handleDelete` (ref guard) calls `ragService.deleteDocument`; on success removes the item, clears `selectedId` if it was the deleted one (other selections kept), and bumps `reloadKey` to re-fetch the list. 404 (already deleted elsewhere) is treated as success (item removed, no error). Other errors: "Could not delete the document. <backend msg>" / "… Network Error".
- `RagLibrary.module.css`: item/row/select/trash/confirmation styles (trash = white square with red icon, as in the design).
- Verification: ESLint 0 problems in RAG files, full lint identical to baseline (16), build passes; headless Chrome against the live backend (23/23): trash on every item (not nested), confirmation text + buttons, Cancel sends nothing, Deleting state (request held) with all delete controls disabled, double clicks → exactly one DELETE, success removes the item + clears the selected document + re-fetches the list + backend confirms deletion, non-selected delete keeps the selection, 500 and network errors shown with the item kept and retry possible, Cancel clears the error, 404 handled silently, deleting the last document shows the empty state, no console errors.

**Phase 5 result**
- `src/components/RagReader/RagReader.jsx` (+ `.module.css`, new): "Reader" heading + "Inline preview of the selected PDF."; fetches `ragService.getDocumentFile(id, { signal })` (Blob via the authenticated `apiClient`), wraps it as `application/pdf` if needed, `URL.createObjectURL`, shows it in `<iframe title="PDF preview: <title>">` (height `min(36rem, 70vh)`). States: loading ("Loading document preview...", design), error ("Could not load the document preview. <backend msg>" / Network Error / timeout), ready (iframe). Effect cleanup: abort the request, ignore late responses, `URL.revokeObjectURL`. Result stored per `documentId`, setState only in async callbacks (lint-safe).
- `RagDocuments.jsx`: the ready branch of `WorkspacePanel` now renders `<RagReader key={document_id} document={document} />` (the temporary Phase 2 placeholder and its `.ragDocuments__readyTitle` style were removed). Processing/failed panels unchanged; the reader is rendered only for `status === "ready"`. **Phases 6–7 add the search and Ask sections below the reader in this ready branch.**
- Verification: ESLint 0 problems in RAG files, full lint identical to baseline (16), build passes; headless Chrome against the live backend with `URL.createObjectURL/revokeObjectURL` instrumented (19/19): loading state (request held), iframe with `blob:` URL holding the exact PDF bytes (2344, `application/pdf`, `%PDF-`), switching documents revokes the old URL (revoked URL no longer readable), fast switch with the older response arriving last creates no URL and shows the newer document, failed document → no reader and no file request, 404 and network errors, deleting the open document and navigating away revoke everything (created = revoked = 5, live = 0), no console errors. The real PDF renders in Chrome's built-in viewer.

**Phase 5 decisions (approved by the user after review)**
1. Keep the browser-native PDF viewer (iframe + object URL); accept its browser/mobile limitations; **no PDF library**.
2. Add a **Try again** button to the preview error state, reusing the existing loading logic. ✅ Done (follow-up below).
3. Layout for READY documents: **Reader first, Semantic search below it, Ask with AI below Semantic search.**

**Phase 5 follow-up (Try again)** — `RagReader.jsx`: an `attempt` counter is part of the loading effect's dependencies; "Try again" increments it, re-running the same effect (abort/ignore/revoke unchanged). Results are keyed by `documentId` + `attempt`, so a retry shows the loading state again. Error box now holds the message (`<p>`) and a small white **Try again** button (`RagReader.module.css`). Verified: lint baseline unchanged, build passes; full Phase 5 browser suite re-run with retry checks (23/23): button shown on error, retry while still failing sends exactly one new request and shows the error again, retry after recovery shows loading then the PDF with one live URL, all original Phase 5 checks unchanged, every object URL still revoked (created = revoked = 6).

**Phase 6 result**
- `src/components/RagSearchPanel/RagSearchPanel.jsx` (+ `.module.css`, new): section with top divider, "Semantic search" heading + "Finds passages by meaning (embeddings), not only exact keywords.", labelled input "Search query" (placeholder "Describe the topic or phrase you are looking for"), orange **Search** button (Lucide `Sparkles`, "Searching..." while busy). Client validation on submit (trimmed): empty → "Enter a search query."; > 2000 → "The search query can be at most 2,000 characters (currently N)."; typing clears it; no request sent. Calls `ragService.searchDocument(id, trimmedQuery)` (k omitted → server default 5). States: loading ("Searching this document..."), results (summary "N passages found for “query”, most relevant first." + `<ol>` of cards: page range "Page X" / "Pages X–Y" / "Page unknown", "Similarity score: 0.xxx" (3 decimals), full excerpt), empty ("No passages in this document matched “query”. Try different wording."), error ("Search failed. <backend msg>" / Network Error / timeout). Duplicate protection: disabled button **and** an in-flight ref (Enter in the input would otherwise resubmit); only the latest request may update results.
- `RagDocuments.jsx`: ready branch renders `<div class=ragDocuments__readyWorkspace>` with `RagReader` then `RagSearchPanel`, each keyed by document id (switching documents clears query and results; late responses from a previous document are discarded with the unmounted panel). `.ragDocuments__readyWorkspace` added to the page CSS. **Phase 7 adds `RagAskPanel` after the search panel.**
- Verification: ESLint 0 problems in RAG files, full lint identical to baseline (16), build passes; headless Chrome against the live backend + Gemini (26/26): reader-before-search order, design texts, labelled input, empty / whitespace / 2001-character validation with no request, loading state, Enter/second submit blocked (exactly one request), trimmed query and no `k`, result cards equal to the backend's own response (count, order, page range, score, excerpt; top result "five birr per day"), switching clears results (also when switching back), a held search released after switching shows nothing, empty state, 503 and network errors, recovery after an error, failed documents have no search section, reader unaffected, no console errors. A real bug (Enter could resubmit during a search) was found and fixed.

**Phase 7 result**
- Contract re-checked live before coding: `data = { answer, citations: [{ ref, chunk_index, chunk_id, page_start, page_end }], chunks_used }`; "not in the document" → `citations: []`.
- `src/components/RagAskPanel/RagAskPanel.jsx` (+ `.module.css`, new): top divider, "Ask with AI" + design subtitle, labelled textarea "Question" (design placeholder), orange **Ask** (Lucide `Sparkles`; "Asking..." while busy). Validation (trimmed): empty → "Enter a question."; > 2000 → "The question can be at most 2,000 characters (currently N)."; no request. Calls `ragService.queryDocument(id, question)` (60 s timeout from Phase 1). States: loading ("Generating an answer from this document..."), answered (card: "Answer" + **`RagAnswerBody`** rendering `data.answer` as Markdown incl. copyable code blocks; "Sources" with one chip per citation `"[ref] Page X" / "Pages X–Y"`, clickable when `page_start` exists, "Page unknown" otherwise), no-sources (`citations: []` → answer + italic "No sources were cited: the document does not appear to cover this question.", neutral accent), error ("Could not get an answer. <backend msg>" / Network Error / timeout). Duplicate protection: disabled button + in-flight ref (Enter / requestSubmit); only the latest request updates the UI.
- `RagReader.jsx` (additive): optional `pageRequest` prop `{ page, nonce }` → iframe `key={nonce}`, `src="<objectURL>#page=N"` (same object URL, no new download) + `scrollIntoView`. Without the prop the reader behaves exactly as before.
- `RagDocuments.jsx`: new `ReadyWorkspace` (keyed by document id) holds `pageRequest` and renders **Reader → Semantic search → Ask with AI** (approved layout); `openPage(page)` is passed to the Ask panel. Switching documents resets answers, citations, the question and the reader page.
- Verification: ESLint 0 problems in RAG files, full lint identical to baseline (16), build passes; headless Chrome against the live backend + **real Gemini** (36/36): order + design texts, empty / whitespace / 2001-char validation without requests, loading + Enter/second submit blocked (1 request), answer text identical to the API answer and grounded ("three books… fourteen days"), chips identical to the API citations (captured from the browser's own network response), chip click → `#page=<page_start>`, reader scrolled into view, no new download; deterministic answer citing page 3 → viewer shows "3 / 3", same chip twice re-opens, null-page chip not clickable, fenced code rendered with Copy; real unanswerable question → no chips + note; 503 + network errors (old answer removed); switching clears everything (also switching back); stale answer after switching discarded; regression: search cards, failed doc has no tools, upload via UI (auto-selected, Ask available), delete via UI, all object URLs revoked on leaving (4/4), no console errors.

**Next approved task:** none. All phases are complete.

**Committed (Milestone 3 frontend checkpoint, after `4744ae0`):** this guide, `README.md`, `src/services/rag/rag.service.js`, `src/pages/RagDocuments/*`, `src/components/RagLibrary/*` (incl. `RagUploadBox.jsx`), `src/components/RagReader/*`, `src/components/RagSearchPanel/*`, `src/components/RagAskPanel/*`, `src/App.jsx`.

---

## 10. Final verification (Phase 8)

### 10.1 Completed features
| Feature | Where | Status |
|---|---|---|
| Knowledge Base page at `/rag-documents` (replaces placeholder), intro card, two-column layout | `pages/RagDocuments/`, `App.jsx` | ✅ |
| Library list: loading / empty / error (+ backend detail) / populated, newest first; READY / PROCESSING / FAILED badges; selection | `components/RagLibrary/RagLibrary.jsx` | ✅ |
| Upload: PDF + 10 MB client checks, Uploading state, duplicate protection, 201 ready **or** failed, auto-select, list refresh, error messages | `components/RagLibrary/RagUploadBox.jsx`, page | ✅ |
| Delete: trash per item, inline Cancel/Delete, Deleting state, one delete at a time, clears selection, 404 = already gone | `RagLibrary.jsx`, page | ✅ |
| Workspace states: none selected / processing / failed (`error_message`) / ready | page `WorkspacePanel` | ✅ |
| PDF Reader: authenticated Blob → object URL → iframe; loading / error + **Try again**; aborts stale requests, revokes URLs | `components/RagReader/` | ✅ |
| Semantic search: validation, loading, result cards (page range, score, excerpt), empty, errors, cleared on switch | `components/RagSearchPanel/` | ✅ |
| Ask with AI: validation, loading, `RagAnswerBody` answer, clickable citation chips → reader page, no-sources note, errors, cleared on switch | `components/RagAskPanel/` (+ `RagReader` `pageRequest`) | ✅ |

### 10.2 Backend endpoints (all seven)
| # | Endpoint | Service function | Used by the UI | Verified |
|---|---|---|---|---|
| 1 | `POST /api/rag/documents` | `uploadDocument(file)` | Upload box | Phase 1 live + Phases 3/7/8 browser |
| 2 | `GET /api/rag/documents/:id/search` | `searchDocument(id, query, k?)` | Semantic search | Phase 1 live + Phases 6/7/8 browser |
| 3 | `POST /api/rag/documents/:id/query` | `queryDocument(id, query)` | Ask with AI | Phase 1 live + Phases 7/8 browser (real Gemini) |
| 4 | `GET /api/rag/documents/:id` | `getDocument(id)` | **Not used by any screen** (the list response already contains every document field) | Phase 1 live (service only) |
| 5 | `GET /api/rag/documents/:id/file` | `getDocumentFile(id, { signal })` | PDF Reader | Phase 1 live + Phases 5/8 browser |
| 6 | `GET /api/rag/documents` | `getDocuments()` | Library list (initial + refresh) | Phase 1 live + Phases 2–8 browser |
| 7 | `DELETE /api/rag/documents/:id` | `deleteDocument(id)` | Delete | Phase 1 live + Phases 4/7/8 browser |

### 10.3 Phase 8 test results (actual runs, this verification)
| Check | Result |
|---|---|
| `npm run lint` | exit 1 with **16 errors — identical, line for line, to the Phase 0 baseline** (`RagAnswerBody.jsx` 11, `AuthContext.jsx` 4, `auth.service.js` 1; all pre-existing, unfixed by instruction). **0 problems in every RAG file.** |
| `npm run build` | exit 0; CSS 90.69 kB, JS 700.66 kB (218.61 kB gzip) vs baseline 69.89 / 673.41 kB; only the pre-existing "> 500 kB chunk" warning |
| Code scan (RAG files, ~2,200 lines) | no `console.log`/`debugger`/TODO |
| Changed tracked files since `4744ae0` | only `src/App.jsx` (+2/−1); no Milestone 1/2, shared, package or backend file changed |
| RAG browser suites (final re-run of all phases) | **152/152**: library states 21/21, upload 23/23, delete 23/23, reader + Try again 23/23, search 26/26, Ask with AI + regression 36/36 |
| Milestone 1/2 browser regression (read-only) | **17/17**: landing; logged-out redirects (`/rag-documents`, `/dashboard`, `/my-questions` → `/auth`); wrong password error; real UI login returning to the originally requested page; dashboard feed (12 questions) and navbar keyword search (`?q=`); My Questions; question details; Ask-a-question form; sidebar → Knowledge Base; Logout; redirect after logout; no 5xx, no console errors |
| Backend `npm test` | **137/137** pass |

Notes on the final run: three older suites (upload, delete, reader) first failed on **assertions written for earlier UIs** (counting the Phase 4 trash button as a list item; waiting for the Phase 2 "ready" placeholder; expecting the workspace to contain only the reader before Phases 6–7). Only those assertions were updated; the re-runs passed fully. The Milestone 1/2 script initially mis-sequenced its own checks (it expected `/dashboard` after login, but `ProtectedRoute` correctly returns to the last requested page); corrected and re-run 17/17.

### 10.4 Remaining limitations / open items
1. **`GET /api/rag/documents/:id` (metadata) is not used by any screen** — integrated and verified in the service only; no design calls for it.
2. **Browser-native PDF viewer (approved):** jump-to-page (`#page=N`) works in Chromium (and Firefox) only; Safari/mobile stay on page 1 and mobile browsers may not render PDFs inline.
3. Citation chips open `page_start` of the cited range; the backend provides page ranges, not exact positions, so no in-page highlight. `[n]` markers in the answer text are plain text (chips are the links).
4. Upload processing is synchronous on the backend: large PDFs keep "Uploading..." for a while (120 s client timeout); `processing` is only visible during that request.
5. Search excerpts are shown in full (≤ ~900 chars × up to 5 cards).
6. ~~Root `README.md` still describes `/rag-documents` as a placeholder~~ — **done** after Phase 8 on the user's request: features, folder tree, routes, Milestone 3 summary, the seven RAG endpoints, database, environment variables (`CORS_ORIGINS`, `RAG_*`), testing, Postman, limitations and future development updated.
7. Pre-existing lint errors (16) remain by instruction; frontend automated tests are not set up (decision 6).
8. AI answers vary between runs (Gemini); UI tests compare against the actual response, not fixed text.

### 10.5 Overall status
**Milestone 3 RAG frontend: complete.** All planned phases (0–8) are implemented and verified end to end against the real backend, database and Gemini; Milestones 1 and 2 are unchanged and pass their regression checks. README updated and the implementation committed as the Milestone 3 frontend checkpoint (see `git log`; not pushed).
