# Evangadi Forum Milestone 3 (RAG) — Postman Testing Guide

This package tests the seven RAG endpoints (T-22, T-23, T-24) end to end: upload, metadata, list, semantic search, grounded AI query, PDF streaming and deletion, plus their validation and authorization errors.

## Files

| File | Purpose |
|---|---|
| `Evangadi_RAG_Collection.json` | Postman Collection v2.1: 7 folders, 52 requests, test scripts on every request |
| `Evangadi_RAG_Environment.json` | Local environment (`base_url`, tokens, IDs, dummy passwords) |
| `fixtures/rag-sample.pdf` | Synthetic 3-page "Nile Library Project" handbook (fictional facts used by the query tests) |
| `fixtures/rag-image-only.pdf` | Valid PDF with no text → processed as `failed` (used for "not ready" tests) |
| `fixtures/rag-fake-signature.pdf` | Text file named `.pdf` → rejected (bad `%PDF-` signature) |
| `fixtures/rag-not-a-pdf.txt` | Plain text file → rejected (type/extension) |
| `fixtures/rag-oversized-11mb.pdf` | **Not committed** — create it yourself (see below) |

## Prerequisites

1. Use a local or dedicated development database. Folder 00 registers two synthetic users with unique `@example.test` emails on every run (users are not deleted). Folder 06 deletes every document the run created.
2. The backend `.env` must contain the database settings, `JWT_SECRET` and `GEMINI_API_KEY`. Never put backend secrets in Postman.
3. Start the backend from the `backend` folder: `npm run dev` (default `http://localhost:3777`).
4. Create the oversized test file once (from the `backend` folder):

   ```bash
   node -e "require('fs').writeFileSync('postman/fixtures/rag-oversized-11mb.pdf', Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(11*1024*1024, 32)]))"
   ```

## Import and configure

1. Postman → **Import** both JSON files.
2. Select the **Evangadi Forum - Local RAG** environment.
3. Check `base_url`. Leave `token`, `owner_token`, `other_token`, `document_id`, `failed_document_id` and the emails empty — the test scripts fill them in.
4. The two passwords are dummy example values; change them if you like.
5. **Upload requests reference fixture files by relative path** (`fixtures/...`). In the Postman app, open each upload request's **Body → form-data** and, if the file shows as missing, re-select it from `backend/postman/fixtures/`. (Alternatively set *Settings → General → Working directory* to `backend/postman`.)

## Authentication

The collection uses **Bearer `{{token}}`** at collection level; every request inherits it.
- "Login Document Owner" saves `token` (and `owner_token`).
- "Login Other User" saves `other_token`; requests named "… as Other User" override auth with it.
- Requests named "… Without Token" use *No Auth*.

## Run order (folders must run in order)

| Folder | What it does |
|---|---|
| 00 Setup and Authentication | Register + log in the owner and a second user |
| 01 T-22 Upload | Valid PDF → 201 `ready` (saves `document_id`); image-only PDF → 201 `failed` (saves `failed_document_id`); text file, fake signature, >10 MB, no file, wrong field → 400; no token → 401 |
| 02 T-24 Metadata and List | List (owner sees both docs, newest first; other user sees none); metadata 200; other user / nonexistent → 404; invalid ID → 400; no token → 401 |
| 03 T-23 Semantic Search | Ranked results (fields, descending scores, "five birr per day" excerpt); `k=1`; missing query, 2001 chars, `k=21`, invalid ID → 400; failed doc → 400 not ready; other user → 404 |
| 04 T-23 Grounded AI Query | Answerable question (three books / fourteen days, with citations); paraphrased question (6 PM); unsupported question (no citations, "not in the document"); validation 400s; failed doc 400; other user / nonexistent 404; no token 401 |
| 05 T-24 Stream PDF | 200 with `application/pdf`, `inline` disposition, body starts with `%PDF-`; other user 404; failed doc 404 "Document file not found"; invalid ID 400 |
| 06 T-24 Delete and Cleanup | Other user cannot delete (404, doc untouched); owner delete 200 `{ id }`; delete again / metadata / stream → 404; list no longer contains it; failed doc deleted (cleanup) |

Run it all with the **Collection Runner**, or from the command line (`backend` folder):

```bash
npx newman run postman/Evangadi_RAG_Collection.json -e postman/Evangadi_RAG_Environment.json --working-dir postman
```

Add `--env-var base_url=http://localhost:<port>` if the backend uses another port.

## Checking grounded answers yourself

The sample PDF states: up to **three books** per student, loans of **fourteen days** (page 1); open **Monday–Friday 9 AM–6 PM**, Saturday 10 AM–2 PM (page 2); late fee **five birr per day** (page 3). It never names a director or a phone number.

- Answers must agree with these facts and carry `[n]` markers.
- Each `citations[].ref` is the position of the source chunk in `chunks_used` (1-based); open the PDF via the Stream request and check `page_start`–`page_end`.
- For the unsupported question, `citations` must be `[]` and the answer must say the document does not contain the information. Any invented name or number is a failure.

## Not covered by the collection

- **Gemini outage** (expect 503 `{ msg }`) and **database outage** (expect 500 `Something went wrong try again later`) cannot be triggered safely from Postman. They are covered by the automated tests (`npm test`); a Gemini outage can be reproduced locally by starting a second backend instance with `GEMINI_API_KEY` empty.
- **`processing` status** cannot be observed: processing happens inside the upload request.
