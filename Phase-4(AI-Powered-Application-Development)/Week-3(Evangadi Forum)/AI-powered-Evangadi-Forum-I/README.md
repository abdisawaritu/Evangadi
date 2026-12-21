# Evangadi Forum

## Table of Contents

- [Project Overview](#project-overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [Project Architecture](#project-architecture)
- [Implemented Milestones](#implemented-milestones)
- [Backend API](#backend-api)
- [Installation and Setup](#installation-and-setup)
- [Running the Application](#running-the-application)
- [Testing](#testing)
- [Known Limitations and Pending Work](#known-limitations-and-pending-work)
- [Future Development](#future-development)

## Project Overview

Evangadi Forum is a learner-focused technical Q&A application. It gives learners
a place to post questions with useful context, find existing discussions, and
share answers. Keyword search, similarity search, and optional AI writing
assistance help users discover relevant discussions and improve drafts.

The project addresses common learning-community problems: questions being hard
to find again, repeated questions, incomplete problem descriptions, and answers
that are difficult to associate with the original discussion.

## Key Features

- **Authentication and sessions:** Register and sign in with email and password.
  Passwords are hashed on the backend. Each sign-in starts a session stored on
  the server; protected API requests use a JWT that names it, so a session can
  be ended (logout, logout from all devices) and stops working at once.
- **Roles:** Member, Instructor, Moderator and Admin, checked on the server for
  every request. The sidebar shows your role.
- **Dashboard:** View the newest questions, reply counts, and loading, empty, or
  error states.
- **Question search:** Filter questions by keyword or use semantic search based
  on question embeddings.
- **My Questions:** View the signed-in user's questions.
- **Question management:** Create a question, view its detail page and answers,
  and navigate between related questions.
- **Answers:** Submit answers to other users' questions. The backend rejects
  attempts to answer one's own question.
- **AI Draft Coach:** Request suggestions for a question draft. Suggestions are
  presented for review and do not automatically replace the draft.
- **AI Answer Fit:** Request an AI assessment of how well an answer draft
  addresses its question. The assessment is guidance, not grading. Provider
  errors leave the draft available for normal submission.
- **Knowledge Base (RAG):** Upload private PDFs (up to 10 MB), see their
  processing status, read them inline, run semantic search inside one PDF, and
  ask questions answered by AI only from that PDF, with clickable page
  citations. Other users never see your documents.
- **Responsive interface:** The frontend uses CSS Modules and shared design
  tokens. Reference designs are under `frontend/ui-designs/`.

## Technology Stack

| Area | Technologies present in the project |
|---|---|
| Frontend | React, React DOM, React Router, Vite |
| UI and presentation | CSS Modules, Framer Motion, Lucide React, React Markdown |
| HTTP client | Axios |
| Backend | Node.js (ES modules), Express |
| Database | MySQL, accessed with `mysql2/promise` |
| Authentication and validation | `jsonwebtoken`, `bcryptjs`, `express-validator` |
| AI integration | Google GenAI SDK (`@google/genai`) for text generation and embeddings |
| Other backend dependencies | `cors`, `dotenv`, `http-status-codes`, `multer`, `pdf-parse` |
| Development and verification | npm scripts, ESLint, Vite build, Node's built-in test runner, Vitest with Testing Library, SQL migrations, GitHub Actions, Postman collection |

`multer` (PDF upload) and `pdf-parse` (text extraction) are used by the RAG
document routes under `/api/rag`.

## Project Architecture

The repository has separate frontend and backend packages; run npm commands
from the relevant package directory.

```text
AI-powered-Evangadi-Forum-I/
├── backend/
│   ├── db/
│   │   ├── config.js
│   │   ├── migrate.js         # Migration runner
│   │   ├── promote-admin.js   # Makes an existing account an administrator
│   │   ├── migrations/        # Numbered .sql files, one statement each
│   │   └── schema.sql         # Destructive: new, empty databases only
│   ├── db-tests/              # Tests against a real *_test database
│   ├── docs/
│   │   └── RAG_API_FRONTEND_INTEGRATION.md   # RAG API contract
│   ├── postman/
│   │   ├── Evangadi_Milestone2_Collection.json
│   │   ├── Evangadi_Milestone2_Environment.json
│   │   ├── POSTMAN_TESTING_GUIDE.md
│   │   ├── Evangadi_RAG_Collection.json
│   │   ├── Evangadi_RAG_Environment.json
│   │   ├── RAG_POSTMAN_TESTING_GUIDE.md
│   │   └── fixtures/          # Synthetic test PDFs for the RAG collection
│   ├── src/
│   │   ├── api/
│   │   │   ├── auth/          # Registration, login, sessions
│   │   │   ├── admin/         # Role changes (administrators only)
│   │   │   ├── question/      # Questions, search, similarity, AI assistance
│   │   │   ├── answer/        # Answer creation
│   │   │   ├── rag/           # PDF upload/processing, search, grounded query
│   │   │   └── routes.js
│   │   ├── config/            # CORS, roles and permissions
│   │   ├── middleware/        # Authentication, permissions, validation, errors
│   │   └── utils/errors/
│   ├── test/                  # Node test-runner tests
│   └── index.js               # Express startup and API mount
└── frontend/
    ├── docs/
    │   └── RAG_FRONTEND_IMPLEMENTATION_GUIDE.md
    ├── index.html
    ├── public/
    ├── src/
    │   ├── components/        # Layout, navigation, route guard, Rag* components
    │   ├── contexts/          # AuthContext
    │   ├── pages/             # Landing, Auth, Dashboard, question flows, RagDocuments
    │   ├── services/          # Shared API client and auth/question/answer/rag APIs
    │   ├── styles/            # Shared page-state styles
    │   ├── App.jsx
    │   └── main.jsx
    └── ui-designs/            # Reference UI screenshots
```

### Application flow

- `frontend/src/main.jsx` mounts the React application and global CSS.
- `frontend/src/App.jsx` defines public routes (`/`, `/auth`) and protected
  forum routes. Protected pages use the shared layout and `ProtectedRoute`.
- `frontend/src/contexts/AuthContext.jsx` restores the user from local storage
  and exposes login, registration, and logout actions.
- `frontend/src/services/core/api.client.js` configures Axios, adds the stored
  JWT to requests, and handles unauthorized responses.
- Frontend page components call the question, answer, authentication, and RAG
  services rather than calling backend endpoints directly.
- `backend/src/app.js` builds the Express app: security headers, CORS
  (`CORS_ORIGINS`), body parsing, the `/api` router and the shared error handler.
  Rate limits are in `src/middleware/rate-limit.js` and input limits in
  `src/utils/limits.js`.
- `backend/index.js` loads environment configuration, verifies the database
  connection and migrations, and starts the server.
- `backend/src/api/routes.js` mounts the auth, question, answer, and RAG
  routers. Controllers validate request data, call services, and return JSON
  responses.

### Frontend routes

| Route | Access | Page |
|---|---|---|
| `/` | Public | Landing page |
| `/auth` | Public | Registration and login |
| `/dashboard` | Protected | Question feed and search |
| `/my-questions` | Protected | Signed-in user's questions |
| `/questions/ask` | Protected | Question creation and Draft Coach |
| `/question/:questionHash` | Protected | Question, answers, similar questions, Answer Fit |
| `/rag-documents` | Protected | Knowledge Base: PDF library, upload, delete, inline reader, semantic search, and Ask with AI with citations |

A route can require a permission (`<ProtectedRoute permission="...">`); a signed-in
user whose role lacks it sees a "403" page instead. No route needs one yet. This
only decides what to show: the server checks every request itself. The sidebar
also offers "Log out of all devices".

## Implemented Milestones

The current source implements the project foundation, the Milestone 2 forum
workflows, and the Milestone 3 Knowledge Base (RAG).

### Foundation and Milestone 2

1. **Project foundation:** React/Vite frontend, Express API, MySQL schema,
   authentication context, route protection, and the shared API client.
2. **Question and answer services:** Reusable frontend services match the
   backend question and answer contracts.
3. **Dashboard and search:** The feed uses backend question data; keyword and
   semantic search are connected to their respective API endpoints.
4. **My Questions:** The page requests the authenticated user's questions with
   `mine=true`.
5. **Question creation and Draft Coach:** Question creation uses backend
   validation and the returned question hash. Draft Coach suggestions are
   optional and do not automatically alter the user's text.
6. **Question details and answers:** Details, similar-question navigation,
   answer submission, self-answer rejection, and AI Answer Fit are connected.
7. **Integration and UI polish:** Error/loading states and API contracts were
   reviewed; the landing and authenticated layouts use a shared responsive
   footer.

### Milestone 3: Knowledge Base (RAG)

1. **Backend (seven endpoints under `/api/rag/documents`):** PDF upload with
   type, extension, `%PDF-` signature and 10 MB checks; text extraction,
   chunking, Gemini embeddings and transactional storage; document list and
   metadata; authenticated PDF streaming; deletion of the document, its chunks,
   vectors and file; semantic search inside one document; and AI answers
   grounded only in that document's passages, with citations. All routes
   enforce document ownership.
2. **Frontend (`/rag-documents`):** library with loading, empty and error
   states and READY / PROCESSING / FAILED badges; upload with client-side
   checks and automatic selection of the new document; inline delete
   confirmation; inline PDF reader with a Try again action; semantic search
   result cards (page range, similarity score, excerpt); and Ask with AI using
   `RagAnswerBody`, with citation chips that open the cited page in the reader.
3. **Documentation:** API contract in
   `backend/docs/RAG_API_FRONTEND_INTEGRATION.md`; implementation history,
   decisions and verification in
   `frontend/docs/RAG_FRONTEND_IMPLEMENTATION_GUIDE.md`.

## Backend API

All API paths are mounted under `/api`. Protected endpoints require:

```http
Authorization: Bearer <JWT>
```

Registration and login are public. The JWT is returned by login and stored by
the frontend in local storage. It names a session stored on the server, and
every request checks that the session is still valid and reads the user's
current role and status from the database. Registration does not automatically
sign the user in. Tokens issued before sessions existed (Stage 2) no longer work:
everyone signs in once.

| Method and path | Access | Purpose and request |
|---|---|---|
| `POST /api/auth/register` | Public | Register with JSON `{ "firstName", "lastName", "email", "password" }`. Names 3–50 characters; email at most 254 and stored trimmed and lowercased; password at least 8 characters, at most 72 bytes, and not a common password. Returns `201` and a user object (no token); the role is always `member`, whatever the request says. |
| `POST /api/auth/login` | Public | Login with `{ "email", "password" }`. Returns `200` with `user` (including `role`) and `token`, and starts a new session. A suspended account gets `403`. Accounts created before Stage 1 also match the old normalised form (for example Gmail dots ignored). |
| `GET /api/auth/me` | JWT | The signed-in user as the server sees them now: `id`, names, `email`, `role`, `status`. |
| `POST /api/auth/logout` | JWT | End the session this token belongs to. |
| `POST /api/auth/logout-all` | JWT | End every session of the signed-in user; returns `sessionsEnded`. |
| `GET /api/auth/sessions` | JWT | List your valid sessions: `id`, `createdAt`, `expiresAt`, `userAgent`, and `current` for the one making the request. |
| `DELETE /api/auth/sessions/:sessionId` | JWT | End one of your own sessions. Someone else's, an unknown or an already ended session is `404`; a malformed id is `400`. |
| `PATCH /api/admin/users/:userId/role` | Admin | Change a user's role with `{ "role": "member" \| "instructor" \| "moderator" \| "admin" }`. Never your own role (`403`); the last active administrator cannot be demoted (`409`); unknown user `404`; invalid role `400`. Every change is written to `audit_log`. Returns `data` with `id`, `role`, `previousRole` and `changed`. |
| `POST /api/questions` | JWT | Create a question with `{ "title", "content" }`. Title is 5–255 characters; content is at least 10. Returns `201` with the question in `data`. |
| `GET /api/questions` | JWT | List newest questions. Optional query parameters: `search` for keyword matching and `mine=true` for the authenticated user's questions. Returns `data` and `meta`; maximum 100 questions. |
| `GET /api/questions/search` | JWT | Semantic search. Required `query` is at least 5 characters; optional `k` is 1–20 and `threshold` is 0–1. Returns matches in `data` and search details in `meta`. |
| `GET /api/questions/:questionHash` | JWT | Fetch a question and its answers. Hash must be 16 lowercase hexadecimal characters. Returns `question`, `answers`, and `answersMeta`; maximum 100 answers. |
| `GET /api/questions/:questionHash/similar` | JWT | Find similar questions using the stored question embedding. Optional `k` is 1–20 and `threshold` is 0–1. Returns matches in `data` and details in `meta`. |
| `POST /api/questions/draft-coach` | JWT | Generate question-draft suggestions with `{ "title", "content" }`; the question length rules apply. Returns `data.tips` (3–5 suggestions). |
| `POST /api/questions/:questionHash/answer-fit` | JWT | Assess an answer draft with `{ "answerText" }`; text must be at least 20 characters. Returns `data.level` (`strong`, `partial`, or `weak`) and `data.note`. |
| `POST /api/answers` | JWT | Create an answer with `{ "questionId", "content" }`; ID must be positive and content at least 20 characters. Returns `201` with the saved answer in `data`. A user cannot answer their own question. |
| `POST /api/rag/documents` | JWT | Upload one PDF as `multipart/form-data`, field `file` (PDF MIME type, `.pdf`, `%PDF-` signature, at most 10 MB; at most 20 documents per user). Processes it in the request. Returns `201` with the document; `data.status` is `ready`, or `failed` with an `error_message`. |
| `GET /api/rag/documents` | JWT | List the user's documents, newest first, in `data`. |
| `GET /api/rag/documents/:documentId` | JWT | Metadata of one owned document in `data`. |
| `GET /api/rag/documents/:documentId/file` | JWT | Stream the original PDF (`application/pdf`, inline). |
| `GET /api/rag/documents/:documentId/search` | JWT | Semantic search inside one ready document. Required `query` (1–2000 characters); optional `k` 1–20 (default 5). Returns `data.results` (`chunk_id`, `chunk_index`, `score`, `excerpt`, `page_start`, `page_end`). |
| `POST /api/rag/documents/:documentId/query` | JWT | Ask a question with `{ "query" }` (1–2000 characters). Returns `data.answer`, `data.citations` (`ref`, `chunk_index`, `chunk_id`, `page_start`, `page_end`) and `data.chunks_used`; empty `citations` means the document does not cover the question. |
| `DELETE /api/rag/documents/:documentId` | JWT | Delete an owned document with its chunks, vectors and PDF. Returns `data.id`. |
| `GET /health` | JWT | Returns a status and timestamp. This health route is authenticated in the current backend. |

**Limits (Stage 1).** Question and answer text: at most 16,000 characters.
Question title: 255. Keyword search: 255. AI search and document questions:
2,000. Over-long input and oversized request bodies return `400`.

**Rate limits.** Failed sign-ins, registrations and every Gemini-powered route
(question posting and search, draft coach, answer fit, PDF upload, document
search and questions) are limited; the response is `429` with a `Retry-After`
header and a "try again later" message. Counts are held in server memory.
Repeated Postman runs within 15 minutes can reach a limit. The variables are in
`backend/.env.example`.

**Other protections.** Security headers (`helmet`); browser requests from an
origin not listed in `CORS_ORIGINS` return `403`; embedding requests give up
after 20 seconds with `503`. Only the first 10,000 characters of a question are
sent to the embedding model (the model itself reads only about the first 2,000
tokens); the saved question is complete.

**Roles and sessions (Stage 2).** Each account has one role. Routes ask for a
permission, not a role name; the rules are in `backend/src/config/roles.js` and
repeated for the screens in `frontend/src/lib/roles.js` (a test fails if they
differ). Admin holds every permission; an Instructor does not hold Moderator or
Admin permissions.

| Permission | Member | Instructor | Moderator | Admin |
|---|---|---|---|---|
| Ask, answer others, search; own documents; help assistant and own tickets | Yes | Yes | Yes | Yes |
| Manage categories and tags | No | Yes | No | Yes |
| Lock and unlock discussions | No | Yes | Yes | Yes |
| Review reports; remove and restore content; moderation log | No | No | Yes | Yes |
| Manage users and roles | No | No | No | Yes |
| Full audit log and dashboard; help documents and all tickets | No | No | No | Yes |

Only "manage users and roles" is enforced by an endpoint today; the other rows
are declared and used by the stages that build those features. Nobody can answer
their own question, whatever their role.

A session lasts as long as the token (`JWT_EXPIRES_IN`, default one day). A user
holds at most 20 at once: signing in again ends the oldest. Logging out ends one
session, logging out of all devices ends all of them, and an expired or ended
session gets `401`. A suspended account gets `403` on every request and cannot
sign in (nothing suspends accounts until Stage 7). A role change applies on the
very next request.

Typical status codes include `201` for creation, `400` for validation or
business-rule errors (including malformed JSON bodies and RAG documents that
are not ready), `401` for invalid, missing, ended or expired authentication,
`403` for a role without the permission or a suspended account, `409` for
demoting the last administrator, `404` for a missing
question or a missing/foreign RAG document, `500` for unhandled server errors,
and `503` when a required AI service is unavailable. API errors use a JSON
object with a `msg` field. RAG responses use `snake_case` fields and never
expose the owner id or server storage path. The full RAG contract is in
`backend/docs/RAG_API_FRONTEND_INTEGRATION.md`.

### Database

The migrations in `backend/db/migrations` define the tables below.
`backend/db/schema.sql` produces the same structure on MySQL 5.7; newer versions
would also enforce its `CHECK` constraints and treat its timestamps differently.

- `users`, `questions`, `answers`, and `question_vectors` for the forum.
  `users` also holds each account's `role` (default `member`) and `status`
  (default `active`).
- `sessions`: one row per sign-in; the token names it. `audit_log`: an
  append-only record of administrative actions (role changes today).
- `documents`, `document_chunks`, and `document_chunk_vectors` for the
  Knowledge Base (RAG): each uploaded PDF, its text chunks with page ranges,
  and one embedding per chunk. Deleting a document removes its chunks and
  vectors.

Question records and their vectors are written in one transaction. If embedding
generation fails, question creation returns an unavailable-service error and
does not persist the question.

## Installation and Setup

### Prerequisites

- Node.js and npm compatible with the installed Vite 8 release. The project was
  last exercised with Node.js 24.
- MySQL with permission to create the `evangadi_forum` database.
- A Gemini API key for embedding and text-generation features. Keep it on the
  backend only.
- Optional: Postman to run the included Milestone 2 collection.

### Install dependencies

```bash
cd backend
npm install

cd ../frontend
npm install
```

There is no root-level package manifest; install dependencies in both packages.

### Create and initialize the database

Create the database first, then set up `backend/.env` (see the next section).
For example:

```bash
mysql -u <mysql-user> -p -e "CREATE DATABASE evangadi_forum CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

Create the tables with the migrations, from `backend/`:

```bash
npm run db:status
npm run db:migrate -- --confirm-database=evangadi_forum
```

- Migrations are the numbered files in `db/migrations`. Applied files are
  recorded, with a checksum, in the `schema_migrations` table. Running the
  command again applies only new files.
- A database whose name does not end in `_test` is migrated only when its exact
  name is repeated in `--confirm-database`.
- To target another database, add `--database=<name>`.
- **Back up a database that holds data before migrating it.** MySQL commits
  table changes immediately, so a failed migration cannot be rolled back.
- Never edit an applied migration; add a new numbered file. Each file holds one
  statement and states `utf8mb4` for any new table. The project targets MySQL
  5.7, which ignores `CHECK` constraints.
- The baseline files (001–007) create each table only when it is absent. They do
  not verify or change a table that already exists.
- `008` and `009` add `users.email_legacy_normalized`: accounts that exist when
  they run are marked as stored in the old email format; later accounts are not.
  **The backend will not start until they are applied.** If a run stops between
  adding the column and recording it, `008` fails on the next run with a
  duplicate-column error; resolve that by hand before continuing.

- `010` to `013` add `users.role`, `users.status`, `sessions` and `audit_log`.
  Every account that exists when they run becomes an active member. **The
  backend will not start until they are applied.** There are no "down"
  migrations: the way back is the backup taken before migrating.

> **Warning:** `backend/db/schema.sql` **drops and recreates** every table. Use
> it only for a new, empty database. Running it on existing data deletes it.

No seed-data script is included.

### Create the first administrator

There is no public way to become an administrator. After the migrations, register
the account in the application, then promote it from `backend/`, on the
computer that holds the database credentials:

```bash
npm run admin:promote -- --email you@example.com
```

- The account must already exist and be active. The command is refused on a
  database that has not been migrated.
- A database whose name does not end in `_test` also needs
  `--confirm-database=<database name>`.
- The change is written to `audit_log` with no acting user and the source
  `script`. After that, administrators change other roles through
  `PATCH /api/admin/users/:userId/role`.

### Configure environment variables

Create `backend/.env` locally, for example by copying `backend/.env.example`
(which lists every variable with comments). The following names are read by the
source; set values for your own machine and never commit credentials:

```dotenv
PORT=3777

DB_HOST=localhost
DB_PORT=3306
DB_NAME=evangadi_forum
DB_USER=<mysql-user>
DB_PASS=<mysql-password>

JWT_SECRET=<long-random-secret>
JWT_EXPIRES_IN=1d

GEMINI_API_KEY=<server-side-gemini-api-key>
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_TEXT_MODEL=gemini-3.8-flash
RECOMMEND_K=5
RECOMMEND_THRESHOLD=0.75

# Allowed frontend origins (comma-separated); leave empty to allow any origin
CORS_ORIGINS=http://localhost:5173

# Knowledge Base (RAG)
RAG_UPLOAD_DIR=uploads/rag
RAG_MAX_UPLOAD_MB=10
RAG_CHUNK_CHARS=900
RAG_CHUNK_OVERLAP=120
RAG_MAX_CHUNKS_PER_DOC=1000
RAG_MAX_PDFS_PER_USER=20
RAG_MIN_TEXT_CHARS=50
RAG_SEARCH_THRESHOLD=0.45
```

The code defaults to MySQL port `8889` if `DB_PORT` is omitted; use the port
configured by your MySQL installation (commonly `3306`). `PORT` defaults to
`3777`. `JWT_SECRET` is required. Model and recommendation variables are
optional and have the defaults shown above. The RAG variables are optional
(defaults: upload folder `uploads/rag` under `backend/`, 10 MB, 1000-character
chunks with 150 overlap, threshold 0.45). Uploaded PDFs are stored under
`backend/uploads/`, which is git-ignored. If `CORS_ORIGINS` is set, it must
include the frontend's origin (Vite normally uses `http://localhost:5173`).
Never put `GEMINI_API_KEY` in the frontend environment or commit it to source
control.

Create `frontend/.env` from the provided example and configure the API base URL:

```dotenv
VITE_API_BASE_URL=http://localhost:3777
```

If the backend uses another port or host, update this URL. `api.client.js`
defaults to `http://localhost:3777` when the variable is absent.

## Running the Application

Start MySQL first. In one terminal, start the backend:

```bash
cd backend
npm start
```

The server checks its MySQL connection and that the required migrations have
been applied before listening. The default API URL is `http://localhost:3777`.
With `NODE_ENV=production` it also requires `CORS_ORIGINS`.

In another terminal, start the frontend:

```bash
cd frontend
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Sign up,
then sign in; protected pages require a valid JWT.

For development, `npm run dev` in `backend/` runs `node --watch`, which
restarts the server when a source file changes. Restart it yourself after
editing `backend/.env`.

## Testing

### Backend

Run the Node built-in test suite:

```bash
cd backend
npm test
```

The tests cover the role and permission matrix, authentication (genuine,
forged, expired and session-less tokens; ended, expired and suspended accounts),
sessions, the role-change route and the first-administrator command, question
creation and transaction failures, answer creation and
self-answer rejection, API validation/authentication, AI service response
handling, all seven RAG endpoints (upload pipeline, metadata and list, file
streaming and deletion, semantic search, grounded query), and the migration
runner. The database and Gemini are replaced by test doubles; `npm test` also
points the database settings at an unreachable address and clears the Gemini
key.

Database tests run against a real MySQL database:

```bash
cd backend
npm run test:db
```

They use `TEST_DB_NAME`, or `<DB_NAME>_test` if it is not set, and refuse any
name that does not end in `_test`. Create that database and grant your database
user access to it first. The tests apply pending migrations, cover registration,
asking, answering and document ownership with supplied embeddings (no Gemini
calls), and, with the real SQL and no stand-ins: default roles, sessions
(sign-in, logout, logout from all devices, individual revocation, expiry, the
limit per user, suspension), role changes with their audit rows, and the
last-administrator rule, including two administrators demoting each other at the
same moment. They delete the records they create.

### Frontend

```bash
cd frontend
npm run lint
npm test
npm run build
```

`npm test` runs the Vitest tests (route guard, authentication context, API
client and request timeouts, header search, input limits, document library
errors, the not-found page and PDF upload checks). `npm run test:watch` reruns
them on changes.

### Continuous integration

`.github/workflows/evangadi-forum-individual-ci.yml`, at the root of the Git
repository, runs the backend unit and database tests (MySQL 5.7) and the
frontend lint, tests and build. It runs only when this project or the workflow
file changes, and needs no secrets.

The Knowledge Base UI was verified end to end in a headless browser against the
running backend, database and Gemini (library states, upload, delete, reader,
search, Ask with AI with citations, and a Milestone 1/2 regression pass). Those
verification scripts are not part of the repository; the results are recorded
in `frontend/docs/RAG_FRONTEND_IMPLEMENTATION_GUIDE.md`.

### Postman

Import the collection and environment in `backend/postman/`. The guide at
`backend/postman/POSTMAN_TESTING_GUIDE.md` explains ordering, required
environment values, expected responses, and test data behavior. The collection
creates users, questions, and answers that remain in the database; use only a
disposable development database. Do not put Gemini credentials in Postman.

For the Knowledge Base, import `Evangadi_RAG_Collection.json` and
`Evangadi_RAG_Environment.json` and follow
`backend/postman/RAG_POSTMAN_TESTING_GUIDE.md`. It registers two synthetic
users, uses the PDFs in `backend/postman/fixtures/`, and deletes the documents
it creates.

## Known Limitations and Pending Work

- **Gemini availability:** Draft Coach, Answer Fit, question embeddings, and
  semantic search depend on Gemini configuration and provider availability.
  Provider outages, quota/rate limits, missing configuration, or malformed
  provider output can result in `503` responses. AI results were not verified
  against a live Gemini response as part of this documentation.
- **Timeouts:** the backend waits at most 20 seconds for an embedding and 55
  seconds for AI text. The frontend waits longer for those requests (30 to 90
  seconds; 120 for uploads) and 10 seconds otherwise.
- **Rate limits** are counted in memory: they reset when the server restarts and
  are not shared between several servers. Behind a reverse proxy, configure
  Express `trust proxy` first, or every client shares one address.
- **Passwords:** the blocklist is a short starter list, not a breach database.
- **Sessions and roles:** the token is kept in the browser's local storage, so a
  script running in the page could read it (a shorter lifetime, server-side
  ending and not rendering raw HTML reduce that). There is no screen yet for
  listing sessions or changing roles: use the API or `npm run admin:promote`;
  the administration screens come in Stage 7. Nothing sets an account to
  `suspended` yet, though it is enforced. Permission rows for features that do
  not exist yet (categories, locking, moderation) are declared but not enforced
  until those stages. The Postman collections do not include the new routes.
- **Email addresses:** new accounts are stored as typed (lowercased), so two
  spellings that one provider delivers to the same inbox can be two accounts.
- **Question creation depends on embeddings:** A question is not saved when
  embedding generation fails.
- **Knowledge Base limitations:**
  - PDFs are processed during the upload request, so large files keep the
    upload running for a while (the frontend allows up to 120 seconds).
  - The reader uses the browser's built-in PDF viewer. Jumping to a cited page
    works in Chromium-based browsers and Firefox; Safari and mobile browsers
    may stay on page 1 or not show PDFs inline.
  - Citations point to a page range, not an exact passage.
  - The metadata endpoint (`GET /api/rag/documents/:documentId`) is available
    but not used by the current UI, because the list already returns the same
    fields.
- **List limits:** Question feeds return at most 100 records; question details
  return at most 100 answers. Pagination is not implemented.
- **Frontend automated tests:** only the first tests exist; most pages have
  none, and there are no browser (end-to-end) tests.
- **Branding asset:** The interface uses its existing MessageSquare icon and
  Evangadi Forum text branding. An official Evangadi logo/fav-icon asset is not
  included.
- **Postman data persists:** The included collection creates synthetic users
  and forum records and does not clean them up.

## Future Development

Milestone 3 (Knowledge Base / RAG) is implemented in both the backend and the
frontend. The remaining planned work is recorded in
`docs/EVANGADI_IMPLEMENTATION_TRACKER.md`.
