# RAG API — Frontend Integration Guide

Backend API for "chat with your PDF": a user uploads PDFs, searches inside one, and asks questions answered only from that PDF, with citations. All examples below are real responses from the backend.

Base URL: `VITE_API_BASE_URL` (default `http://localhost:3777`). All paths start with `/api/rag`.

## 1. Conventions

**Authentication.** Every endpoint requires `Authorization: Bearer <token>` (the JWT from `POST /api/auth/login`). The existing `apiClient` (`src/services/core/api.client.js`) already attaches it and redirects to `/auth` on 401.

**CORS.** The backend allows the origins listed in its `CORS_ORIGINS` setting (`.env.example`: `http://localhost:5173`, the Vite dev server). If the frontend runs on another origin (e.g. Vite picked port 5174, or a deployed URL), add it there — comma-separated — and restart the backend; otherwise the browser blocks the requests. No cookies are used, so `withCredentials` is not needed.

**Ownership.** Users only ever see their own documents. Another user's document behaves exactly like a missing one (404).

**Success envelope**

```json
{ "success": true, "message": "...", "data": ... }
```

**Error envelope** (all errors)

```json
{ "msg": "Human-readable message" }
```

Show `msg` to the user; it never contains internal details.

| Status | Meaning |
|---|---|
| 400 | Invalid input (bad ID, missing/too-long query, bad upload, document not ready) |
| 401 | Missing/invalid/expired token (`"Authentication invalid"`) |
| 404 | Document not found (or not yours), or its file is missing |
| 500 | Unexpected server/database error (`"Something went wrong try again later"`) |
| 503 | Gemini AI unavailable, rate limited or not configured — safe to retry later |

**Field naming.** All fields are `snake_case`. `user_id` and the server storage path are never returned.

**`documentId`** must be a positive integer (1 – 2147483647), otherwise 400 `"documentId must be a positive integer"`.

**Document object** (used by upload, metadata and list)

| Field | Type | Notes |
|---|---|---|
| `document_id` | number | |
| `title` | string | Original filename, e.g. `"React_Guide.pdf"` |
| `mime_type` | string | Always `"application/pdf"` |
| `byte_size` | number | File size in bytes |
| `status` | string | `"ready"` (searchable) or `"failed"` (`"processing"` only exists during the upload request) |
| `error_message` | string \| null | Reason when `status` is `"failed"`, otherwise `null` |
| `created_at`, `updated_at` | ISO date string | |

## 2. Endpoints

### 2.1 Upload and process a PDF — `POST /api/rag/documents`

`multipart/form-data` with one file in the field **`file`**.

- Accepted: MIME type `application/pdf` **and** `.pdf` extension **and** real PDF content (`%PDF-`), max **10 MB**.
- Max **20 documents per user**.
- Processing (text extraction, chunking, AI embeddings) happens **inside this request** — show a loading state; it can take several seconds for large PDFs.

```js
const form = new FormData();
form.append("file", fileInput.files[0]);
// Override the JSON default: with "application/json" axios would turn the
// FormData into JSON. "multipart/form-data" lets axios add the boundary.
const { data } = await apiClient.post("/api/rag/documents", form, {
  headers: { "Content-Type": "multipart/form-data" },
  timeout: 120000, // default apiClient timeout is 10 s
});
```

**201 — processed**

```json
{
  "success": true,
  "message": "Document uploaded and processed.",
  "data": {
    "document_id": 6, "title": "rag-sample.pdf", "mime_type": "application/pdf",
    "byte_size": 2344, "status": "ready", "error_message": null,
    "created_at": "2026-11-28T21:49:27.000Z", "updated_at": "2026-11-28T21:49:28.000Z"
  }
}
```

**201 — accepted but processing failed** (the document is stored and listed, but cannot be searched or queried; let the user delete it)

```json
{
  "success": true,
  "message": "Document uploaded but processing failed.",
  "data": {
    "document_id": 7, "title": "rag-image-only.pdf", "mime_type": "application/pdf",
    "byte_size": 543, "status": "failed",
    "error_message": "The PDF does not contain enough extractable text (it may be scanned or image-only).",
    "created_at": "2026-11-28T21:49:28.000Z", "updated_at": "2026-11-28T21:49:28.000Z"
  }
}
```

Always check `data.status` after a 201. Other possible `error_message` values: `"The PDF could not be read. The file may be damaged."`, `"The PDF is password-protected and cannot be processed."`, `"The document is too long to process (more than 1000 text chunks)."`, Gemini messages such as `"Gemini is rate limited or over quota. Please try again later."`, `"The processed document could not be saved. Please try again."`.

**400 `msg` values:** `"Only PDF uploads are allowed"`, `"Uploaded file is not a valid PDF."`, `"PDF is too large for the upload limit (10 MB)."`, `"PDF file is required (field name: file)"`, `"Upload error: … Send one PDF in the \"file\" field."`, `"You can upload at most 20 PDFs. Delete one to add another."`

### 2.2 List my documents — `GET /api/rag/documents`

```js
const { data } = await apiClient.get("/api/rag/documents");
```

**200** — newest first; `data` is `[]` when the user has none. No pagination (max 20 per user).

```json
{ "success": true, "message": "Documents fetched successfully.", "data": [ { "document_id": 6, "title": "rag-sample.pdf", "status": "ready", "...": "same document object as above" } ] }
```

### 2.3 Get document metadata — `GET /api/rag/documents/:documentId`

**200** `{ "success": true, "message": "Document fetched successfully.", "data": <document object> }`
Errors: 400 invalid ID, 404 `"Document not found"`.

### 2.4 Semantic search — `GET /api/rag/documents/:documentId/search`

Query string: `query` (required, 1–2000 characters) and `k` (optional, 1–20, default **5**).

```js
const { data } = await apiClient.get(`/api/rag/documents/${id}/search`, {
  params: { query: "How much is the late fee for overdue books?", k: 5 },
});
```

**200** — best match first; only chunks above the similarity threshold are returned, so `results` can be `[]`.

```json
{
  "success": true,
  "message": "Ranked chunk excerpts",
  "data": {
    "query": "How much is the late fee for overdue books?",
    "results": [
      { "chunk_id": 25, "chunk_index": 1, "score": 0.750686,
        "excerpt": "every academic year. Late returns and fees. A late fee of five birr per day is charged …",
        "page_start": 2, "page_end": 3 }
    ]
  }
}
```

`score` is a cosine similarity (higher = closer). `excerpt` is the full chunk text (up to ~900 characters). `page_start`/`page_end` can be `null` if unknown.

Errors: 400 (`"query must be a string"`, `"query is required"`, `"query must be at most 2000 characters"`, `"k must be between 1 and 20"`, invalid ID, `"Document is not ready for search (status: failed)."`), 404, 503.

### 2.5 Ask a question (grounded AI answer) — `POST /api/rag/documents/:documentId/query`

Body: `{ "query": "<question, 1–2000 characters>" }`

```js
const { data } = await apiClient.post(`/api/rag/documents/${id}/query`,
  { query: "How many books can a student borrow at a time, and for how long?" },
  { timeout: 60000 });
```

**200**

```json
{
  "success": true,
  "message": "Answer and citations",
  "data": {
    "answer": "Each student may borrow up to three books at a time, and every loan lasts fourteen days [2].",
    "citations": [ { "ref": 2, "chunk_index": 0, "chunk_id": 24, "page_start": 1, "page_end": 3 } ],
    "chunks_used": [25, 24]
  }
}
```

How to read it:
- `answer` is generated **only** from this document. `[n]` markers in the text refer to `citations[].ref`.
- `chunks_used` = IDs of the chunks given to the AI, best match first. `ref` is 1-based: `ref: 2` → `chunks_used[1]` (= `citations[].chunk_id`).
- Show citations as "page X–Y" links; open the PDF (2.6) at `page_start`. To display the cited text, call search (2.4) with the same question — results contain the excerpts by `chunk_id`.

**When the document does not contain the answer** — still 200, with `citations: []`:

```json
{ "success": true, "message": "Answer and citations",
  "data": { "answer": "The provided document does not contain information about the name of the library director or their phone number.",
            "citations": [], "chunks_used": [24, 25] } }
```

If nothing in the document is relevant at all, the answer is exactly `"I could not find information about this in the document."` with `citations: []` and `chunks_used: []`. Treat `citations.length === 0` as "not answered by the document".

Errors: 400 (same query rules as search; non-ready document `"Document is not ready for querying (status: failed)."`), 404, 503 (`"Gemini answer generation is temporarily unavailable. Please try again later."`, `"Gemini returned an invalid answer. Please try again later."`, rate-limit message).

### 2.6 Stream the PDF — `GET /api/rag/documents/:documentId/file`

Returns the original PDF bytes: `Content-Type: application/pdf`, `Content-Disposition: inline`, `Cache-Control: private, no-store`. Range requests are supported.

Because the endpoint needs the `Authorization` header, an `<iframe src>`/`<a href>` pointing at the URL will get 401. Fetch it as a blob instead:

```js
const res = await apiClient.get(`/api/rag/documents/${id}/file`, { responseType: "blob", timeout: 60000 });
const url = URL.createObjectURL(res.data);   // use in <iframe src={url}> or window.open(url)
// later: URL.revokeObjectURL(url)
```

For the filename, use the document's `title` (from metadata/list). The server also exposes `Content-Disposition` to the browser, so `res.headers["content-disposition"]` is readable as well.

Errors (JSON `{ msg }`; with `responseType: "blob"` read `await error.response.data.text()`): 400 invalid ID, 404 `"Document not found"`, 404 `"Document file not found"` (e.g. documents whose processing failed have no file).

### 2.7 Delete a document — `DELETE /api/rag/documents/:documentId`

```js
await apiClient.delete(`/api/rag/documents/${id}`);
```

**200** `{ "success": true, "message": "Document deleted successfully.", "data": { "id": 6 } }`

Removes the document, its search data and the PDF file permanently. Afterwards metadata/file/search/query return 404 and the list no longer contains it. Deleting again → 404. Works for `failed` documents too.

## 3. Suggested UI flow

1. List documents (2.2); show `status` badges; offer delete for `failed` ones with their `error_message`.
2. Upload (2.1) with a progress/loading state; on 201 check `data.status`.
3. For a `ready` document: question box → query (2.5); show `answer` and citations as page links that open the PDF (2.6).
4. Optional "search inside this PDF" (2.4) showing ranked excerpts.
5. On 503 show "AI service is busy, please try again"; on 401 the existing interceptor redirects to login.
