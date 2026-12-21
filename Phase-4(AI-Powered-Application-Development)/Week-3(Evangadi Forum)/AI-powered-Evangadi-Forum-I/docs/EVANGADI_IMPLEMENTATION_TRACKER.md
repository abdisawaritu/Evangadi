# Evangadi Forum: Implementation Tracker

**This file is the single source of truth for the remaining Evangadi Forum implementation.**
Created 2026-11-30. Last updated 2026-12-01.

## 1. Read this first

These rules apply to every session, including after context compaction and in a new Claude Code session.

1. Before starting any stage, read this tracker.
2. Verify the actual project state: folder, branch, current commit, working tree, tests. If it differs from this file, report the difference before changing anything.
3. Follow the standing instructions (section 3) and the stage's recorded prompt (section 8).
4. Before a stage, explain its open decisions and wait for confirmation.
5. After a stage, update this file: status; created and changed files; dependencies and migrations; exact test, lint, build and CI results; remaining issues and manual checks; the exact prompt used; and the next stage's prompt.
6. Never invent progress. Never overwrite earlier stage history: add to it, and record corrections as new entries.
7. Work only in the individual project. Never access or change the group project.

## 2. Current status

| Item | State (verified 2026-12-21) |
| --- | --- |
| Branch | `feature/evangadi-additional-features`, pushed to `origin/feature/evangadi-additional-features` on 2026-12-21 (not merged) |
| Current commit | The Stage 2 commit (`feat: Stage 2 roles and secure sessions (RBAC, database-backed sessions, role management, audit log)`; `841fc2779cab87e2a73a452077418661fdfe1bc4`), on top of the Stage 1 commit `f0b7f1493c5537b7daa6214023764d21ae00b55c` |
| Commit history | Stage 0 `62295e5`, tracker `bbd149a`, Stage 1 `f0b7f14`. These three were rebuilt on 2026-12-21 to remove a "Co-Authored-By" line before the push (same files, authors and dates; new hashes). The old hashes are in the history log |
| `main` | `124c84b` (the ChatGPT Clone merge). This branch was created from `c8b977a` and has not been merged with or rebased onto the newer `main` |
| Working tree | Clean for this project except for this tracker update (the Stage 2 hash and the CI result), which is not committed yet. Uncommitted ChatGPT Clone files elsewhere in the repository are not part of this project and are never staged by it |
| Current stage | **Stage 2: approved and committed on 2026-12-21, and pushed.** Browser checks and Postman **not verified**. **CI passed on GitHub on 2026-12-21 (run 50895652348 on `841fc27`; both jobs succeeded)** (section 8, Stage 2 record) |
| Databases | `_test` and `_copy_test` are migrated 001 to 013. The original has **no** migrations applied and was not modified by Stage 2. It gained one document (id 21) from a backend outside this project (section 5) |
| Running this branch | The server **refuses to start against the original database** until it has migrations 001 to 013, which needs your separate approval |
| Next action | Wait for the user's instruction. Stage 3 is not approved |
| Pushed or merged | Pushed to `origin` on 2026-12-21; nothing merged |

| Stage | Name | Status |
| --- | --- | --- |
| 0 | Safety net | Approved and committed (`62295e5`), pushed 2026-12-21. Browser write steps unconfirmed; CI passed 2026-12-21 |
| 1 | Security hardening | Approved and committed (`f0b7f14`), pushed 2026-12-21. Browser (user-reported, unconfirmed) and Postman not verified; CI passed 2026-12-21 |
| 2 | Roles and secure sessions | Implemented, verified locally, approved and committed 2026-12-21 (`841fc27`), pushed. Browser and Postman not verified; CI passed 2026-12-21 |
| 3 | Brevo email and accounts | Not started |
| 4 | Core Q&A and mobile navigation | Not started |
| 5 | Accepted answers, voting and comments | Not started |
| 6 | Discovery and writing | Not started |
| 7 | Moderation and administration | Not started |
| 8 | Notifications | Not started |
| 9 | Platform help assistant and tickets | Not started |
| 10 | RAG citations, processing and documents | Not started |
| 11 | RAG conversations and multi-document retrieval | Not started |
| 12 | Accessibility, performance and release check | Not started |

## 3. Project scope, stack and standing instructions

### Scope

- Project: `AI-powered-Evangadi-Forum-I` (the individual project), inside the Git repository `github.com/abdisawaritu/Evangadi`. The Git root is two folders above the project folder.
- Goal: add the approved features in Stages 0 to 12 while preserving existing functionality and data.
- Already complete before this phase: Milestone 1 (authentication), Milestone 2 (questions and answers), Milestone 3 (RAG knowledge base).
- Excluded: private messaging, live human support chat, a Support Agent role, automatic posting of AI academic answers.

### Technical stack (verified)

| Area | Detail |
| --- | --- |
| Frontend | React 19, React Router, Vite 8, CSS Modules, Axios, react-markdown; ESLint 10 |
| Frontend tests | Vitest 5.1.2, jsdom 29.1.1, @testing-library/react 16.3.3, @testing-library/dom 10.4.2 |
| Backend | Node.js (ES modules), Express 5, mysql2, express-validator, JWT, bcryptjs, multer, pdf-parse; added in Stage 1: express-rate-limit, helmet, validator |
| AI | Gemini through `@google/genai` |
| Database | **MySQL 5.7.24 (MAMP), port 8889**, database `ai-powered-evangadi-forum` |
| Tools | Node 24.14.1, npm 11.11.0 |
| CI | `.github/workflows/evangadi-forum-individual-ci.yml` at the Git root (never run yet) |

### Standing Git instructions (user's words)

~~~~text
I have decided to use one dedicated development branch for all the additional Evangadi Forum features instead of creating separate branches for each stage.

Please follow these Git instructions:

1. Verify that you are working in my individual project `AI-powered-Evangadi-Forum-I`, not the group project.
2. Check the current Git branch and working-tree status. Do not overwrite or discard any uncommitted changes.
3. Switch to `main` and synchronize it with `origin/main` only if the working tree is safe and there are no conflicting changes.
4. Create one new branch from the updated main branch named:

   `feature/evangadi-additional-features`

5. Use this same branch for all approved implementation stages, including security, roles, Q&A improvements, Brevo integration, moderation, AI support tickets, RAG improvements, and other approved features.
6. Do not create additional feature branches for individual stages.
7. Implement, test, and commit each approved stage separately using clear commit messages.
8. Do not merge this branch into `main` until all planned stages are completed, tested, and reviewed.
9. Do not push, merge, or delete branches without my explicit approval.

For now, create and verify the development branch only. Do not modify application source code or start implementing features.

After creating the branch, report the current branch name, starting commit, and Git working-tree status. Then wait for my next instruction.
~~~~

(Point 3 and the last two paragraphs were one-time setup steps, completed on 2026-11-30.)

### Standing approval conditions (user's words, given with the Stage 0 start)

Exact lines from Prompt 0.1 (section 8) that continue to apply. Condition 3 is quoted only in part.

~~~~markdown
1. Use the single development branch `feature/evangadi-additional-features` for all approved implementation stages. Do not work directly on `main`.
3. [...] Do not run migrations against my original database without my explicit approval.
6. Preserve all existing application functionality and data.
7. Do not install any additional packages or introduce unapproved features.
8. Keep decisions D1–D9 open until their corresponding implementation stages. Before each relevant stage, explain the decision and wait for my confirmation.
~~~~

## 4. Decisions

### Confirmed

| Decision | Detail | Confirmed |
| --- | --- | --- |
| Roles | Member, Instructor, Moderator, Admin; enforced on the backend | 2026-11-30 |
| Email provider | Brevo, behind a modular, reusable email service (password reset, verification, account and ticket notifications) | 2026-11-30 |
| Help assistant | Answers from approved platform documentation only; avoids invented answers; offers a ticket when unresolved; separate from academic Q&A; no automatic access to private RAG documents | 2026-11-30 |
| Tickets | Users submit and track them; Admins review and manage them; no Support Agent role | 2026-11-30 |
| Self-answering | Not allowed; enforced on the backend | 2026-11-30 |
| Exclusions | Private messaging, live human support chat, Support Agent role, auto-posted AI academic answers | 2026-11-30 |
| Stage order | Stages 0 to 12 approved | 2026-11-30 |
| Branch | One branch, `feature/evangadi-additional-features` | 2026-11-30 |
| Stage 0 packages | The four front-end testing packages | 2026-11-30 |
| Databases | Compare schema; back up; use `_test` databases; original is not migrated without approval | 2026-11-30 |
| D10 (resolved) | CI workflow at the repository root, limited to this project | 2026-11-30 |
| Baseline | Omit the three `CHECK` constraints to match MySQL 5.7 | 2026-11-30 |
| CI database | MySQL 5.7 | 2026-11-30 |
| Session instructions | A project `CLAUDE.md` that points every session to this tracker | 2026-12-01 |
| Stage 0 commits | Two local commits with the proposed messages; no push, merge, branch switch or Stage 1 | 2026-12-01 |
| D3 (resolved) | Minimum password length stays 8, with a blocklist for new passwords; existing accounts are not broken | 2026-12-01 |
| Stage 1 packages | `express-rate-limit` and `validator` approved; `helmet` already approved | 2026-12-01 |
| Stage 1 migrations | 008 and 009 approved **for testing on the approved test databases only** | 2026-12-01 |
| Email compatibility | Preserve existing email login; do not remove Gmail dots or apply provider-specific transformations | 2026-12-01 |
| Long questions | Test the 16,000-character limit against the Gemini embedding model; save the complete question even if the AI input needs its own limit | 2026-12-01 |
| Original database | Stage 1: never migrate or modify it, and do not run the modified application against it | 2026-12-01 |
| Stage 1 commit | Approved for a local commit with the proposed message, after a final review; no push | 2026-12-01 |
| D1 (resolved) | The four-role permission matrix of section 7 is approved. Instructor and Moderator stay separate; an Instructor gets no moderation or administrator rights. Answer endorsement, educational resources and announcements are **not** added in Stage 2 | 2026-12-01 |
| D2 (resolved) | Option A: keep Bearer tokens and add database-backed sessions. Every protected request validates the session and the user's current role and status; revoked, expired and suspended sessions are rejected | 2026-12-01 |
| Stage 2 defaults | Migrations 010 to 013; existing and new users get role `member`; status defaults to `active` and is enforced; local first-administrator script; last-administrator protection; session listing and individual revocation routes; role-aware navigation, logout-all and a forbidden page; no full admin interface until Stage 7; real SQL tests on the test database; tokens without a session id become invalid | 2026-12-01 |

### Pending

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D4 | What can an unverified account do? | Read only; existing accounts are marked verified, except Yahoo-family addresses | Stage 3 |
| D5 | May an author delete a question that has answers? | No; ask a moderator | Stage 4 |
| D6 | Process PDFs in the background? | Keep today's behaviour as the default; background mode behind a setting | Stage 10 |
| D7 | Who writes and approves help documents? | Markdown files in the repository, drafted with the user, approved by an Admin | Stage 9 |
| D8 | May signed-out people open tickets? | No; sign-in required | Stage 9 |
| D9 | Where will the app be hosted? | Local development for now | Stage 3 |

### Pending approvals

- [x] Stage 0 local commits (approved 2026-12-01)
- [ ] Confirm where the browser write steps ran: reported complete, but not visible in this project's database (section 6)
- [x] Push to GitHub: approved 2026-12-21 for this branch only (no merge, no push to `main`)
- [x] No Claude co-author on any commit: approved 2026-12-21; the three earlier local commits were rebuilt before the push
- [ ] Keep or drop the rehearsal database `ai-powered-evangadi-forum_copy_test`
- [ ] Migrating the original database (applies 001–009; now needed to use this branch with it)
- [x] Start of Stage 1, including D3 (2026-12-01)
- [ ] Review of Stage 1, including the visible behaviour changes listed in its record
- [x] Stage 1 local commit (approved 2026-12-01)
- [x] Stage 2 decisions D1 and D2 and defaults (approved 2026-12-01)
- [ ] Review of Stage 2, including the implementation choices listed in its record
- [x] Stage 2 commit (approved 2026-12-21)
- [ ] Stage 2 manual browser checks (list in the Stage 2 record)
- [ ] Tell me which other backend writes to the original database (section 5)
- [ ] Stage 1 manual browser checks (list in the Stage 1 record)

## 5. Verified facts that adjust the approved roadmap

Found during Stage 0, after the roadmap was approved. Requirements are unchanged; these constrain how they are built. The roadmap document itself still mentions MySQL 9.6 and has not been corrected.

- The application uses **MySQL 5.7.24** on port 8889 (`db/config.js` default; `.env` sets no `DB_PORT`). A MySQL 9.6 service on port 3306 is not the app's database. MySQL 5.7 is past end of life; upgrading is not approved.
- 5.7 ignores `CHECK` constraints (confirmed: none exist in the live database): enforce rules in application code.
- 5.7 has no `FOR UPDATE SKIP LOCKED`, common table expressions or window functions (known version limits; not tested here).
- `explicit_defaults_for_timestamp` is off: declare `NULL` or `NOT NULL` and a default on every new timestamp column.
- The database default character set is `utf8`: every new table must state `utf8mb4` / `utf8mb4_unicode_ci`.
- `max_allowed_packet` is 1 MB.
- `CHECKSUM TABLE` is not repeatable for tables with JSON columns: compare column values instead.
- The application database user cannot create databases; a MAMP administrator must.
- The Windows `Documents` folder is redirected to OneDrive: keep database dumps out of it.
- The roadmap rule "you make the checkpoint commit" is replaced by the standing Git instructions: each approved stage is committed separately; ask before committing.

Found during Stage 1:

- The server checks at start that `users.email_legacy_normalized` exists and refuses to start without it.
- `gemini-embedding-001` accepts long text but reads only its beginning. In the synthetic English test, a change about 1,600 tokens in altered the vector and a change about 2,400 tokens in did not. This is model behaviour that existed before Stage 1. Similarity between long questions reflects their beginning.
- Dense text can use much of a per-minute Gemini quota: two test requests were refused with 429 and accepted after a 75-second pause.
- Express `trust proxy` is not set. Behind a proxy, all users would share one address for the per-address limits: settle this with D9.
- Rate-limit counts are held in server memory and reset when the server restarts.

Found when the branch was first pushed (2026-12-21):

- The first GitHub Actions run (workflow "Evangadi Forum (individual) CI", run 50895652348, commit `841fc27`) passed: "Frontend lint, tests and build" and "Backend tests" (unit tests, migrating an empty MySQL 5.7 database, migrating again with nothing applied, database tests). It ran with no Gemini key.
- Both jobs show a warning from the checkout clean-up step: `fatal: No url found for submodule path 'Phase-3/Week-18/Props-Demo-May22nd' in .gitmodules`. It is a broken submodule entry elsewhere in the repository, not in this project; it did not fail the run.

Found on 2026-12-01 while the user ran the Stage 1 browser checks (read-only investigation; nothing was changed):

- The original database gained one document (id 21, owner user 4, 9 chunks) at 09:33 local time, between two snapshots taken by this project's tools. Its file is in `C:\Users\HP\Desktop\ai-powered-evangadi-forum\backend\uploads\rag\4\`, a folder outside the individual project. That folder was not opened (it may be the group project). So **a backend started from another folder uses the same database name, and so the original data.** This project's server cannot have written it: it refuses a database without migrations 008 and 009, and its upload folder did not receive the file.
- Terminal history shows the commands given for the browser checks were pasted with a backtick at the end of each line. In PowerShell that turns the lines into one failing command, so `DB_NAME` and `RAG_UPLOAD_DIR` were most likely never set. Give start commands as one line joined with `;`.
- The copy database gained one user and no questions, answers or documents; the temporary upload folder was never created. The Stage 1 browser checks are therefore **unconfirmed**, and any that ran may have used the other backend.
- The original database's structure is unchanged, and no other table changed. Before using any server for a browser check, confirm which backend owns port 3777: this project's server sends security headers such as `x-content-type-options: nosniff`; the older one does not.

Found during Stage 2:

- No table of the original database changed between the start and the end of Stage 2 (checked at 13:32), and the real uploads folder is unchanged. The upload folder of the backend that wrote document 21 is identified (`Desktop/ai-powered-evangadi-forum/backend`, outside this project; not opened). How that backend was started is unconfirmed, and the evidence contradicts the user's statement that the backend was started from this project's folder. Any backend started from that folder uses the original database; this branch's server cannot, because its start-up check refuses a database without migrations 010 to 013.
- The Node test runner runs any file named `test-*.js`; name test helpers differently (`db/unit-test-session.js`).
- MySQL 5.7 notes: serialise role changes with `GET_LOCK`; a `LIMIT` inside an `IN` subquery needs a derived table; use `DATETIME` (not `TIMESTAMP`) for `expires_at` and `revoked_at`, with times produced by SQL (`NOW()`, `FROM_UNIXTIME`), so the time zone cannot disagree.
- Sessions are ordered by whole seconds (`TIMESTAMP` without fractions); do not rely on the order of sign-ins within one second.

## 6. Stage 0 record

**Status: committed on 2026-12-01 after the user's approval (rebuilt without a co-author line and pushed on 2026-12-21; the commit hashes below are the new ones). Postman not verified; CI passed on GitHub on 2026-12-21 (run 50895652348 on `841fc27`; both jobs succeeded). Browser checks reported complete by the user; the steps that write data are not confirmed (see "Browser checks" below).**

### Commits

| Commit | Message | Files |
| --- | --- | --- |
| `62295e512fc8e61066e96a83b0606bae4ffe274e` | `chore: Stage 0 safety net (migrations, test database, frontend tests, lint, CI)` | 39 |
| `bbd149affad2b29b5bfa4d5b2951a134cdcc0eb4` | `docs: add implementation tracker` | 2 |

Hash recorded at the Stage 1 update: the documentation commit is `bbd149affad2b29b5bfa4d5b2951a134cdcc0eb4`.

Before the first commit: all local checks were re-run (148/148, 4/4, 21/21, lint 0, build passed), and the 41 candidate files held no secrets, `.env` files, uploads or database data.

### What was implemented

- **Migrations:** `db/migrate.js` (`npm run db:status`, `npm run db:migrate`). Records name and checksum in `schema_migrations`; checksum ignores line-ending differences; locks against concurrent runs; refuses edited or missing applied files; records a file only after it succeeds; a database not ending in `_test` needs `--confirm-database=<name>`.
- **Baseline:** `001`–`007`, one table each, taken from the live structure, `CREATE TABLE IF NOT EXISTS`, no `DROP`, no `CHECK`.
- **Safety:** database tests refuse any name not ending in `_test`; `npm test` preloads settings that block a real database and Gemini; `schema.sql` carries a destructive warning.
- **Tests:** database tests for registration, asking, answering and document ownership; first front-end tests.
- **Lint:** 11 errors cleared by the rule option `argsIgnorePattern: '^_'`; 5 by code changes.
- **Behaviour changes:** the saved session is read on first render (the brief session-check screen no longer appears on reload; `loading` now means a login or registration is running); `useAuth` moved to `contexts/useAuth.js`; `npm run dev` uses `node --watch` (restart after editing `.env`); `npm test` blocks real services.
- **CI:** workflow limited to this project's folder; MySQL 5.7.44; no Gemini key.

### Dependencies

Added (front-end development only): `vitest` 5.1.2, `jsdom` 29.1.1, `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2. 64 indirect entries added; `@jridgewell/sourcemap-codec` moved 1.5.5 → 1.6.0. No backend packages.

### Database migrations and verification

| Migration | Table |
| --- | --- |
| `001_create_users.sql` | users |
| `002_create_questions.sql` | questions |
| `003_create_question_vectors.sql` | question_vectors |
| `004_create_answers.sql` | answers |
| `005_create_documents.sql` | documents |
| `006_create_document_chunks.sql` | document_chunks |
| `007_create_document_chunk_vectors.sql` | document_chunk_vectors |

| Database | State |
| --- | --- |
| `ai-powered-evangadi-forum` (original) | **Not migrated** (0 applied, 7 pending); structure and data unchanged by Stage 0 |
| `ai-powered-evangadi-forum_copy_test` | Restored from backup, migrated 001–007. Holds real personal data |
| `ai-powered-evangadi-forum_test` | Migrated 001–007; empty after tests |

| Check | Result |
| --- | --- |
| Schema comparison reviewed before migrating | Done; only server-behaviour differences (no `CHECK`s, `NOT NULL` timestamps, `utf8` database default) |
| Backup restored into the copy | All 141 rows identical in every column |
| First and second run on the copy | 7 applied, only `schema_migrations` added; then nothing to apply; rows identical after each |
| Empty database through migrations | Identical to live: 7 tables, 51 columns, 24 index entries, 7 foreign keys |
| Original compared with the copy (2026-12-01 00:06) | 7 tables, 0 differences |
| Test database compared with the original (2026-12-01 00:06) | Identical, excluding `schema_migrations` |

Row counts preserved: users 20, questions 12, question_vectors 12, answers 11, documents 4, document_chunks 41, document_chunk_vectors 41.

Backup: `C:\Users\HP\evangadi-db-backups\ai-powered-evangadi-forum-20261130-232036.sql` (SHA-256 `b7e780002884fd9abee523ce68235e8e083ef1e0a584abbcfaa3189e3e8e11b0`) and `uploads-20261130-232036\`. Contains emails and password hashes.

One check was repeated: the first fresh-database comparison was invalid because the clearing script failed; the result above is from a verified empty database.

### Test, lint, build and CI results

| Check | Baseline | Stage 0 (all local checks re-run 2026-12-01 00:06) |
| --- | --- | --- |
| Backend unit tests | 137/137 | **148/148** (137 existing + 11 new) |
| Database tests | None | **4/4** |
| Frontend tests | None | **21/21** in 4 files |
| Lint | 16 errors | **0 errors** |
| Frontend build | Passed, 700.66 kB | **Passed**, 700.60 kB (large-bundle warning remains) |
| Server start (`npm run dev`, test database) | Not checked | Started and answered requests |
| `git diff --check` | Not applicable | Clean |
| Secret scan of changed files | Not applicable | No database password, JWT secret or Gemini key found |
| **GitHub Actions CI** | None | **Not verified: never run** (later: passed on GitHub on 2026-12-21, run 50895652348) |

### Acceptance criteria

| Criterion | State |
| --- | --- |
| Schema comparison reviewed before any migration | Met |
| Copy upgrades without losing rows; second run changes nothing | Met |
| Fresh migrated database matches the existing structure | Met |
| Database tests cover register, ask, answer, document ownership | Met |
| All lint errors fixed; both packages run tests | Met |
| Build passes | Met |
| CI passes without real Gemini keys | **Not verified** |

Common checklist for every stage: Postman **not run**; manual register **not reported**; log in reported by the user; ask, answer, PDF upload, search and cited answer reported by the user but **not confirmed**; all other items done.

### Changed files

Paths are relative to the project folder unless noted.

**Created (21)**

- Git root: `.github/workflows/evangadi-forum-individual-ci.yml`
- `backend/db/`: `migrate.js`, `assert-test-database.js`, `unit-test-env.js`, `migrations/001`–`007` (7 files)
- `backend/test/migrate.test.js`, `backend/db-tests/forum.dbtest.js`, `backend/db-tests/setup.js`
- `frontend/src/`: `contexts/auth-context.js`, `contexts/useAuth.js`, `test/setup.js`
- `frontend/src/` tests: `components/ProtectedRoute/ProtectedRoute.test.jsx`, `components/RagLibrary/RagUploadBox.test.jsx`, `contexts/AuthContext.test.jsx`, `services/core/api.client.test.js`

**Modified (18)**

- `README.md`
- `backend/`: `.env.example`, `db/config.js`, `db/schema.sql`, `package.json`
- `frontend/`: `eslint.config.js`, `package.json`, `package-lock.json`
- `frontend/src/`: `contexts/AuthContext.jsx`, `services/auth/auth.service.js`
- `frontend/src/` import line only: `components/Layout/Layout.jsx`, `components/ProtectedRoute/ProtectedRoute.jsx`, `components/Sidebar/Sidebar.jsx`, `pages/Auth/Auth.jsx`, `pages/Dashboard/Dashboard.jsx`, `pages/Landing/Landing.jsx`, `pages/MyQuestions/MyQuestions.jsx`, `pages/QuestionDetails/QuestionDetails.jsx`

**Documentation created after Stage 0 (2):** `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` (this file) and `CLAUDE.md` (project folder). No application code changed with them.

### Remaining issues and unverified items

- CI has never run. The workflow YAML is unvalidated. If dependency caching fails on the folder name, remove the `cache` settings.
- Postman collections, live Gemini and a real browser were not tested.
- `npm run dev` started twice in one run; two timed repeats did not reproduce it; cause unknown.
- The baseline skips existing tables without checking their structure.
- Migration failure and locking behaviour were tested only with a stand-in connection.
- `frontend/docs/RAG_FRONTEND_IMPLEMENTATION_GUIDE.md` still mentions `nodemon`, no test tooling and 16 lint errors; left as a dated record.
- Personal data exists in the rehearsal database and the backup.

### Browser checks

On 2026-12-01 the user reported that all of these completed and work correctly: sign in and refresh a protected page; sign out and sign in again; create a question and answer it from a second account; upload a PDF, search it and receive a cited answer.

Observed read-only on 2026-12-01 between 00:13 and 00:20:

- The frontend on port 5173 runs from this project, and the backend on port 3777 was connected to `ai-powered-evangadi-forum`.
- In that database the next ids (users 27, questions 18, answers 12, documents 21) are the same as when Stage 0 began. The newest question is dated 2026-11-23.
- The newest file in this project's uploads folder is dated 2026-11-29.
- The rehearsal copy is unchanged, and the test database shows only automated-test activity.

So no new user, question, answer or document from the reported steps reached these databases or that folder. Where those steps ran is **unconfirmed**.

- [x] Sign in and refresh a protected page (reported by the user)
- [x] Sign out and sign in again (reported by the user)
- [ ] Ask a question and answer it from a second account (reported; not confirmed)
- [ ] Upload a PDF, search it and get a cited answer (reported; not confirmed)
- [ ] Register a new account (not reported)
- [ ] Run both Postman collections against a disposable database
- [x] After an approved push: confirm the CI run passes (passed 2026-12-21, run 50895652348 on `841fc27`; it covers every stage on the branch)

## 7. Approved roadmap

Copied from the approved roadmap document ([source](https://claude.ai/artifact/E7XcRFzLKnhfSVgoRpFzbd), revision 41), as written at approval time. For current progress use sections 2 and 6; for corrections use section 5.

### Summary

The plan has 13 stages. Start with Stage 0 (migrations, tests, CI), because every later stage changes the database or existing behaviour and needs a safe way to prove nothing broke. Nothing has been implemented.

| Stage | Features | Depends on | Complexity | Complete when |
| --- | --- | --- | --- | --- |
| 0 Safety net | Migrations, test database, front-end tests, lint, CI | None | Medium | An existing database upgrades with no data loss |
| 1 Security hardening | Rate limits, input limits, headers, CORS, timeouts, small fixes | 0 | Low | Abuse and over-long input are rejected cleanly |
| 2 Roles and sessions | Four roles, permissions, revocable sessions | 0, 1 | High | Every permission is proven by a test |
| 3 Email and accounts | Brevo, job queue, password reset, verification, profile | 2 | High | Reset and verification work end to end |
| 4 Core Q&A | Mobile navigation, paging, edit and delete, posting without AI | 2, 3 | High | All posts reachable; posting survives an AI outage |
| 5 Interaction | Accepted answers, voting, comments | 4 | Medium | One vote per user; only the asker accepts |
| 6 Discovery and writing | Categories, tags, filters, similar questions, editor | 4, 5 | Medium | Filters, paging and preview work together |
| 7 Moderation and admin | Reports, removal, locking, audit, users, dashboard | 2, 4, 5 | High | Every staff action is authorised and logged |
| 8 Notifications | In-app, email, preferences | 3, 5, 7 | Medium | One correct notification per event |
| 9 Help assistant | Help documents, AI answers, tickets | 1, 2, 3, 8 | High | Unsupported questions lead to a ticket, not a guess |
| 10 RAG reliability | Evaluation set, citations, retry, document management | 0, 1, 3 | High | Cited passage visible; failed files retry |
| 11 RAG conversations | Follow-ups, several documents, better retrieval | 10 | High | Quality not below baseline; privacy holds |
| 12 Release quality | Accessibility, states, performance, handover notes | All above | Medium | Full regression passes |

Complexity: Low means contained changes; Medium means several modules and a migration; High means security, privacy, background work or an outside service.

### Findings that shaped the plan

| Finding | Evidence | Effect |
| --- | --- | --- |
| Authentication is synchronous and trusts the token's contents | `middleware/authentication.js:10-30` | Roles and suspension need a database lookup |
| A test calls that middleware synchronously; test files stub the database and some fail on any unexpected query | `question-create.test.js:100-118`, `answer-create.test.js:81` | An extra lookup breaks tests unless it can be replaced in tests |
| Tests and both Postman collections rely on Bearer tokens from login; the mentor task files require them | `backend/test/`, `backend/postman/`, `create-document.md:9` | Changing the session method is a contract change |
| Email normalisation changes stored addresses: Gmail dots and `+suffix` are removed, and Yahoo-family addresses lose the last `-part` (`base-keyword@yahoo.com` is stored as `base@yahoo.com`) | `auth.validation.js:24,40`; `validator` 13.15.35 defaults | Account email could reach a different mailbox; simply removing the step would lock out some existing accounts |
| Embedding calls set no timeout of their own | `vector.service.js:161-168`, `ragGemini.service.js:38-42` | A slow provider can hold requests open |
| Deleting a user cascades to their questions, which cascades to other people's answers | `db/schema.sql:41,80-81` | Suspend users; never hard-delete them |
| Pending question vectors are already possible: there is a status column and an empty-vector path | `schema.sql:59-60`, `vector.service.js:255-270` | Posting during an AI outage needs little schema work |
| Posting during an outage is currently rejected, and a test asserts it | `question.service.js:38-45`, `question-create.test.js:156-174` | That test must change deliberately |
| A failed upload's PDF is deleted | `rag.service.js:511` | Retry is impossible until the file is kept |
| The cited excerpt is already known on the server but not returned | `rag.service.js:828-842` | Passage viewing is a small change |
| When the document list fails to load, the library also says it is empty | `RagLibrary.jsx:84-91`, `RagDocuments.jsx:157-159` | Fix with the Stage 1 small fixes |
| No CI workflow exists; GitHub requires it at the repository root, two folders above the project | `git rev-parse --show-toplevel` | Stage 0 needs your approval to add a file outside the project folder |

### Decisions applied and scope

Your decisions are built in. Ten smaller questions remain, each with a default that applies unless you change it.

| Your decision | How the plan applies it |
| --- | --- |
| Roles: Member, Instructor, Moderator, Admin | Stage 2; permission table below; enforced on the backend |
| Brevo for email | Stage 3; one reusable email service |
| AI platform-help assistant with tickets | Stage 9; approved help documents only; separate tables from private documents |
| Administrators handle tickets; no Support Agent role | Ticket management is Admin only |
| No self-answering | Already enforced (`answer.service.js:57-62`); kept under test in every stage |

**Excluded:** private messaging, live human support chat, a Support Agent role, and automatic posting of AI academic answers. Ticket replies are asynchronous messages, not live chat.

**Not planned here** (in the assessment but not in your list): bookmarks and following, reputation, badges, polls, announcements, answer endorsement, activity history, anonymous or staff-only posts, thread summaries, AI answer drafting, shared course library, draft saving and dark mode. The Stage 1 fixes remove screen text that promises them.

#### Open decisions

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D1 | What does an Instructor do beyond a Member? | Manage categories and tags; lock and unlock discussions | Stage 2 |
| D2 | Keep Bearer tokens or move to `httpOnly` cookies? | Keep Bearer, add server-side revocation. This leaves the token readable by page scripts; cookies are safer but change tests, Postman and the mentor contract | Stage 2 |
| D3 | Minimum password length | Keep 8 (set in commit `46e8a11`) and add a blocklist; NIST advises 15 for password-only sign-in | Stage 1 |
| D4 | What can an unverified account do? | Read only; existing accounts are marked verified, except Yahoo-family addresses (see Stage 3) | Stage 3 |
| D5 | May an author delete a question that has answers? | No; ask a moderator | Stage 4 |
| D6 | Process PDFs in the background? | Keep today's behaviour as the default; background mode behind a setting | Stage 10 |
| D7 | Who writes and approves help documents? | Markdown files in the repository, drafted with you, approved by an admin | Stage 9 |
| D8 | May signed-out people open tickets? | No; sign-in required (password recovery covers lock-outs) | Stage 9 |
| D9 | Where will the app be hosted? | Local development for now; needed for email links and CORS | Stage 3 |
| D10 | Add a CI workflow at the repository root? | Yes, limited to this project's folder | Stage 0 |

### Feature status before implementation

Only self-answer blocking and the existing loading and empty states are close to complete; most requested features are missing or partial. IDs match the assessment.

#### A and B: foundation, security and accounts

| Feature | Status | Evidence | Stage |
| --- | --- | --- | --- |
| Database migrations (P1) | Missing | `schema.sql` drops and recreates tables | 0 |
| Backend tests (P4) | Partially implemented | 137 tests with stubbed database and AI | 0 |
| Front-end tests, database tests, CI (P4) | Missing | Vitest not installed; no workflow | 0 |
| Rate limiting (P2) | Missing | No limiter in `package.json` | 1 |
| Input validation and length limits (P3) | Partially implemented | Minimums only for content and names | 1 |
| CORS and security headers (P3) | Partially implemented | `index.js:17-28` | 1 |
| Role-based authorisation (A1) | Missing | No role column | 2 |
| Session security (A5) | Partially implemented | One-day JWT; no revocation | 2 |
| Password recovery, email verification (A3, A4) | Missing | Only register and login routes | 3 |
| Profile and account settings (A2) | Missing | No route or page | 3 |

#### C and D: academic Q&A, moderation and administration

| Feature | Status | Evidence | Stage |
| --- | --- | --- | --- |
| Self-answer restriction | Fully implemented | `answer.service.js:57-62`, `answer-create.test.js` | Keep |
| Edit and delete (Q1) | Missing | No update or delete routes | 4 |
| Pagination and accurate counts (Q2) | Missing | `question.service.js:129,175` | 4 |
| Posting when Gemini is unavailable (Q9) | Partially implemented | Status column exists; request rejected | 4 |
| Accepted answers, voting, comments (Q3 to Q5) | Missing | No tables or routes | 5 |
| Categories and tags (Q6) | Missing | No tables or routes | 6 |
| Filtering and sorting (Q7) | Partially implemented | Keyword and "mine" only | 6 |
| Similar-question suggestions (Q8) | Partially implemented | Search exists; not used while asking | 6 |
| Reporting, removal, locking (E2) | Missing | No tables or routes | 7 |
| Audit logs, user and role management (E3, E1) | Missing | No admin routes | 2, 7 |
| Dashboard and analytics (E4) | Missing | No admin page | 7 |

#### E, F and G: notifications, help assistant and RAG

| Feature | Status | Evidence | Stage |
| --- | --- | --- | --- |
| In-app and email notifications, management (C1, C6) | Missing | No tables, routes or mail library | 8 |
| Help knowledge base, AI answers, tickets (M1) | Missing | Chunking and ranking code is reusable | 9 |
| Precise citations and passage view (R1) | Partially implemented | Page ranges only, `RagAskPanel.jsx:169-198` | 10 |
| Processing status and retry (R3) | Partially implemented | Status exists; no retry | 10 |
| Background processing (R3) | Missing | Runs inside the upload request | 10 |
| Document management (R6) | Partially implemented | List, read, delete | 10 |
| Retrieval quality and evaluation (R5) | Partially implemented | Vector ranking; no evaluation set | 10, 11 |
| Saved conversations and follow-ups (R2) | Missing | `rag.service.js:816-844` keeps no history | 11 |
| Multi-document retrieval (R4) | Missing | One document per route | 11 |

#### H: front end and user experience

| Feature | Status | Evidence | Stage |
| --- | --- | --- | --- |
| Responsive navigation (U1) | Partially implemented | Sidebar has no breakpoint | 4 |
| Editor and code formatting (U2) | Partially implemented | Four Markdown buttons; inline code only | 6 |
| Markdown preview (U2) | Missing | Plain text area | 6 |
| Loading, error and empty states | Partially implemented | Present on main pages; library error case wrong, little retry | 1, 12 |
| Accessibility (U4) | Needs verification | Labels and focus styles exist; never audited | 12 |
| Performance | Partially implemented | 700.66 kB single bundle | 12 |

**Needs verification across areas:** live Gemini behaviour, phone layout, live database schema, current Postman results, and your Brevo account setup.

### Roles and permissions

Members learn and help, Instructors organise course content, Moderators keep discussions safe, and Admins run the platform. This table is *Proposed*; the Instructor column depends on decision D1.

| Permission | Member | Instructor | Moderator | Admin |
| --- | --- | --- | --- | --- |
| Ask, answer others' questions, comment, vote, report | Yes | Yes | Yes | Yes |
| Answer own question or vote on own post | No | No | No | No |
| Edit and delete own posts (D5 applies) | Yes | Yes | Yes | Yes |
| Accept an answer on own question | Yes | Yes | Yes | Yes |
| Own private documents and conversations | Yes | Yes | Yes | Yes |
| Anyone else's private documents | No | No | No | No |
| Help assistant; create and follow own tickets | Yes | Yes | Yes | Yes |
| Manage categories and tags | No | Yes | No | Yes |
| Lock and unlock discussions | No | Yes | Yes | Yes |
| Review reports; remove and restore content | No | No | Yes | Yes |
| Rewrite someone else's post | No | No | No | No |
| View moderation log | No | No | Yes | Yes |
| Manage users, roles and suspensions | No | No | No | Yes |
| View full audit log and dashboard | No | No | No | Yes |
| Manage help documents and all tickets | No | No | No | Yes |

**Enforcement rules.** One permission map and a `requirePermission` middleware decide role rights. Ownership stays inside the SQL query. Role and status are read from the database on each request. Hidden buttons in the front end are convenience only. Private records return 404 to others; visible forum posts return 403 for a forbidden action. The first Admin is created by a local script, never by a public endpoint, and the last Admin cannot be demoted or suspended.

### Rules for every stage

Each stage is built, tested, reviewed and checkpointed before the next begins.

1. You approve the stage, its open decisions and any new package.
2. Only that stage's scope is implemented. Extra work is raised first.
3. I report files changed, exact test counts, server startup, `git diff --check`, a diff summary and open points.
4. You test and review, then make the checkpoint commit. I do not commit or push unless you ask.

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

#### Done means, for every stage

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Recommended order and why

Build in number order. The arrows show the main prerequisites; the summary table lists all of them.

*(Diagram in the source document: stage order · 13 stages and main prerequisites)*

1. **Safety before change.** Migrations and tests protect existing data and the three finished milestones.
2. **Security before new surface.** Limits and validation come before new routes add more places to abuse.
3. **Roles before permissions.** Editing, moderation and ticket handling all need them.
4. **Email and the job queue before dependants.** Embedding retry, notifications and background processing reuse the queue.
5. **Content before moderation and alerts.** There must be answers and comments to report and announce.
6. **Help assistant after notifications**, so ticket updates reach people.

If document study matters more to you than forum features, Stages 10 and 11 can run after Stage 3.

### Packages and external services

The plan needs few additions, and none is installed without your approval. Versions will be checked and named at each stage.

| Addition | Stage | Why | Without it |
| --- | --- | --- | --- |
| `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom` (dev) | 0 | Front-end tests; config already expects them | No automated screen tests |
| GitHub Actions and a MySQL service | 0 | Run checks on every push | Manual checks only |
| `express-rate-limit` | 1 | Request limits | Write and maintain our own |
| `helmet` | 1 | Security headers | Set headers by hand |
| `cookie` | 2, only if D2 changes | Read session cookies | Not needed for Bearer |
| Brevo account, verified sender, API key | 3 | Email delivery | No recovery or email notices |
| `remark-gfm`, `rehype-highlight` | 6 | Tables and code highlighting | Plain code blocks |
| `@playwright/test` (dev, optional) | 12 | End-to-end browser tests | Manual browser checks |
| Gemini API (already used) | 4, 6, 9, 10, 11 | Embeddings and answers; more usage | AI features unavailable |

**Not needed:** a Brevo software library, a migration library, Redis or a queue service, a chart library.

### Critical risks

Data loss, access mistakes and privacy leaks matter most.

| Risk | Stage | Solution |
| --- | --- | --- |
| Existing data destroyed by the old schema script or a failed migration | 0 onwards | Never run `schema.sql` on real data; backup, dry run, small additive steps |
| A route misses a permission or ownership check | 2, 7, 9, 11 | One middleware, ownership in SQL, role-by-action tests |
| Private documents reach the help assistant or another user | 9, 11 | Separate tables and module; leak and foreign-id tests |
| Session token stolen through page scripts | 2 | Revocation, short lifetime, strict rendering; revisit D2 |
| Deleted or hidden posts resurface in search | 4, 7 | Shared visibility filter; test each read path |
| Existing behaviour or mentor contracts break | 2, 4, 10 | Backward-compatible fields and defaults; list intentional changes |
| Account email reaches a wrong mailbox, is blocked or exceeds quota | 1, 3, 8 | Store addresses as typed; re-confirm older Yahoo-family accounts; early sender setup; account mail first; opt-in activity mail |
| AI answers invented or quota exhausted | 9, 11 | Required citations, refusal tests, rate limits |
| Memory and speed fall as vectors grow | 4, 11 | Measure, compact storage, caps, cache |
| Plan too large for one developer | All | Stop after any checkpoint with a working app; defer Stages 11 and 12 extras if needed |

## 8. Stage prompts and records

Stage 0 holds the exact messages used. **Every prompt for Stages 1 to 12 is a DRAFT: NOT APPROVED / NOT ISSUED.** They are drawn from the approved roadmap. Nothing in them authorises work: a stage starts only when the user issues or approves its prompt in a conversation. When that happens, record the exact message used above the draft, and never delete the draft.

### Approved plan for Stage 0

#### Stage 0: Safety net (Medium)

Objective: make database changes safe and regressions visible before any feature work.

| Item | Plan |
| --- | --- |
| Features | Migration runner (P1); test database, front-end tests, clean lint and CI (P4) |
| Backend | `db/migrate.js` using existing `mysql2`; scripts to migrate and show status; test-database setup that refuses any database not named `*_test`; replace the broken `nodemon` script with `node --watch` |
| Frontend | Fix the 16 lint errors; add the missing `src/test/setup.js`; first tests for route guard, API client and upload checks |
| Database | Proposed `schema_migrations` table; baseline migration reproducing the seven current tables only where absent; keep `schema.sql`, clearly marked as destructive and for fresh setups |
| API and services | No API change |
| Roles | None |
| Depends on | Nothing. First step: compare your live schema with `schema.sql`, which needs your permission to use the database |
| Packages and services | Front-end development: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom` (test runner and component tests; Vitest needs Vite 6.4+ and Node 22.12+, both met, per the [Vitest guide](https://vitest.dev/guide/)). GitHub Actions with a MySQL service |
| Risks and solutions | Schema differs from the file: compare first, write a reconciling migration. Half-applied migration: small steps, dry run on a copy, forward fix. Tests touch real data: name guard. CI outside the project: path filters, your approval (D10) |

**Testing and acceptance**

- [ ] Schema comparison reviewed with you before any migration runs
- [ ] Upgrading a copy of your database keeps every row count; running again changes nothing
- [ ] A fresh database built by migrations matches the current schema
- [ ] Database tests cover register, ask, answer, and document ownership
- [ ] Lint is clean, both packages run tests, and CI passes without real Gemini keys

### Stage 0: prompts used (exact)

**Prompt 0.1: approval and Stage 0 instructions**

~~~~text
I have reviewed your implementation roadmap and understand the proposed stages, dependencies, risks, and acceptance criteria.

I approve the overall Stage 0–12 implementation order, with the following conditions:

1. Use the single development branch `feature/evangadi-additional-features` for all approved implementation stages. Do not work directly on `main`.
2. Approve installing the proposed frontend testing packages: Vitest, jsdom, @testing-library/react, and @testing-library/dom.
3. Approve inspecting and comparing the existing database schema. First show me the comparison and identify any differences. Back up the database and test migrations on a separate copy. Do not run migrations against my original database without my explicit approval.
4. Approve creating a separate test database whose name ends in `_test`.
5. Approve creating the GitHub Actions workflow at the repository root, but restrict its execution to changes relevant to my individual project only. Do not affect the group project.
6. Preserve all existing application functionality and data.
7. Do not install any additional packages or introduce unapproved features.
8. Keep decisions D1–D9 open until their corresponding implementation stages. Before each relevant stage, explain the decision and wait for my confirmation.

You may now begin Stage 0 only.

Implement the migration foundation, test database setup, frontend testing foundation, lint fixes, and CI configuration according to your roadmap.

Before running any migration, present the schema comparison and migration plan for my review.

After Stage 0, provide the changed-file list, exact test results, lint and build results, migration verification, Git diff summary, and any remaining issues.

Do not commit, push, merge, or start Stage 1 until I have reviewed and approved Stage 0.

Proceed carefully, one step at a time."We are starting **Stage 0 – Safety Net** of the approved Evangadi Forum implementation roadmap.

**Project scope**
- Work only in my individual project: `AI-powered-Evangadi-Forum-I`.
- Do not inspect or modify the group project.
- Use the single development branch: `feature/evangadi-additional-features`.
- Do not work directly on `main`. If the required branch is missing or you are on the wrong branch, stop and report it before making changes.

**Implement only the tasks defined in Stage 0 of the roadmap:**

1. **Database migrations**
   - Implement `db/migrate.js` using the existing `mysql2` package.
   - Add migration status and migration execution scripts.
   - Create the `schema_migrations` table.
   - Add a baseline migration that creates the seven existing tables only when absent.
   - Keep `schema.sql`, clearly marking it as destructive and intended only for fresh database setup.
   - First compare the current database schema with `schema.sql`. Present the differences and migration plan for my review before running any migration.
   - Never run destructive SQL or modify my original database without my explicit approval.

2. **Database safety**
   - Create a separate test database ending in `_test`.
   - Add safeguards so test scripts refuse to run against any database not ending in `_test`.
   - Test migrations on a database copy, not my original database.

3. **Frontend testing**
   - Install only the approved development dependencies: `vitest`, `jsdom`, `@testing-library/react`, and `@testing-library/dom`.
   - Add the missing `src/test/setup.js`.
   - Configure frontend tests and add initial tests for the route guard, API client, and upload validation.

4. **Code quality and development setup**
   - Fix all 16 existing frontend lint errors without changing intended functionality.
   - Replace the broken `nodemon` development script with Node's built-in `node --watch`.

5. **Continuous integration**
   - Add a GitHub Actions workflow under the repository-root `.github/workflows` directory.
   - Restrict workflow execution to relevant individual-project changes so it does not affect the group project.
   - Include the required backend tests, frontend tests, lint, and build checks.

**Important rules**
- Preserve existing authentication, Q&A, and RAG functionality.
- Do not implement Stage 1 or any later-stage features.
- Do not add unapproved packages, services, or features.
- Do not expose or commit secrets.
- Keep changes small, maintainable, and consistent with the existing architecture.
- Do not commit, push, merge, or create another branch without my explicit approval.

**Implementation process**
- Start by verifying the project root, branch, working tree, dependencies, and existing test baseline.
- Before database changes, show me the schema comparison and exact migration plan and wait for my approval.
- Implement and test the approved work incrementally.
- If a task cannot be completed safely, stop and explain the reason rather than guessing.

**Stage 0 acceptance criteria**
- A copy of the existing database upgrades without losing rows.
- Running migrations a second time makes no additional changes.
- A fresh database created through migrations matches the existing schema.
- Database tests cover registration, asking questions, answering, and document ownership.
- All frontend lint errors are fixed.
- Backend and frontend tests pass.
- Frontend build passes.
- GitHub Actions CI passes without requiring real Gemini API keys.

At completion, report:
1. Files created and modified.
2. Dependencies added.
3. Migrations created and their verification results.
4. Exact backend and frontend test results.
5. Lint and build results.
6. CI workflow results.
7. `git diff --check` and a concise change summary.
8. Any remaining issues or acceptance criteria not verified.

**Stop after Stage 0. Do not start Stage 1 until I review the results and explicitly approve it.**"
~~~~

**Prompt 0.2: database approval after the schema review**

~~~~text
The database preparation is complete.

- Both test databases have been created.
- The application database user has the required permissions using `localhost`.
- The backup folder `C:\Users\HP\evangadi-db-backups\` is ready.
- I approve omitting the three CHECK constraints from the baseline migration to match MySQL 5.7.
- I authorize you to back up, restore, and migrate the two test databases only. Do not modify or migrate my original database.
- I approve MySQL 5.7 for CI.

You may proceed with backup verification and migration testing. You may also begin the frontend tests, lint fixes, Node watch-mode update, and CI workflow.

Continue with Stage 0 only. Do not start Stage 1, commit, or push without my approval.
~~~~

**Prompt 0.3: tracker and approval checkpoint**

The message began with the typed words `commit stage 0 and do also this` and ended `before passing to stage 1`, around the following text. The attached text says not to commit yet, which conflicts with the opening words; no commit was made pending the user's confirmation.

~~~~text
Before proceeding to Stage 1, complete the following project documentation and approval tasks.

### 1. Create a permanent implementation tracker

Create:

`docs/EVANGADI_IMPLEMENTATION_TRACKER.md`

This must be the single source of truth for the remaining Evangadi Forum implementation.

Include:

- Project scope and technical stack.
- The complete 13-stage implementation roadmap.
- All decisions already confirmed and decisions still pending.
- The exact implementation prompt for each stage, preserving its requirements.
- Completed stages, implementation details and changed files.
- Dependencies, test results and acceptance criteria.
- Remaining issues, unverified items and required manual checks.
- Git branch, current commit and implementation status.

### 2. Record the current Stage 0 status

Document the actual results:

- Stage 0 implemented and locally verified.
- Backend tests: 148/148 passed.
- Frontend tests: 21/21 passed.
- Lint: 0 errors.
- Frontend build: passed.
- Database migration tests: passed.
- Original database remains unchanged.
- GitHub Actions CI: not yet verified.
- Postman, live Gemini and browser testing: not yet verified.
- Stage 0 is awaiting my final review and commit approval.

Do not describe unverified items as completed.

### 3. Maintain this document throughout development

After completing each stage:

1. Update its implementation status.
2. Record changed and created files.
3. Record dependencies and database migrations.
4. Record exact test, lint, build and CI results.
5. Document remaining issues and manual verification.
6. Save the exact implementation prompt used for that stage.
7. Add the next stage's implementation prompt based on the approved roadmap.

Before starting any stage, read this tracker, verify the actual project state and follow its recorded instructions. This rule must also apply after context compaction or in a new Claude Code session.

Never invent implementation progress or overwrite previous stage history.

### 4. Stage 0 approval checkpoint

After creating the tracker:

- Show me its location and a summary of its contents.
- Show the Stage 0 changes and remaining verification items.
- Ask me to confirm the manual browser checks and whether I authorize the Stage 0 commit.

Do not commit, push, merge, or start Stage 1 yet.

**Important:** Work only in my individual project. Preserve the existing development branch `feature/evangadi-additional-features`. Do not access or modify the group project.

Stop and wait for my approval.
~~~~

**Prompt 0.4: tracker corrections and `CLAUDE.md`** (2026-12-01)

~~~~text
The tracker looks good. Before we proceed, make these final improvements:

1. Verify that the tracker matches the actual project state, Git status, changed files, and test results. Correct any inaccuracies.
2. Ensure all Stage 1–12 prompts are complete drafts based on the approved roadmap, clearly marked **NOT APPROVED / NOT ISSUED**. Do not execute any of them.
3. Create a root-level `CLAUDE.md` containing concise instructions to read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` before every session, verify the actual project state, and update the tracker after each approved stage.
4. Do not modify application code, commit, push, or start Stage 1.

Afterward, summarize the changes and wait for my approval.
~~~~

**Prompt 0.5: approval of the Stage 0 local commits** (2026-12-01)

~~~~text
The Stage 0 browser checks are complete, and everything works correctly:

- Sign in and refresh a protected page.
- Sign out and sign in again.
- Create a question and answer it using a second account.
- Upload a PDF, search it, and receive a cited answer.

I approve **Stage 0 local commits only**.

Please:
1. Verify the current branch and Git working tree.
2. Review the changes and ensure no unrelated files, secrets, `.env` files, uploads, or database data are included.
3. Create the two commits separately using the exact messages you proposed:
   - `chore: Stage 0 safety net (migrations, test database, frontend tests, lint, CI)`
   - `docs: add implementation tracker`
4. Verify both commits and report their hashes and the final Git status.

**Important:** Do not push, merge, switch branches, or start Stage 1. Stop after the two local commits and wait for my next instruction.
~~~~

### Stage 1: Security hardening (Low)

**Status: implemented and locally verified on 2026-12-01; approved for a local commit, committed (`f0b7f14`) and pushed on 2026-12-21. Browser checks and Postman not verified; CI passed on GitHub on 2026-12-21 (run 50895652348 on `841fc27`; both jobs succeeded).** The user issued Prompts 1.1 to 1.3 below. The draft after the record was never issued and is kept for history.

#### Stage 1: prompts used (exact)

**Prompt 1.1: implement Stage 1** (2026-12-01)

~~~~text
Implement **Stage 1 – Security Hardening** of the Evangadi Forum roadmap.

### 1. Before implementation
- Read `CLAUDE.md` and `docs/EVANGADI_IMPLEMENTATION_TRACKER.md`.
- Work only in `AI-powered-Evangadi-Forum-I`, on `feature/evangadi-additional-features`.
- Verify the actual Git state and Stage 0 status. If Stage 0 is not safely committed or its changes cannot be clearly separated, stop and report before modifying anything.
- Inspect the existing implementation and identify the exact files that need changes.
- Do not modify the group project or work on `main`.

### 2. Backend security
Implement the following:

- Add rate limiting to login and registration using both IP address and email.
- Add per-user rate limits to every Gemini-powered endpoint.
- Validate maximum input lengths:
  - Name: 50 characters
  - Email: 254 characters
  - Question and answer: 16,000 characters
  - Password: maximum 72 bytes
- Add a password blocklist for new passwords without breaking existing accounts.
- Add limits to AI inputs.
- Install and configure `helmet` for security headers.
- Configure an explicit CORS allowlist, required in production.
- Add timeouts to embedding calls so requests cannot hang indefinitely.
- Return appropriate `400`, `403`, and `429` errors instead of unexpected `500` errors.
- Store new email addresses trimmed and lowercased. Preserve login and duplicate-email matching for older accounts with previously normalized addresses.

### 3. Database
- Inspect existing account data before applying new maximum-length rules.
- Add the roadmap's column for identifying accounts whose email addresses were stored using the old normalization format.
- Use the existing migration system.
- Never modify the original database directly. Test migrations on the approved test database first.

### 4. Frontend improvements
- Display clear "Please try again later" messages when rate limits are reached.
- Add character counters to relevant input fields.
- Use appropriate longer request timeouts for question posting and AI operations.
- Fix the search input losing focus while typing.
- Remove or correct UI promises for features that are not implemented, including reputation, editing, and course-wide RAG.
- Correct the document library error state and provide a retry option.
- Add a proper not-found (404) page.

### 5. Testing and verification
Add or update tests to verify:

- Requests exceeding rate limits return `429`.
- Normal usage is not incorrectly blocked.
- Over-length inputs return `400`, not `500`, on every relevant write route.
- Existing accounts, including dotted Gmail addresses, can still sign in.
- New hyphenated Yahoo email addresses are stored as typed, after trimming and lowercasing.
- A hung embedding request ends with a clear error.
- Search input retains focus while typing.
- PDF preview and download still work.
- Existing Stage 0 tests continue passing.

Run backend tests, database tests, frontend tests, lint, and production build.

### 6. Important restrictions
- Do not implement Stage 2 or any later-stage features.
- Do not add API routes.
- Do not introduce unrelated dependencies or services.
- Preserve existing functionality and user data.
- Do not commit, push, merge, or switch branches.
- Do not overwrite existing work.

### 7. Final report and tracker
After implementation:
1. Update `docs/EVANGADI_IMPLEMENTATION_TRACKER.md`.
2. Record changed files, migrations, packages, tests, and results.
3. List any remaining issues and manual browser checks.
4. Compare every Stage 1 acceptance criterion against actual evidence.
5. Clearly report anything not verified.

Stop after Stage 1 and wait for my review and approval before proceeding to Stage 2.
~~~~

**Prompt 1.2: decisions and restrictions** (2026-12-01)

~~~~text
I confirm the following decisions for Stage 1:

1. **D3:** Keep the minimum password length at 8 characters and add a password blocklist for new passwords. Do not break existing accounts.
2. **Packages:** Approve `express-rate-limit` and `validator`. `helmet` is already approved.
3. **Servers:** I will stop both the backend and frontend before implementation.
4. **Migrations:** Approve migrations 008 and 009 for testing on the approved test databases only.
5. Preserve existing email login compatibility. Do not remove Gmail dots or apply provider-specific email transformations.
6. Test the 16,000-character question limit against the Gemini embedding model. Preserve the complete saved question even if the AI input needs a separate limit.

Proceed with Stage 1 implementation and testing only.

**Important restrictions:**
- Never migrate or modify the original database.
- Do not run the modified application against the original database.
- Do not push, merge, or commit.
- Do not start Stage 2.
- Update the implementation tracker with all changes and verification results.
- Stop after Stage 1 and wait for my review and separate approval for any original-database migration.
~~~~

**Prompt 1.3: browser checks with the copy database** (2026-12-01)

~~~~text
I choose Option B: use the separate test database and keep the original database completely untouched.

Please provide the exact browser testing checklist for Stage 1 and guide me through testing the application using:

- Database: `ai-powered-evangadi-forum_copy_test`
- Separate PDF upload directory: `$env:TEMP\evangadi-stage1-uploads`

Do not migrate, modify, or run the Stage 1 application against the original database.

Do not commit, push, merge, or start Stage 2 yet. I will complete the browser checks and review the implementation tracker first.

After testing, help me investigate any failures and provide the final verification results.
~~~~

#### Stage 1 record (2026-12-01)

**Commits:** approved by the user on 2026-12-01 (Prompt 2.2) and made locally with the message `feat: Stage 1 security hardening (rate limits, input limits, headers, CORS, timeouts)`; its hash is `f0b7f1493c5537b7daa6214023764d21ae00b55c`. Not pushed. Before committing, all checks were re-run at 13:04: backend 206/206, database 7/7, front end 42/42, lint exit 0, build passed, `git diff --check` clean, no `.env` or upload file in the change, and the secret scan found no secret.

##### What was implemented

| Area | Implemented |
| --- | --- |
| Rate limits | Failed sign-ins and registrations by address and email; the seven Gemini-powered routes per user; 429 with `Retry-After`. The upload limit runs before the file is written |
| Input limits | Name 50, email 254, new password 72 bytes, sign-in password 1,024 characters, title 255, question and answer 16,000, keyword search 255, AI search and document question 2,000, draft helpers 16,000. Characters are counted as code points |
| Errors | New 403 and 429 error types; oversized or malformed bodies and over-long database values return 400 |
| Passwords | Minimum 8 kept; small blocklist for new accounts only |
| Email | New addresses stored trimmed and lowercased only. Accounts flagged as older also match the old normalised form at sign-in and duplicate check |
| Headers and CORS | `helmet`; unlisted browser origins get 403; an explicit list is required when `NODE_ENV=production` |
| AI | Embedding requests time out after 20 seconds with 503; at most 10,000 characters of a question are sent to the embedding model; the saved question is complete |
| Start-up | App construction moved to `src/app.js`; the server refuses a database without the new column |
| Front end | 429 message; character counters; longer timeouts (posting and search 30 s, draft coach 60 s, document questions 90 s); search box keeps focus; unbuilt promises removed or corrected; library error with "Try again"; 404 page |
| Documentation | `README.md` and `backend/.env.example` |

Default limits per 15 minutes: failed sign-ins 100 per address, 10 per address and email, 50 per email; registrations 50 per address, 5 per email; per user, AI answers 30 (draft coach, answer fit, document question), searches 60, new questions 20, uploads 20.

##### Dependencies

Backend: `express-rate-limit` ^8.7.5 and `helmet` ^8.3.0, and `validator` 13.15.35 (exact version) as a direct dependency. The lockfile adds `express-rate-limit` 8.7.5, `helmet` 8.3.0 and `ip-address` 10.7.7; none removed or changed. Front end: none.

##### Database migrations and verification

| Migration | Change |
| --- | --- |
| `008_add_users_email_legacy_flag.sql` | Adds `users.email_legacy_normalized tinyint(1) NOT NULL DEFAULT 1`, so existing rows are marked as older |
| `009_default_users_email_legacy_flag.sql` | Changes the default to 0 for new accounts |

`schema.sql` has the column with default 0.

| Database | State |
| --- | --- |
| `ai-powered-evangadi-forum_test` | 001–009 applied; empty |
| `ai-powered-evangadi-forum_copy_test` | 001–009 applied (rehearsal on real data) |
| `ai-powered-evangadi-forum` (original) | **Not migrated.** No `schema_migrations` table; structure identical to the pre-Stage-0 snapshot (re-checked 01:01) |

- Data check before the change (original, read-only): 20 users; longest first name 12, last name 8, email 43 characters; longest question 307, answer 1,529, title 77. Nothing exceeds the new limits. 9 Gmail and 11 other addresses; no Yahoo, Outlook or iCloud.
- Copy rehearsal: identical to the original beforehand; 008 and 009 applied; a second run did nothing; all original columns unchanged across the 7 tables; 20 rows marked 1; default 0.
- Account lookup on the migrated copy: 20 of 20 accounts found by address, all 9 Gmail accounts also through a dotted and `+suffix` spelling, no unrelated matches. Sign-in with the real passwords was **not** tested.
- A freshly migrated database and a `schema.sql` database match the migrated copy (tables, columns, indexes, foreign keys).
- Limitation: if 008 is interrupted after the column is added but before it is recorded, running it again fails and needs a manual repair.

##### Gemini embedding test (synthetic text only)

| Input | Result |
| --- | --- |
| English, 16,025 characters (3,675 tokens), and code (6,161 tokens) | Accepted; changing the last 800 characters did not change the vector |
| Amharic (15,583 tokens) and emoji (16,006 tokens) | First refused with 429 (quota), accepted after a 75-second pause |
| English change at character 7,000 (about token 1,605) / 10,500 (about token 2,408) | Changed / did not change the vector |

The 10,000-character cap limits request size and keeps normalised text within the vector table's column. It does not make the model read more.

##### Test, lint, build and CI results

Re-run 2026-12-01 at 01:00.

| Check | Result | Before Stage 1 |
| --- | --- | --- |
| Backend unit tests | 206/206 passed (58 new) | 148 |
| Database tests (`_test` only) | 7/7 passed (3 new) | 4 |
| Front-end tests | 42/42 passed in 9 files (21 new) | 21 |
| Lint | Passed (exit 0) | Passed |
| Production build | Passed; JavaScript 703.36 kB, CSS 91.97 kB; the large-bundle warning remains | JavaScript 700.60 kB |
| `git diff --check` | Passed | Passed |
| GitHub Actions CI | **Not run** at the time (nothing pushed); later passed on GitHub on 2026-12-21 (run 50895652348) | Not run |

No existing test assertion was changed; tests were only added. The unit-test environment now sets very high rate limits so that other tests are not blocked.

Other checks, earlier in the same session:

- Clean install without `.env`: backend 206/206, front end 42/42, lint passed.
- Deliberate breakage: 6 of 6 caught (search remount, answer length limit, answer-fit limit, sign-in limits, embedding timeout, library error state); files restored byte for byte.
- Real server against `_test`, 10 of 10: refused a database without 008 and 009; refused production without `CORS_ORIGINS`; started after migrating; registration 201; sign-in 200; 401, 401, 401, 429; another account still allowed; unlisted origin 403; PDF download 200 with identical bytes; no limiter warnings.
- Postman message assertions, offline with a stubbed database: of the RAG collection's requests expecting 400 with a message, 11 matched; 2 need a failed document and were not exercised (their validators and service are unchanged); 5 upload requests were not exercised. Milestone 2 collection (reviewed, not run): its shared checks assert status codes, response shape and that error messages are text; it asserts no message wording or returned email, has no duplicate-registration request, and registers `example.test` addresses that the email change does not alter. This is **not** a Postman run.
- Secret scan of the changed files: no secret added. One pattern match was checked and is ordinary text, not a copied secret.

##### Acceptance criteria compared with evidence

| Roadmap criterion | Evidence | Verdict |
| --- | --- | --- |
| The request after the limit returns 429; normal use is unaffected | `rate-limit.test.js` (sign-in, registration, seven AI routes, successful sign-ins not counted, other routes not limited); live 401, 401, 401, 429 | Met in tests and live server |
| Over-long input returns 400, never 500, on every write route | `security.test.js` case table, oversized and malformed bodies, column overflow; database test at the maximums | Met in automated tests |
| Existing accounts, including dotted Gmail, still sign in; a new hyphenated Yahoo address is stored as typed | Database tests; account lookup on the copy | Met in tests. Real accounts' passwords **not tested** |
| A hung embedding call ends with a clear error | `embedding-timeout.test.js` with a stubbed network | Met with a stub; not observed against Gemini |
| In a browser, typing in search keeps focus; PDF preview still works | `Navbar.test.jsx` (jsdom); header test; live PDF download | **Not verified in a browser** |

| Prompt 1.1 test item | Verdict |
| --- | --- |
| Requests over limits return 429; normal use not blocked | Verified by tests and live server |
| Over-length input returns 400 on every relevant write route | Verified by automated tests |
| Existing and dotted Gmail accounts sign in | Verified with test accounts; lookup only for real ones |
| Hyphenated Yahoo stored as typed | Verified by database test |
| Hung embedding ends with a clear error | Verified with a stub |
| Search keeps focus while typing | Verified in jsdom only |
| PDF preview and download still work | Download and headers verified over HTTP; **preview not verified** |
| Existing Stage 0 tests pass | Verified |
| Backend, database, front-end tests, lint, build | Verified (table above) |

"Done means" checklist: earlier and new tests, lint, front-end tests, build, server start (`_test` only), migration on a copy, README and `.env.example` are done. **Postman run and manual register, sign-in, ask, answer, upload, search and cited answer are not done.**

##### Visible behaviour changes (for review)

- Rate limits can now answer 429. Repeated Postman runs within 15 minutes may reach them.
- On registration and sign-in, a missing or wrong-type field now gets one message instead of several.
- New addresses are stored as typed, so dotted spellings of one Gmail mailbox can become separate accounts. The old form is used only to match older accounts and to group rate limits.
- Browser requests from unlisted origins get 403 without CORS headers. A deployment on one origin must list it.
- Production refuses to start without `CORS_ORIGINS`.
- Oversized request bodies return 400.
- Unknown addresses show a 404 page instead of redirecting.
- Wording: "Course RAG" became "Knowledge base" (anchor `#knowledge-base`) with a rewritten description; reputation, editing, "follow threads" and "weekly stand-ups" promises removed; "Mentors" became "Helpers" on the question form.

##### Changed files

Modified (37, 664 insertions and 212 deletions, not counting this tracker):

- Root: `README.md`
- `backend/`: `.env.example`, `index.js`, `package.json`, `package-lock.json`
- `backend/db/`: `schema.sql`, `unit-test-env.js`; `backend/db-tests/forum.dbtest.js`
- `backend/src/api/`: `answer/validations/answer.validation.js`; `auth/routes/auth.routes.js`, `auth/service/auth.service.js`, `auth/validations/auth.validation.js`; `question/routes/question.routes.js`, `question/service/vector.service.js`, `question/validations/question.validation.js`; `rag/routes/rag.routes.js`, `rag/service/ragGemini.service.js`
- `backend/src/`: `middleware/error-handler.js`, `utils/errors/index.js`
- `frontend/src/`: `App.jsx`; components `Footer`, `Layout`, `Navbar`, `RagAskPanel`, `RagLibrary`, `RagSearchPanel`; pages `Auth`, `Dashboard`, `Landing`, `MyQuestions`, `PostQuestion`, `QuestionDetails`, `RagDocuments`; services `core/api.client.js`, `core/api.client.test.js`, `question/question.service.js`, `rag/rag.service.js`

New (23):

- `backend/db/`: `assert-database-ready.js`, the two migrations
- `backend/src/`: `app.js`, `config/cors.js`, `middleware/rate-limit.js`, `utils/limits.js`, `utils/with-timeout.js`, `api/auth/email.js`, `api/auth/password-blocklist.js`
- `backend/test/`: `embedding-timeout.test.js`, `rate-limit.test.js`, `security.test.js`
- `frontend/src/`: `lib/limits.js`; `components/CharacterCount/` (component and styles); `components/Navbar/Navbar.test.jsx`; `pages/NotFound/` (page, styles, test); `pages/RagDocuments/RagDocuments.test.jsx`; `pages/inputLimits.test.jsx`; `services/timeouts.test.js`

##### Remaining issues

- Browser checks, Postman collections, CI and live end-to-end Gemini flows in the app are not verified.
- The original database is not migrated.
- The password blocklist is a small starter list.
- Rate limits are in memory; `trust proxy` is not set.
- API guides other than the README were not updated for the new limits.

##### Manual browser checks (not done)

Use the original database only after approving its migration. Otherwise use `_test` (empty) or `_copy_test` (real accounts), **always with a temporary upload folder**, because stored document paths are relative to that folder. In PowerShell, in `backend/`:

```powershell
$env:DB_NAME = "ai-powered-evangadi-forum_copy_test"
$env:RAG_UPLOAD_DIR = "$env:TEMP\evangadi-stage1-uploads"
npm run dev
```

Close that terminal afterwards so the two variables do not carry over. Older documents in the copy have no file in the temporary folder.

- [ ] Register a new account: counters, password under 8 and a common password refused
- [ ] Sign in with an existing account, including a Gmail address typed with dots (copy or original)
- [ ] Enter a wrong password 11 times: "try again later" appears
- [ ] Type in the search box without losing focus, also starting from another page
- [ ] Check the counters on the question, answer and document forms
- [ ] Ask a question and answer it from a second account
- [ ] Upload a PDF, preview it, open or download it, search it and get a cited answer
- [ ] Stop the backend, open the Knowledge base: error and "Try again"; restart and retry
- [ ] Open an unknown address: 404 page
- [ ] Check the landing and footer wording and the Knowledge base link
- [ ] Browser console shows no CORS error at the frontend's address
- [ ] Run both Postman collections against a disposable database
- [x] After an approved push: confirm the CI run passes (passed 2026-12-21, run 50895652348 on `841fc27`; it covers every stage on the branch)

**Outcome so far (2026-12-01):** the user reported the checks done, but the databases show no matching activity in `_copy_test` (one new user, no questions, answers or uploads) and an upload appeared in the **original** through a backend from another folder (section 5). Treat every item above as **not verified** and repeat them with the commands below, which avoid the backtick problem. First confirm the right backend owns port 3777.

```powershell
cd "c:\Users\HP\Desktop\Evangadi\Phase-4(AI-Powered-Application-Development)\Week-3(Evangadi Forum)\AI-powered-Evangadi-Forum-I\backend"
$env:DB_NAME = "ai-powered-evangadi-forum_copy_test"; $env:RAG_UPLOAD_DIR = "$env:TEMP\evangadi-stage1-uploads"; npm run dev
```

#### DRAFT PROMPT for Stage 1: Security hardening (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 1: Security hardening** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D3 | Minimum password length | Keep 8 (set in commit `46e8a11`) and add a blocklist; NIST advises 15 for password-only sign-in | Stage 1 |

**Packages needing approval before installation:** `express-rate-limit` and `helmet`.

**Constraints verified after the roadmap was approved:** The new column and any other schema change start at migration `008`. Store new email addresses as typed (trimmed, lowercased); older accounts may be stored in the old normalised form. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Relevant findings from the roadmap** (line numbers as found before Stage 0; re-check them)

| Finding | Evidence | Effect |
| --- | --- | --- |
| Email normalisation changes stored addresses: Gmail dots and `+suffix` are removed, and Yahoo-family addresses lose the last `-part` (`base-keyword@yahoo.com` is stored as `base@yahoo.com`) | `auth.validation.js:24,40`; `validator` 13.15.35 defaults | Account email could reach a different mailbox; simply removing the step would lock out some existing accounts |
| Embedding calls set no timeout of their own | `vector.service.js:161-168`, `ragGemini.service.js:38-42` | A slow provider can hold requests open |
| When the document list fails to load, the library also says it is empty | `RagLibrary.jsx:84-91`, `RagDocuments.jsx:157-159` | Fix with the Stage 1 small fixes |

**Approved plan and acceptance criteria**

Objective: close the cheap, serious gaps and fix small visible faults.

| Item | Plan |
| --- | --- |
| Features | Rate limits (P2); input limits, headers and CORS (P3); AI timeouts; text and search fixes (U3) |
| Backend | Limits on login and registration (by address and email) and on every Gemini route (by user); maximums: names 50, email 254, question and answer text 16,000 characters, password 72 bytes; blocklist; caps on AI inputs; security headers; explicit CORS list required in production; timeouts on embedding calls; 403 and 429 error types; store new email addresses only trimmed and lowercased, and at login and duplicate check also match the old normalised form for older accounts |
| Frontend | Clear "try later" messages; character counters; longer timeouts for posting and AI; stop the search box remounting; remove unbuilt promises (reputation, editing, course-wide RAG); correct the library error state with retry; not-found page |
| Database | Add a column marking accounts whose address was stored in the old normalised form. Check existing data against new maximums first |
| API and services | No new routes; existing routes can now return 429 and stricter 400 |
| Roles | None |
| Depends on | Stage 0 |
| Packages and services | `express-rate-limit` (tested limiter) and `helmet` (security headers) |
| Risks and solutions | A classroom shares one address: combine address with email, make limits configurable. Existing users blocked: apply password rules only to new passwords and keep the old address match for older accounts. Headers break PDF download or filename: test both |

**Testing and acceptance**

- [ ] The request after the limit returns 429; normal use is unaffected
- [ ] Over-long input returns 400, never 500, on every write route
- [ ] Existing accounts, including dotted Gmail addresses, still sign in; a new hyphenated Yahoo address is stored as typed
- [ ] A hung embedding call ends with a clear error
- [ ] In a browser, typing in search keeps focus; PDF preview still works

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 2: Roles and secure sessions (High)

**Status: implemented and locally verified on 2026-12-01; approved for commit and push on 2026-12-21 and committed (`841fc27`) and pushed. Browser checks and Postman not verified; CI passed on GitHub on 2026-12-21 (run 50895652348 on `841fc27`; both jobs succeeded).** The user issued Prompts 2.1 to 2.3 below. The draft after them was never issued and is kept for history.

#### Stage 2: prompts used (exact)

**Prompt 2.1: Stage 2 start, inspection and decisions** (2026-12-01)

~~~~text
# Stage 2: Roles and Secure Sessions — Implementation

We have completed and manually tested Stage 1 of the Evangadi Forum individual project. I now authorize you to begin Stage 2 implementation according to the approved implementation roadmap.

## 1. Strict project boundaries

This is my **individual project only**.

- Project folder: `AI-powered-Evangadi-Forum-I`
- GitHub repository: `github.com/abdisawaritu/Evangadi`
- Development branch: `feature/evangadi-additional-features`

Before doing anything, verify that:
- You are inside the correct individual project folder.
- The current Git branch is exactly `feature/evangadi-additional-features`.
- You are not working on `main`.
- You are not inspecting or modifying the group project.
- Stage 1 changes and the existing working tree are preserved.

If the project root or branch is incorrect, stop and report the issue.

**Git restrictions:**
- Do not create another development branch.
- Do not commit or push changes.
- Do not merge or delete branches.
- Do not discard, overwrite, or reset existing work.
- Do not modify unrelated files or features.
- Do not expose secrets, credentials, tokens, or environment variables.

## 2. First: inspect the project and Stage 1

Before implementation, inspect:

1. `CLAUDE.md`
2. `docs/EVANGADI_IMPLEMENTATION_TRACKER.md`
3. The approved roadmap and relevant project documentation.
4. Current authentication and authorization implementation.
5. User database schema and existing migrations.
6. JWT generation and verification.
7. Authentication middleware and protected routes.
8. Frontend authentication state and route protection.
9. Existing tests and test database configuration.

Confirm that Stage 1 is complete based on the current code, tracker, and available test evidence.

Do not repeat Stage 1 implementation or modify its behavior unnecessarily.

Provide a concise assessment of the existing authentication architecture and identify exactly what must change for Stage 2.

## 3. Resolve outstanding decisions before modifying code

Two Stage 2 decisions were not finalized in the earlier roadmap.

### Decision A: Instructor permissions

The proposed roles are:

- Member
- Instructor
- Moderator
- Admin

The earlier recommendation for Instructor permissions included:
- Managing categories and tags.
- Locking and unlocking discussions.

Other previously discussed possibilities included:
- Endorsing answers.
- Managing educational resources.
- Publishing announcements.

Inspect the existing system and present a clear proposed permission matrix for all four roles.

Distinguish between:
- Permissions shared by multiple roles.
- Instructor-specific permissions.
- Moderator-specific permissions.
- Admin-only permissions.

Do not assume that instructors automatically have moderator or administrator permissions.

**Stop and ask me to approve the final Instructor permissions and permission matrix before implementation.**

### Decision B: Session architecture

Present these two options with their advantages, disadvantages, security implications, and impact on the existing application:

**Option A — Keep bearer JWT authentication and introduce database-backed sessions**
- Preserve the current bearer-token approach.
- Associate authenticated tokens with server-side session records.
- Support individual session revocation.
- Support logout from all devices.
- Check session validity during protected requests.

**Option B — Move to HTTP-only cookie authentication**
- Store authentication credentials in secure HTTP-only cookies.
- Implement appropriate CSRF protection.
- Update frontend authentication requests and backend middleware.
- Implement session revocation and logout-all.

Recommend the option that best fits the existing codebase and the project's requirements.

Do not change authentication architecture until I explicitly approve the option.

After presenting both decisions, stop and wait for my approval. Do not modify source files during this decision phase.

## 4. Implementation scope after approval

After I approve the permission matrix and session architecture, implement Stage 2 only.

### A. Role system

Implement the following roles:

1. `member`
2. `instructor`
3. `moderator`
4. `admin`

Requirements:

- Add a reliable role field or equivalent role relationship to the database.
- Use a safe migration that preserves all existing users and data.
- Existing users must receive the approved default role.
- Do not allow users to assign or change their own roles.
- Do not trust role information supplied by the frontend.
- Validate role assignments on the backend.
- Keep role names and permission definitions consistent across the backend and frontend.

### B. Backend authorization and RBAC

Implement reusable role-based access control (RBAC).

Requirements:

- Create reusable authorization middleware or guards.
- Authenticate the user before checking their permissions.
- Enforce permissions on the backend, not just by hiding frontend buttons.
- Protect every role-restricted endpoint.
- Return appropriate HTTP status codes:
  - `401 Unauthorized` for unauthenticated requests.
  - `403 Forbidden` for authenticated users without permission.
- Avoid duplicating permission logic across controllers.
- Follow the existing project architecture and coding conventions.

### C. Secure session management

Implement the session architecture I approve.

Required capabilities:

- Create and track authenticated sessions.
- Associate sessions with the correct user.
- Validate session status during protected requests.
- Support individual session revocation.
- Support logout.
- Support logout from all devices.
- Reject expired or revoked sessions.
- Ensure that a revoked session cannot continue accessing protected endpoints.
- Handle invalid, expired, and missing sessions safely.

Preserve compatibility with the existing authentication behavior wherever possible.

### D. Administrative role management

Implement secure administrative role assignment.

Requirements:

- Only authorized administrators can change user roles.
- Validate the requested role against the approved role list.
- Prevent ordinary users from escalating their own privileges.
- Protect against unauthorized role changes.
- Record role changes in an audit log, including the acting administrator, affected user, previous role, new role, and timestamp.
- Do not allow the system to accidentally remove its last administrator.
- Provide a safe first-administrator initialization script or documented setup procedure.

The first-administrator setup must not expose an insecure public endpoint for creating administrators.

### E. Frontend integration

Update the frontend to reflect the approved role and session system.

Requirements:

- Keep the existing application design and functionality.
- Display role-appropriate navigation and controls.
- Prevent unauthorized users from accessing restricted frontend routes.
- Show appropriate unauthorized or forbidden messages.
- Support logout and logout-all where appropriate.
- Keep frontend role information synchronized with authenticated backend state.
- Do not treat frontend route protection as a replacement for backend authorization.
- Avoid unnecessary UI redesign.

## 5. Database and migration requirements

- Follow the migration system established in Stage 0.
- Create new migrations for Stage 2 changes.
- Never modify the original production or development database directly.
- Use the designated test database for migration and testing.
- Preserve existing users, questions, answers, documents, vectors, and relationships.
- Make migrations safe and repeatable where the existing migration system supports it.
- Verify migration rollback or recovery procedures where supported.
- Do not use destructive schema replacement.

Before applying migrations, explain what each migration changes.

## 6. Security requirements

Pay particular attention to:

- Privilege escalation.
- Role spoofing.
- Unauthorized role assignment.
- Session fixation.
- Token/session replay.
- Revoked-session reuse.
- Unauthorized access to protected API endpoints.
- Administrative privilege protection.
- Last-administrator protection.
- Sensitive information in logs and error responses.

Never rely on the frontend to enforce security.

Do not introduce unnecessary authentication packages or replace existing dependencies without explaining why.

## 7. Testing requirements

Create or update automated tests for all Stage 2 functionality.

### Role tests
- A new user receives the approved default role.
- A member cannot access instructor-only features.
- An instructor cannot access moderator-only features unless explicitly permitted.
- A moderator cannot access admin-only features.
- An administrator can perform approved administrative operations.
- Users cannot modify their own roles.
- Unauthorized role changes are rejected.

### Session tests
- A valid session can access protected endpoints.
- An expired session is rejected.
- A revoked session is rejected.
- Logout invalidates the intended session.
- Logout-all invalidates all sessions belonging to the user.
- Another user's session cannot be revoked by an unauthorized user.
- Existing authentication compatibility is preserved as approved.

### Administrative tests
- Authorized administrators can assign approved roles.
- Non-admin users cannot assign roles.
- Invalid roles are rejected.
- Role changes are recorded in the audit log.
- The last administrator cannot be accidentally removed.

### Regression tests
- Existing registration and login still work.
- Existing protected Q&A functionality still works.
- Existing RAG functionality still works.
- Stage 1 security behavior remains intact.
- No existing application data is lost.

Use the project's existing test tools and conventions. Do not replace meaningful tests with mocked tests that fail to verify the actual authorization behavior.

## 8. Development workflow

Work incrementally:

1. Inspect the project and report the current architecture.
2. Present the permission matrix and session strategy.
3. Wait for my approval.
4. Update the implementation plan.
5. Implement database migrations.
6. Implement backend role and permission logic.
7. Implement session management.
8. Implement administrative role assignment and audit logging.
9. Integrate frontend role-aware behavior.
10. Run automated tests.
11. Run lint and production builds.
12. Test important workflows against the separate test database.
13. Review security, regression risks, and changed files.
14. Update the implementation tracker.

Do not implement all changes blindly in one large operation. Work in small, verifiable steps.

## 9. Documentation and tracker

Update `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` with:

- Stage 2 scope.
- Approved decisions.
- Database migrations.
- Implemented features.
- Modified and newly created files.
- Automated test results.
- Manual test results.
- Known limitations.
- Remaining work.

Clearly distinguish:
- Fully implemented.
- Partially implemented.
- Missing.
- Needs verification.

Do not claim a feature is complete merely because code exists.

## 10. Final report

When Stage 2 implementation and testing are finished, provide:

1. Summary of implemented functionality.
2. Final role and permission matrix.
3. Explanation of the session architecture.
4. Database changes and migration names.
5. Important backend and frontend changes.
6. New and updated files.
7. Automated test results, including exact pass/fail counts.
8. Manual tests still required.
9. Security considerations and known limitations.
10. Remaining tasks before Stage 3.
11. Confirmation that the original database was not modified.
12. Confirmation of the current Git branch and working-tree status.

**Do not commit or push anything.** Wait for my review and explicit approval before creating any Git commit.

## Final instruction

Implement only Stage 2. Do not begin Stage 3, email integration, password reset, email verification, notifications, or unrelated features.

Start with inspection and the two outstanding decisions. Wait for my approval before changing source code.
~~~~

**Prompt 2.2: decisions, Stage 1 commit approval and authorisation** (2026-12-01)

The placeholders in square brackets are the user's own text.

~~~~text
Thank you for completing the inspection. I have reviewed your findings and the proposed Stage 2 architecture.

### 1. Original database investigation

I do not want the original database modified or migrated.

The backend I used was started from: [from the ai powered evangadi forum -i    not the group one ].

I ran the Stage 1 browser tests using: [provide the backend terminal, database, and frontend location, if known].

If I cannot confidently identify the backend that created PDF document 21 or the exact database used during browser testing, please investigate further using read-only checks. Do not guess, modify, or migrate the original database.

### 2. Stage 1 approval

I approve the Stage 1 implementation for a local commit, subject to one final review.

Before committing:
- Verify the current branch.
- Review all modified and new files.
- Confirm no secrets or unrelated changes are included.
- Confirm the Stage 1 tests and tracker are consistent.
- Preserve all existing work.

Use the proposed commit message:

`feat: Stage 1 security hardening (rate limits, input limits, headers, CORS, timeouts)`

Do not push to GitHub.

### 3. Decision A — Permissions

I approve the proposed four-role permission matrix:

- Member
- Instructor
- Moderator
- Admin

Keep Instructor and Moderator as separate roles. Instructors may manage categories and tags and lock/unlock discussions, but must not automatically receive moderation or administrator permissions.

Do not add answer endorsement, educational resources, or announcements in Stage 2.

### 4. Decision B — Session architecture

I choose **Option A: Keep bearer JWT authentication and introduce database-backed sessions**.

Preserve the existing bearer-token approach while implementing session creation, validation, individual revocation, logout, and logout-all.

Every protected request must validate the session and current user role. Revoked, expired, or suspended sessions must be rejected.

### 5. Additional defaults

I approve the proposed defaults:

- Migrations 010–013.
- Existing users receive the member role.
- New accounts receive the member role by default.
- Account status defaults to active and is enforced.
- Local first-administrator promotion script.
- Protection against removing the last administrator.
- The proposed session listing and individual revocation routes.
- Role-aware frontend navigation, logout-all, and forbidden page.
- No full admin interface until Stage 7.
- Real SQL tests against the separate test database.
- Existing JWTs without session IDs become invalid after Stage 2.

### Implementation authorization

You may begin Stage 2 after the Stage 1 commit is safely completed and the database/testing discrepancy has been investigated.

Keep the original database untouched. Implement only Stage 2, update the implementation tracker, and run the required tests.

Do not push, merge, or begin Stage 3. Wait for my review and explicit approval before any further commit.
~~~~

**Prompt 2.3: commit and push, with no Claude co-author** (2026-12-21)

The user's words, as typed.

~~~~text
commit  , push ,  the changes  made to github  with  no claude  as coaother with my name
~~~~

#### Stage 2 record (2026-12-01)

**Commits:** approved by the user on 2026-12-21 (Prompt 2.3) and made with the message `feat: Stage 2 roles and secure sessions (RBAC, database-backed sessions, role management, audit log)`, with the user as author and no co-author line; its hash is `841fc2779cab87e2a73a452077418661fdfe1bc4`. The base is the Stage 1 commit `f0b7f1493c5537b7daa6214023764d21ae00b55c`. Before the commit, all checks were re-run on 2026-12-21: backend 255/255, database 22/22, front end 89/89, lint exit 0, build passed, `git diff --check` clean. Only this project's files were staged; the uncommitted ChatGPT Clone files elsewhere in the repository were left alone.

**Status by area** (fully implemented = code and automated tests; "not verified" = not done or not observed)

| Area | State |
| --- | --- |
| Roles and permission map (backend and front end, kept equal by a test) | Fully implemented |
| `authenticateUser` checks the session and reads role and status from the database | Fully implemented |
| `requirePermission` guard | Fully implemented; **only one endpoint uses it** (role change). The other permissions are declared for the stages that build those features |
| Sessions: create, validate, expiry, logout, logout-all, list, end one | Fully implemented |
| `PATCH /api/admin/users/:userId/role` with audit log and last-administrator rule | Fully implemented |
| First-administrator command `npm run admin:promote` | Fully implemented |
| Suspension | **Partially**: the `status` column is enforced on every request and at sign-in, but nothing sets it until Stage 7 |
| Front end: real role in the sidebar, logout on the server, "Log out of all devices", 403 page, `permission` prop on `ProtectedRoute` | Implemented and tested in jsdom; **not checked in a browser**. No route uses `permission` yet; there is no screen to list sessions or change roles |
| Postman collections | **Not updated, not run** (new routes missing) |
| CI | **Not run** (nothing pushed) |
| Original database | **Not migrated** (needs 001 to 013) |

##### Permission matrix as implemented (approved 2026-12-01)

| Permission | Member | Instructor | Moderator | Admin | Enforced now |
| --- | --- | --- | --- | --- | --- |
| `forum.participate`, `documents.own`, `support.use` | Yes | Yes | Yes | Yes | Existing routes need only a signed-in user; self-answering is blocked by an ownership rule |
| `categories.manage` | No | Yes | No | Yes | Stage 6 |
| `discussions.lock` | No | Yes | Yes | Yes | Stage 7 |
| `moderation.review`, `moderation.log.view` | No | No | Yes | Yes | Stage 7 |
| `users.manage` | No | No | No | Yes | **Now**: role changes |
| `audit.view` | No | No | No | Yes | Stage 7 |
| `support.manage` | No | No | No | Yes | Stage 9 |

Answer endorsement, educational resources and announcements were **not** added.

##### Session design

- Option A (approved): the Bearer token stays. It carries only the user id and a session id (`id`, `sid`, `iat`, `exp`), signed with HS256; any other algorithm is refused.
- Every sign-in creates a row in `sessions` with a new random 128-bit id made on the server. Nothing in the request can choose it. The token lifetime is `JWT_EXPIRES_IN` (default one day); the row expires at the same moment.
- Every protected request verifies the token, then looks the session up with one query joined to `users`. A missing, ended or expired session, or one that belongs to another user, is the same `401 Authentication invalid`. A suspended account is `403`. A database failure is a `500` and never lets a request through.
- Role, name and status always come from the database, so a change applies on the very next request.
- Tokens issued before Stage 2 have no session id and are refused: everyone signs in once.
- A user holds at most 20 sessions; signing in beyond that ends the oldest (the new one is always kept).

##### Choices made during implementation (for your review)

1. Nobody can change their own role, administrators included (your rule "users cannot modify their own roles").
2. The last-administrator rule counts only **active** administrators and is enforced under a database lock plus row locks, so two administrators demoting each other at the same moment cannot leave none.
3. Role changes to the same role change nothing and write no audit row.
4. A suspended account gets `403`; at sign-in it is said only after the correct password, so a wrong password reveals nothing.
5. `GET /api/auth/me` returns the server's view of the user; the front end asks it once when a saved session is restored.
6. The browser name (first 255 characters) is stored with each session, only to tell sessions apart in the list.
7. The 20-session limit is an addition; it stops endless sign-ins from filling the table.
8. `console.log(req.user)` was removed from `/health`: it wrote the user's email to the server log.
9. Sign-out in the browser is immediate; ending the session on the server happens in the background and is ignored if the server cannot be reached.
10. The test runner runs any file named `test-*.js`, so the test helper is `db/unit-test-session.js`.

##### Database migrations (test databases only)

| Migration | Change |
| --- | --- |
| `010_add_users_role.sql` | `users.role varchar(20) NOT NULL DEFAULT 'member'`; every existing user becomes a member |
| `011_add_users_status.sql` | `users.status varchar(20) NOT NULL DEFAULT 'active'`; every existing user stays active |
| `012_create_sessions.sql` | `sessions` (`session_id` char(32) key, `user_id` with `ON DELETE CASCADE`, `created_at`, `expires_at`, `revoked_at`, `user_agent`) |
| `013_create_audit_log.sql` | `audit_log` (actor, source `api` or `script`, action, target, old and new value, time); references to users are not cascading, because accounts are suspended, never deleted |

The allowed role and status values are checked in code, because MySQL 5.7 ignores `CHECK`. `schema.sql` has the same structure, and the start-up check (`db/assert-database-ready.js`) now refuses a database missing any of these.

| Database | State |
| --- | --- |
| `ai-powered-evangadi-forum_test` | 001 to 013 applied; empty |
| `ai-powered-evangadi-forum_copy_test` | 001 to 013 applied. All 21 users became active members; every other table is identical to before |
| `ai-powered-evangadi-forum` (original) | **Not migrated, not modified by this stage.** Structure identical to the pre-Stage-0 snapshot; no table changed between the start and the end of Stage 2 (checked 13:32); the real uploads folder is unchanged |

- A second migration run applies nothing. A freshly migrated database, the migrated copy and `schema.sql` have the same tables, columns, indexes and foreign keys (the only difference is the `schema_migrations` bookkeeping table).
- **Recovery:** the runner is forward-only. The way back for a database with data is the backup taken before migrating. The reverse was also rehearsed on `_test` and gave exactly the migration-009 structure; running the migrations again restored the Stage 2 structure:

  ```sql
  DROP TABLE `audit_log`;
  DROP TABLE `sessions`;
  ALTER TABLE `users` DROP COLUMN `status`;
  ALTER TABLE `users` DROP COLUMN `role`;
  DELETE FROM `schema_migrations` WHERE `name` IN ('010_add_users_role.sql','011_add_users_status.sql','012_create_sessions.sql','013_create_audit_log.sql');
  ```

  Dropping `role` loses every role assignment, so use it on a test database or after a backup.
- `010` and `011` are not safe to repeat if interrupted between the change and its record, like `008`.

##### Dependencies

None added. No package was installed or changed (`package-lock.json` unchanged); `package.json` only gained the `admin:promote` script.

##### Test, lint, build and CI results

Re-run 2026-12-01 at 13:31 (test databases only).

| Check | Result | Before Stage 2 |
| --- | --- | --- |
| Backend unit tests | 255/255 passed (49 new) | 206 |
| Database tests (`_test` only) | 22/22 passed (15 new) | 7 |
| Front-end tests | 89/89 passed in 13 files (47 new) | 42 in 9 files |
| Lint | Passed (exit 0) | Passed |
| Production build | Passed; JavaScript 706.24 kB (was 703.36), CSS 92.79 kB; the large-bundle warning remains | 703.36 kB |
| `git diff --check` | Passed | Passed |
| Secret scan | No new match. The one value that matches inside ordinary words matches the same number of times in the committed version of each file | |
| GitHub Actions CI | **Not run** at the time; later passed on GitHub on 2026-12-21 for this commit (run 50895652348) | Not run |

Other checks:

- **Deliberate breakage, 22 of 22 caught** (each change was made, a test failed, the file was restored byte for byte): let a suspended account through; accept a token without a session id; accept another user's session; accept any signing algorithm; trust a role in the token; skip permission checks; give an instructor `users.manage`; skip the permission on the role route; allow changing one's own role; let a suspended account sign in and get a session; allow demoting the last administrator (unit and real SQL); stop serialising role changes (the real-SQL race test failed); accept ended sessions; accept expired sessions; end anyone's session; drop the session limit; and five front-end ones (permissions always granted, route guard ignoring the permission, the old fixed role label, a late server answer reviving a signed-out session, sign-out not ending the server session).
- **Real server against `_test`, 28 of 28:** refuses a database without 010 to 013 (and with only 010 and 011), then starts; registration gives member; the token names a stored session and holds no role; `/auth/me`; headers still sent; old-style token 401; the command promotes the first administrator and prints no email; refuses a non-test database name without confirmation; the new role shows on the next request with the same token; an administrator changes a role; an administrator cannot change their own; invalid role 400; an instructor is refused; both changes are in the audit log (`script` with no acting user, then `api`); session list, ending one by id, someone else's id 404, logout, logout-all, suspended sign-in 403.
- **Existing tests:** every existing assertion still passes. Changes to existing tests (no assertion weakened): the 12 test files that signed their own tokens now use `createTestToken`, because tokens must name a session and unit tests have no database (`npm test` installs a stand-in session lookup; the database tests use the real one); the question authentication test awaits the now-asynchronous middleware; the start-up check test supplies realistic column and table rows; two sign-in stubs include `role` and `status`; three front-end tests answer the one-time "who am I" request offline.
- Postman: the Milestone 2 collection checks only status codes, response shape, that errors have a text message, `user.id` and `token`, which still hold. The RAG collection's message checks concern validators and services this stage did not change. **Not a Postman run.**

##### Acceptance criteria compared with evidence

| Roadmap criterion | Evidence | Verdict |
| --- | --- | --- |
| A table-driven test checks each role against each protected action | `roles.test.js` (4 roles by 10 permissions, then `requirePermission` for each pair), plus HTTP tests; the front end has the same table | Met. Only `users.manage` has a real endpoint, so other rows are tested on the map and on test-only routes, not on real routes |
| A role change or suspension applies on the very next request | Real SQL test and live server: the same token shows the new role at once; a suspended account gets 403 on the next request | Met for role change. Suspension was tested by setting the status directly: nothing sets it yet |
| Logged-out and expired tokens return 401 | Real SQL: logout, logout-all, ended-by-id, expired session; unit: expired token | Met |
| The last Admin cannot be demoted or suspended | Unit and real SQL, including two administrators demoting each other at once | Met for demotion. Suspending is not built until Stage 7, which must apply the same rule |
| Each role change writes one audit entry | Real SQL and live server; no entry for a refused or unchanged request | Met |
| Both Postman collections still log in and run | Not run | **Not verified** |

| Prompt 2.1 test item | Verdict |
| --- | --- |
| A new user receives the default role | Verified (real SQL; the request cannot choose another) |
| A member cannot use instructor-only features; an instructor cannot use moderator-only ones; a moderator cannot use admin-only ones | Verified on the permission map and on test-only routes; on the real admin route for all three. **No instructor-only or moderator-only endpoint exists yet** |
| An administrator can do the approved operations | Verified |
| Users cannot change their own role; unauthorised changes are rejected | Verified |
| Valid session works; expired and revoked sessions are rejected | Verified |
| Logout ends the intended session; logout-all ends all of the user's | Verified |
| Another user's session cannot be ended | Verified (404, and it keeps working) |
| Existing authentication kept as approved | Verified: Bearer tokens still used; older tokens refused as approved |
| Administrators assign approved roles; others cannot; invalid roles rejected; changes audited; last administrator protected | Verified |
| Registration, login, Q&A, RAG and Stage 1 behaviour still work | Verified by the earlier real-SQL tests (now with real sessions), the unit tests, and the live server |
| No existing data lost | Verified on the copy: all 21 users kept, every other table identical |

"Done means" checklist: all earlier tests, lint, front-end tests, build, server start (`_test` only), migration on a copy, README updated: **done**. **Not done:** Postman run; manual browser checks; CI.

##### Security notes

- Privilege escalation and role spoofing: the role is read from the database on every request; the token carries none; registration ignores `role` and `status`; the only writers of roles are the admin route and the local command, both through one service.
- Session fixation and replay: new server-made id at every sign-in; a stolen token works until it expires or the session is ended (logout, logout-all, ending it by id, or the 20-session limit). Forging a token needs the signing secret **and** an existing session id of the right user.
- The token is still stored in the browser's local storage, so a script running in the page could read it (decision D2, Option A). Mitigations: one-day lifetime, server-side ending, no raw HTML rendering found.
- Errors and logs: every failed proof of a session is the same 401; suspended is said only after the right password; the `/health` log line that wrote the user's email was removed.

##### Changed files

Modified (34 with changes, not counting this tracker; `backend/db/config.js` is listed by `git status` only because the file's timestamp changed: its bytes equal the committed version):

- Root: `README.md`
- `backend/`: `package.json`; `db/assert-database-ready.js`, `db/schema.sql`, `db/unit-test-env.js`
- `backend/src/`: `app.js`, `api/routes.js`, `utils/errors/index.js`, `middleware/authentication.js`; `api/auth/` controller, routes, service and validations
- `backend/test/` (token helper only, plus two stub rows and the async test): `answer-create`, `embedding-timeout`, `gemini-question-services`, `question-create`, `rag-file-delete`, `rag-foundation`, `rag-query`, `rag-read`, `rag-search`, `rag-upload`, `rate-limit`, `security`
- `frontend/src/`: `components/ProtectedRoute/` (component and test), `components/Sidebar/` (component and styles), `contexts/` (`AuthContext.jsx` and its test), `pages/NotFound/NotFound.test.jsx`, `services/auth/auth.service.js`, `services/core/api.client.js`

New (28):

- `backend/db/`: `migrations/010` to `013`, `promote-admin.js`, `unit-test-session.js`
- `backend/db-tests/access-control.dbtest.js`
- `backend/src/`: `config/roles.js`; `middleware/authorization.js`, `session-loader.js`; `api/auth/service/session.service.js`; `api/admin/` (controller, routes, service, validations)
- `backend/test/`: `roles`, `authentication`, `auth-sessions`, `admin-role`, `promote-admin` (each `.test.js`)
- `frontend/src/`: `lib/roles.js`, `lib/roles.test.js`; `components/Sidebar/navigation.js`, `Sidebar.test.jsx`; `pages/Forbidden/` (page, styles, test); `services/auth/auth.service.test.js`

##### Known limitations and remaining work

- Browser checks, Postman, CI: not done. The Postman collections lack the new routes.
- No screen to list sessions or change roles (API and command only; Stage 7); nothing suspends an account until Stage 7.
- Permissions for categories, locking, moderation and tickets are declared, not enforced, until those features exist.
- The front end learns of a role change when the page is loaded again, not live; the server always enforces the current role.
- Ordering of sessions uses whole seconds, so which of several sessions started in the same second is "oldest" is arbitrary.
- The original database needs 001 to 013 (with a fresh backup and your explicit approval) before this branch can run on it; until then the server refuses to start there.
- Open since the Stage 1 review: which other backend wrote document 21 into the original database (section 5).

##### Manual browser checks (not done)

Use `_copy_test` or `_test` with a temporary upload folder, in one line (never trailing backticks); first confirm the right backend owns port 3777 (it sends the header `x-content-type-options: nosniff`).

```powershell
cd "c:\Users\HP\Desktop\Evangadi\Phase-4(AI-Powered-Application-Development)\Week-3(Evangadi Forum)\AI-powered-Evangadi-Forum-I\backend"
$env:DB_NAME = "ai-powered-evangadi-forum_copy_test"; $env:RAG_UPLOAD_DIR = "$env:TEMP\evangadi-stage2-uploads"; npm run dev
```

- [ ] Sign in with an existing account: it works, and the sidebar says "Member" (not "Learner")
- [ ] Register a new account, sign in, ask a question and answer it from a second account
- [ ] Promote one account in a second terminal (`npm run admin:promote -- --email <address>`, same two variables set) and reload: the sidebar says "Admin"
- [ ] "Logout" returns to sign-in; using the browser's back button does not show private pages with data
- [ ] Sign in on two browsers, press "Log out of all devices" in one: the other is sent to sign-in on its next action
- [ ] With the server stopped, "Log out of all devices" shows an error and keeps you signed in
- [ ] After a role change by the command, the other open page shows the new role after a reload
- [ ] Upload a PDF, search it and ask a question (regression)
- [ ] The browser console shows no CORS error

#### DRAFT PROMPT for Stage 2: Roles and secure sessions (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 2: Roles and secure sessions** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D1 | What does an Instructor do beyond a Member? | Manage categories and tags; lock and unlock discussions | Stage 2 |
| D2 | Keep Bearer tokens or move to `httpOnly` cookies? | Keep Bearer, add server-side revocation. This leaves the token readable by page scripts; cookies are safer but change tests, Postman and the mentor contract | Stage 2 |

**Packages needing approval before installation:** None under the D2 default; `cookie` only if D2 changes to cookies.

**Constraints verified after the roadmap was approved:** `CHECK` is ignored, so validate role and status in code. Declare timestamp nullability and defaults explicitly; state `utf8mb4` on new tables. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Added after Stage 1:** Test baselines are 206 backend, 7 database and 42 front-end tests. Build HTTP tests on `createApp()` in `backend/src/app.js`. Authentication middleware is still synchronous. Extend the start-up check (`db/assert-database-ready.js`) for any column this stage requires. New migrations start at `010`.

**Relevant findings from the roadmap** (line numbers as found before Stage 0; re-check them)

| Finding | Evidence | Effect |
| --- | --- | --- |
| Authentication is synchronous and trusts the token's contents | `middleware/authentication.js:10-30` | Roles and suspension need a database lookup |
| A test calls that middleware synchronously; test files stub the database and some fail on any unexpected query | `question-create.test.js:100-118`, `answer-create.test.js:81` | An extra lookup breaks tests unless it can be replaced in tests |
| Tests and both Postman collections rely on Bearer tokens from login; the mentor task files require them | `backend/test/`, `backend/postman/`, `create-document.md:9` | Changing the session method is a contract change |

**Approved plan and acceptance criteria**

Objective: give every request a current role and a session that can be ended.

| Item | Plan |
| --- | --- |
| Features | Four roles and permission checks (A1); revocable sessions (A5); first-admin script; audit record of role changes |
| Backend | Authentication loads user and session, rejects revoked or suspended ones, through a loader that tests can replace; permission map and middleware; logout; admin-only role change |
| Frontend | Read the current user from the server on start; server-side logout; role-aware menus and route guard; show the real role instead of "Learner" |
| Database | Add `users.role` (default member) and `users.status` (default active); proposed `sessions` and `audit_log` tables |
| API and services | *Proposed:* `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/logout-all`, `PATCH /api/admin/users/:userId/role`. Login keeps returning `token` (D2) |
| Roles | Role change: Admin only, with last-admin protection |
| Depends on | Stages 0 and 1 |
| Packages and services | None under the D2 default; choosing cookies would add the `cookie` package and CSRF protection |
| Risks and solutions | Many tests build tokens: shared test helper and replaceable loader. Old tokens lack a session: everyone signs in once. Token stays readable by scripts: short lifetime, strict Markdown rendering, revisit D2. Self-promotion: no public path to Admin |

**Testing and acceptance**

- [ ] A table-driven test checks each role against each protected action
- [ ] A role change or suspension applies on the very next request
- [ ] Logged-out and expired tokens return 401
- [ ] The last Admin cannot be demoted or suspended
- [ ] Each role change writes one audit entry
- [ ] Both Postman collections still log in and run

**Roles and permissions (from the roadmap)**

Members learn and help, Instructors organise course content, Moderators keep discussions safe, and Admins run the platform. This table is *Proposed*; the Instructor column depends on decision D1.

| Permission | Member | Instructor | Moderator | Admin |
| --- | --- | --- | --- | --- |
| Ask, answer others' questions, comment, vote, report | Yes | Yes | Yes | Yes |
| Answer own question or vote on own post | No | No | No | No |
| Edit and delete own posts (D5 applies) | Yes | Yes | Yes | Yes |
| Accept an answer on own question | Yes | Yes | Yes | Yes |
| Own private documents and conversations | Yes | Yes | Yes | Yes |
| Anyone else's private documents | No | No | No | No |
| Help assistant; create and follow own tickets | Yes | Yes | Yes | Yes |
| Manage categories and tags | No | Yes | No | Yes |
| Lock and unlock discussions | No | Yes | Yes | Yes |
| Review reports; remove and restore content | No | No | Yes | Yes |
| Rewrite someone else's post | No | No | No | No |
| View moderation log | No | No | Yes | Yes |
| Manage users, roles and suspensions | No | No | No | Yes |
| View full audit log and dashboard | No | No | No | Yes |
| Manage help documents and all tickets | No | No | No | Yes |

**Enforcement rules.** One permission map and a `requirePermission` middleware decide role rights. Ownership stays inside the SQL query. Role and status are read from the database on each request. Hidden buttons in the front end are convenience only. Private records return 404 to others; visible forum posts return 403 for a forbidden action. The first Admin is created by a local script, never by a public endpoint, and the last Admin cannot be demoted or suspended.

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 3: Brevo email and accounts (High)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 3: Brevo email and accounts (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 3: Brevo email and accounts** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D4 | What can an unverified account do? | Read only; existing accounts are marked verified, except Yahoo-family addresses (see Stage 3) | Stage 3 |
| D9 | Where will the app be hosted? | Local development for now; needed for email links and CORS | Stage 3 |

Also confirm the Brevo account is approved for sending, a sender is verified and an API key exists.

**Packages needing approval before installation:** none planned.

**Added after Stage 2:** Test baselines are 255 backend, 22 database and 89 front-end tests. `authenticateUser` is asynchronous and loads the session, role and status from the database; `req.user` holds `id`, names, `email`, `role`, `status` and `sessionId`. Unit tests sign in with `createTestToken` from `db/unit-test-session.js`; real behaviour is tested in `db-tests/`. New migrations start at `014`, and the start-up check (`db/assert-database-ready.js`) must be extended for them. The original database needs 001 to 013 before it can run this branch. Security email must not be switchable off; account changes that should end sessions (password reset) can use `revokeAllSessions` in `session.service.js`.

**Constraints verified after the roadmap was approved:** No `SKIP LOCKED`: claim jobs with an atomic update. Declare timestamp nullability and defaults explicitly. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Relevant findings from the roadmap** (line numbers as found before Stage 0; re-check them)

| Finding | Evidence | Effect |
| --- | --- | --- |
| Email normalisation changes stored addresses: Gmail dots and `+suffix` are removed, and Yahoo-family addresses lose the last `-part` (`base-keyword@yahoo.com` is stored as `base@yahoo.com`) | `auth.validation.js:24,40`; `validator` 13.15.35 defaults | Account email could reach a different mailbox; simply removing the step would lock out some existing accounts |

**Approved plan and acceptance criteria**

Objective: reliable transactional email, then account self-service.

**Before coding:** create the Brevo account, get it approved for sending, verify a sender (domain authentication recommended) and create an API key.

| Item | Plan |
| --- | --- |
| Features | Reusable email service and job queue; password reset (A3); verification (A4); profile and password settings (A2) |
| Backend | Email interface with Brevo and test transports; templates; one job worker with retry and delay; random tokens stored only as hashes, single-use and expiring; same reply for known and unknown email; password change ends other sessions |
| Frontend | Forgot-password, reset, verification and account pages; resend banner for unverified users |
| Database | Proposed `jobs` (with unique duplicate-prevention key) and `auth_tokens` tables; add `users.email_verified_at`, filled for existing accounts |
| API and services | *Proposed:* `POST /api/auth/forgot-password`, `/reset-password`, `/verify-email`, `/resend-verification`; `GET` and `PATCH /api/users/me`; `PUT /api/users/me/password` and `/api/users/me/email` (password required; the new address must be verified) |
| Roles | Users change only themselves; unverified limits per D4 |
| Depends on | Stage 2; decisions D4, D9 |
| Packages and services | No package: Node's `fetch` calls [`POST /v3/smtp/email`](https://developers.brevo.com/reference/sendtransacemail) with an `api-key` header and a verified sender. New settings: `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`, `APP_BASE_URL`, `EMAIL_TRANSPORT` |
| Risks and solutions | Wrong mailbox: do not mark older Yahoo-family accounts verified or send them reset links until the owner confirms or corrects the address while signed in; the typed original cannot be recovered. Mail not delivered: finish account setup first, send one real test. Free plan is advertised as [300 emails a day](https://www.brevo.com/pricing/) (seen only in search summaries; the pricing page could not be read, so confirm in your account): account mail goes first, limit resends. No documented duplicate protection: own unique key. Tokens leak through links: short expiry, remove from the address bar, no third-party requests on that page |

**Testing and acceptance**

- [ ] Reset link works once, expires and ends existing sessions
- [ ] Unknown and known addresses get the same response
- [ ] Automated tests send nothing; a [sandbox request](https://developers.brevo.com/docs/using-sandbox-mode-to-send-an-email) is accepted (it checks format only)
- [ ] One real reset and one verification email arrive in your inbox
- [ ] A failed send is retried without a second queued copy; the key never appears in logs

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 4: Core Q&A and mobile navigation (High)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 4: Core Q&A and mobile navigation (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 4: Core Q&A and mobile navigation** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D5 | May an author delete a question that has answers? | No; ask a moderator | Stage 4 |

**Packages needing approval before installation:** none planned.

**Constraints verified after the roadmap was approved:** No window functions or common table expressions. New nullable timestamps need an explicit `NULL DEFAULT NULL`. The Stage 0 database test and the unit test for posting during an outage must be reviewed with the new behaviour. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Relevant findings from the roadmap** (line numbers as found before Stage 0; re-check them)

| Finding | Evidence | Effect |
| --- | --- | --- |
| Deleting a user cascades to their questions, which cascades to other people's answers | `db/schema.sql:41,80-81` | Suspend users; never hard-delete them |
| Pending question vectors are already possible: there is a status column and an empty-vector path | `schema.sql:59-60`, `vector.service.js:255-270` | Posting during an AI outage needs little schema work |
| Posting during an outage is currently rejected, and a test asserts it | `question.service.js:38-45`, `question-create.test.js:156-174` | That test must change deliberately |

**Approved plan and acceptance criteria**

Objective: make every post reachable, correctable and publishable, on any screen.

| Item | Plan |
| --- | --- |
| Features | Responsive navigation (U1); paging and true counts (Q2); edit and delete (Q1); posting without Gemini (Q9) |
| Backend | Page and limit with a count query (validate and cast integers before placing them in SQL); owner-checked edit and soft delete; filter deleted posts everywhere, including answer counts and both similarity paths; on AI failure save the question as pending and queue the embedding; re-embed after edits; similar-questions returns an empty list while pending |
| Frontend | Drawer navigation; page controls kept in the URL; all four dashboard figures from server counts; edit and delete with confirmation; notice when search indexing is pending |
| Database | Add `deleted_at`, `deleted_by`, `edited_at` to questions and answers; paging indexes. Question vectors need no new column |
| API and services | Add `page` and `limit` to `GET /api/questions`; without `limit` it keeps today's 100. Intentional change: existing `meta.total` and `answersMeta.total` become true totals instead of rows returned (update README). *Proposed* new fields: `meta.page`, `meta.totalPages`, `meta.replyCount`, `meta.unansweredCount`, `meta.mineCount`; answer paging on `GET /api/questions/:questionHash`. *Proposed* routes: `PATCH` and `DELETE /api/questions/:questionHash` and `/api/answers/:answerId` |
| Roles | Author only (D5); staff removal comes in Stage 7 |
| Depends on | Stage 2 (ownership), Stage 3 (job queue) |
| Packages and services | None |
| Risks and solutions | Outage behaviour reverses on purpose: update the test at `question-create.test.js:156-174`, README and Postman together. A forgotten filter exposes deleted text: one shared filter and a test per read path. Semantic search still needs AI: fall back to keyword search |

**Testing and acceptance**

- [ ] With more than 100 questions, every one is reachable and totals are exact
- [ ] Another user cannot edit or delete a post
- [ ] Deleted posts appear in no list, detail, count or similarity result
- [ ] With Gemini failing, posting returns 201; the question becomes searchable after retry
- [ ] At 320 pixels wide there is no sideways scrolling and the menu works by keyboard

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 5: Accepted answers, voting and comments (Medium)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 5: Accepted answers, voting and comments (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 5: Accepted answers, voting and comments** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

None new for this stage.

**Packages needing approval before installation:** none planned.

**Constraints verified after the roadmap was approved:** `CHECK` on the vote value is ignored: validate in code; the database key enforces one vote per user. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Approved plan and acceptance criteria**

Objective: show which help worked and allow clarification. Build in this order: accepted answers, comments, votes.

| Item | Plan |
| --- | --- |
| Features | Accepted answer (Q3); comments (Q5); up and down votes (Q4) |
| Backend | Asker accepts or clears one answer belonging to that question; one changeable vote per user, none on own posts; comments up to 1,000 characters with edit and soft delete; counts computed in subqueries to avoid inflated joins |
| Frontend | Accept control with accepted answer first; vote buttons that undo on failure; comment threads; solved and score markers on cards |
| Database | Add `questions.accepted_answer_id` (clears if the answer row is removed; no `CHECK` on it); proposed `question_votes`, `answer_votes` (one row per user and post, value -1 or 1), `question_comments`, `answer_comments` |
| API and services | *Proposed:* `PUT` and `DELETE /api/questions/:questionHash/accepted-answer`, `/api/questions/:questionHash/vote`, `/api/answers/:answerId/vote`; `GET` and `POST` comments under each post; `PATCH` and `DELETE /api/question-comments/:commentId` and `/api/answer-comments/:commentId` |
| Roles | Signed-in verified users; accept by asker only; self-answering stays blocked |
| Depends on | Stage 4 |
| Packages and services | None |
| Risks and solutions | Simultaneous votes: database key and upsert. Soft-deleted accepted answer: clear acceptance in the same transaction. Answer order changes from newest-first: accepted, score, then newest, and note it. Vote spam: rate limit |

**Testing and acceptance**

- [ ] Concurrent votes leave one row per user per post
- [ ] Own-post votes and non-asker acceptance are rejected
- [ ] A question never has two accepted answers; deleting one clears it
- [ ] Self-answer test still passes
- [ ] Scores and counts match database fixtures

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 6: Discovery and writing (Medium)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 6: Discovery and writing (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 6: Discovery and writing** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D1 | What does an Instructor do beyond a Member? | Manage categories and tags; lock and unlock discussions | Stage 2 |

D1 is decided at Stage 2; confirm the recorded answer.

**Packages needing approval before installation:** `remark-gfm` and `rehype-highlight`.

**Constraints verified after the roadmap was approved:** No window functions or common table expressions. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Approved plan and acceptance criteria**

Objective: help people find existing answers and write clearer posts.

| Item | Plan |
| --- | --- |
| Features | Categories and tags (Q6); filters and sorting (Q7); similar questions while asking (Q8); editor with preview and code formatting (U2) |
| Backend | One category per question plus up to five curated tags; allowed-list filters (category, tag, unanswered, solved) and sorts (newest, oldest, score, activity); keyword matching kept; reuse existing semantic search for suggestions |
| Frontend | Category and tag pickers; filter bar kept in the URL; suggestion panel after a pause in typing; write and preview tabs, code blocks, highlighting and tables |
| Database | Proposed `categories`, `tags`, `question_tags`; add nullable `questions.category_id`, so old questions remain valid |
| API and services | *Proposed:* `GET` and `POST /api/categories` and `/api/tags`, `PATCH` by id. Extend question create, edit and list with category, tags, filters and sort. Suggestions use existing `GET /api/questions/search` |
| Roles | Everyone reads; Instructor and Admin manage (D1) |
| Depends on | Stages 4 and 5 |
| Packages and services | `remark-gfm` (tables and task lists), `rehype-highlight` (code colours); preview uses the existing `react-markdown` |
| Risks and solutions | MySQL full-text search [skips words under 3 characters](https://dev.mysql.com/doc/refman/9.4/en/fulltext-stopwords.html), losing "JS" or "C#": keep current matching. Suggestions spend AI quota: pause, minimum length, limit. AI down: keyword suggestions. Larger bundle: load highlighting only where used |

**Testing and acceptance**

- [ ] Filters and sorts combine with paging and correct totals
- [ ] Searching "JS" still finds matching questions
- [ ] Suggestions appear before posting and never block it
- [ ] Preview matches the published post; raw HTML and script links do nothing
- [ ] Only Instructor and Admin can change categories and tags

**Roles and permissions (from the roadmap)**

Members learn and help, Instructors organise course content, Moderators keep discussions safe, and Admins run the platform. This table is *Proposed*; the Instructor column depends on decision D1.

| Permission | Member | Instructor | Moderator | Admin |
| --- | --- | --- | --- | --- |
| Ask, answer others' questions, comment, vote, report | Yes | Yes | Yes | Yes |
| Answer own question or vote on own post | No | No | No | No |
| Edit and delete own posts (D5 applies) | Yes | Yes | Yes | Yes |
| Accept an answer on own question | Yes | Yes | Yes | Yes |
| Own private documents and conversations | Yes | Yes | Yes | Yes |
| Anyone else's private documents | No | No | No | No |
| Help assistant; create and follow own tickets | Yes | Yes | Yes | Yes |
| Manage categories and tags | No | Yes | No | Yes |
| Lock and unlock discussions | No | Yes | Yes | Yes |
| Review reports; remove and restore content | No | No | Yes | Yes |
| Rewrite someone else's post | No | No | No | No |
| View moderation log | No | No | Yes | Yes |
| Manage users, roles and suspensions | No | No | No | Yes |
| View full audit log and dashboard | No | No | No | Yes |
| Manage help documents and all tickets | No | No | No | Yes |

**Enforcement rules.** One permission map and a `requirePermission` middleware decide role rights. Ownership stays inside the SQL query. Role and status are read from the database on each request. Hidden buttons in the front end are convenience only. Private records return 404 to others; visible forum posts return 403 for a forbidden action. The first Admin is created by a local script, never by a public endpoint, and the last Admin cannot be demoted or suspended.

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 7: Moderation and administration (High)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 7: Moderation and administration (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 7: Moderation and administration** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

None new for this stage.

**Packages needing approval before installation:** none planned.

**Constraints verified after the roadmap was approved:** No window functions or common table expressions; aggregate with grouped queries. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Relevant findings from the roadmap** (line numbers as found before Stage 0; re-check them)

| Finding | Evidence | Effect |
| --- | --- | --- |
| Deleting a user cascades to their questions, which cascades to other people's answers | `db/schema.sql:41,80-81` | Suspend users; never hard-delete them |

**Approved plan and acceptance criteria**

Objective: let staff handle problems, with every action authorised and traceable.

| Item | Plan |
| --- | --- |
| Features | Reports and review queue, removal and restore, locking (E2); audit views (E3); user management (E1); dashboard (E4) |
| Backend | Report posts and comments; resolve queue; staff removal reuses soft delete; locking blocks new answers, comments, votes and author edits; suspension; audit entry written in the same transaction; aggregate counts and daily AI usage |
| Frontend | Report dialog; moderation queue; user list, audit and dashboard pages; locked and removed notices |
| Database | Proposed `reports` (one per person per item) and `ai_usage_daily`; add `questions.locked_at`, `locked_by`; indexes on `audit_log` |
| API and services | *Proposed:* `POST /api/reports`; `GET /api/moderation/reports`; `PATCH /api/moderation/reports/:reportId`; `POST /api/moderation/:type/:id/remove` and `/restore`; `PUT` and `DELETE /api/questions/:questionHash/lock`; `GET /api/admin/users`; `PATCH /api/admin/users/:userId/status`; `GET /api/admin/audit-log`; `GET /api/admin/stats` |
| Roles | As in the permission table; staff cannot resolve reports about themselves |
| Depends on | Stages 2, 4, 5 |
| Packages and services | None; simple CSS figures instead of a chart library |
| Risks and solutions | Deleting users destroys others' answers: suspend only. Report targets span tables: validate type and id in one service. Log tampering: no edit or delete route. Privacy: dashboard shows counts, never private documents. Report flooding: rate limit |

**Testing and acceptance**

- [ ] Members receive 403 on every staff route; each staff role gets only its rights
- [ ] Each action creates exactly one audit entry, or the action fails
- [ ] Locked discussions reject changes on the server
- [ ] Suspended users are blocked immediately
- [ ] Dashboard figures match prepared test data

**Roles and permissions (from the roadmap)**

Members learn and help, Instructors organise course content, Moderators keep discussions safe, and Admins run the platform. This table is *Proposed*; the Instructor column depends on decision D1.

| Permission | Member | Instructor | Moderator | Admin |
| --- | --- | --- | --- | --- |
| Ask, answer others' questions, comment, vote, report | Yes | Yes | Yes | Yes |
| Answer own question or vote on own post | No | No | No | No |
| Edit and delete own posts (D5 applies) | Yes | Yes | Yes | Yes |
| Accept an answer on own question | Yes | Yes | Yes | Yes |
| Own private documents and conversations | Yes | Yes | Yes | Yes |
| Anyone else's private documents | No | No | No | No |
| Help assistant; create and follow own tickets | Yes | Yes | Yes | Yes |
| Manage categories and tags | No | Yes | No | Yes |
| Lock and unlock discussions | No | Yes | Yes | Yes |
| Review reports; remove and restore content | No | No | Yes | Yes |
| Rewrite someone else's post | No | No | No | No |
| View moderation log | No | No | Yes | Yes |
| Manage users, roles and suspensions | No | No | No | Yes |
| View full audit log and dashboard | No | No | No | Yes |
| Manage help documents and all tickets | No | No | No | Yes |

**Enforcement rules.** One permission map and a `requirePermission` middleware decide role rights. Ownership stays inside the SQL query. Role and status are read from the database on each request. Hidden buttons in the front end are convenience only. Private records return 404 to others; visible forum posts return 403 for a forbidden action. The first Admin is created by a local script, never by a public endpoint, and the last Admin cannot be demoted or suspended.

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 8: Notifications (Medium)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 8: Notifications (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 8: Notifications** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

None new for this stage.

**Packages needing approval before installation:** none planned.

**Constraints verified after the roadmap was approved:** Reuse the Stage 3 job queue within the 5.7 limits. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Approved plan and acceptance criteria**

Objective: tell people when something that concerns them happens, without flooding them.

| Item | Plan |
| --- | --- |
| Features | In-app notifications (C1); email notifications (C6); read state and preferences |
| Backend | One notification service for new answer, comment, accepted answer, content removed or restored, and role or status change; email through the job queue; security email cannot be turned off |
| Frontend | Bell with unread count; list, mark read, delete; preference settings; periodic refresh that pauses in hidden tabs |
| Database | Proposed `notifications` (unique event key) and `notification_preferences` |
| API and services | *Proposed:* `GET /api/notifications`, `/unread-count`, `/preferences`; `PUT /api/notifications/preferences`; `PATCH /api/notifications/:notificationId/read`; `POST /api/notifications/read-all`; `DELETE /api/notifications/:notificationId` |
| Roles | Own notifications only; others return 404 |
| Depends on | Stages 3, 5, 7 |
| Packages and services | Brevo, already set up |
| Risks and solutions | Daily email cap: activity email off by default, account mail first, add a digest if needed. Refresh load: indexed count query. Failed notification breaks posting: queue it after the main action. Sensitive text in mail: title and link only |

**Testing and acceptance**

- [ ] Each event creates one notification and none for your own action
- [ ] Another user's notification cannot be read or changed
- [ ] Email follows preferences; security mail is always sent
- [ ] Posting succeeds when email is unavailable
- [ ] Links to removed content show a clear message

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 9: Platform help assistant and tickets (High)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 9: Platform help assistant and tickets (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 9: Platform help assistant and tickets** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D7 | Who writes and approves help documents? | Markdown files in the repository, drafted with you, approved by an admin | Stage 9 |
| D8 | May signed-out people open tickets? | No; sign-in required (password recovery covers lock-outs) | Stage 9 |

**Packages needing approval before installation:** none planned.

**Constraints verified after the roadmap was approved:** `max_allowed_packet` is 1 MB: batch vector inserts. State `utf8mb4` on new tables. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Approved plan and acceptance criteria**

Objective: answer "how do I use the forum?" from approved documents, and hand unresolved issues to admins.

| Item | Plan |
| --- | --- |
| Features | Approved help knowledge base; AI answers; ticket fallback, history and status; admin ticket management (M1) |
| Backend | New `api/support/` module with its own tables and queries. Reuse only the text chunking, embedding and ranking functions, with a new instruction. Answer only from approved articles. Treat low similarity, "not found" or a missing valid citation as unresolved. Tickets work even when Gemini is down. Statuses: open, in progress, waiting for user, resolved, closed |
| Frontend | Help page with cited articles and "create ticket" (user reviews the text before sending); my tickets and replies; admin ticket and article pages |
| Database | Proposed `support_articles`, `support_article_chunks` (with embedding and model name), `support_tickets`, `support_ticket_messages`. The private `documents` tables are untouched |
| API and services | *Proposed:* `POST /api/support/ask`; `GET /api/support/articles` and `/:slug`; `POST` and `GET /api/support/tickets`; `GET /api/support/tickets/:ticketId`; `POST .../messages`; `GET /api/admin/support/tickets`; `PATCH /api/admin/support/tickets/:ticketId`; `POST /api/admin/support/articles/ingest`; `PATCH /api/admin/support/articles/:articleId` |
| Roles | Signed-in users see only their tickets; Admin manages tickets and approves articles |
| Depends on | Stages 1, 2, 3, 8; decisions D7, D8 |
| Packages and services | Existing Gemini and Brevo; no new package. You supply or approve the help content |
| Risks and solutions | Invented answers: citation required, refusal tests. Private data mixing: separate module, no document imports, leak test. Outdated help: version and approval. Secrets typed into tickets: warning; ticket text is never sent to Gemini. Quota: rate limit |

**Testing and acceptance**

- [ ] An agreed set of about 30 questions: supported ones cite the right article; unsupported and off-topic ones offer a ticket
- [ ] A marker phrase placed in a private PDF never appears in help answers
- [ ] Only approved articles are used
- [ ] Tickets can be created with Gemini unavailable
- [ ] Another member's ticket returns 404; status changes notify the owner
- [ ] Instructions hidden in a question do not change the rules

**Roles and permissions (from the roadmap)**

Members learn and help, Instructors organise course content, Moderators keep discussions safe, and Admins run the platform. This table is *Proposed*; the Instructor column depends on decision D1.

| Permission | Member | Instructor | Moderator | Admin |
| --- | --- | --- | --- | --- |
| Ask, answer others' questions, comment, vote, report | Yes | Yes | Yes | Yes |
| Answer own question or vote on own post | No | No | No | No |
| Edit and delete own posts (D5 applies) | Yes | Yes | Yes | Yes |
| Accept an answer on own question | Yes | Yes | Yes | Yes |
| Own private documents and conversations | Yes | Yes | Yes | Yes |
| Anyone else's private documents | No | No | No | No |
| Help assistant; create and follow own tickets | Yes | Yes | Yes | Yes |
| Manage categories and tags | No | Yes | No | Yes |
| Lock and unlock discussions | No | Yes | Yes | Yes |
| Review reports; remove and restore content | No | No | Yes | Yes |
| Rewrite someone else's post | No | No | No | No |
| View moderation log | No | No | Yes | Yes |
| Manage users, roles and suspensions | No | No | No | Yes |
| View full audit log and dashboard | No | No | No | Yes |
| Manage help documents and all tickets | No | No | No | Yes |

**Enforcement rules.** One permission map and a `requirePermission` middleware decide role rights. Ownership stays inside the SQL query. Role and status are read from the database on each request. Hidden buttons in the front end are convenience only. Private records return 404 to others; visible forum posts return 403 for a forbidden action. The first Admin is created by a local script, never by a public endpoint, and the last Admin cannot be demoted or suspended.

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 10: RAG citations, processing and documents (High)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 10: RAG citations, processing and documents (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 10: RAG citations, processing and documents** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

| ID | Question | Recommended default | Needed by |
| --- | --- | --- | --- |
| D6 | Process PDFs in the background? | Keep today's behaviour as the default; background mode behind a setting | Stage 10 |

**Packages needing approval before installation:** none planned.

**Constraints verified after the roadmap was approved:** `max_allowed_packet` is 1 MB. Compare JSON data by value, not `CHECKSUM TABLE`. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Relevant findings from the roadmap** (line numbers as found before Stage 0; re-check them)

| Finding | Evidence | Effect |
| --- | --- | --- |
| A failed upload's PDF is deleted | `rag.service.js:511` | Retry is impossible until the file is kept |
| The cited excerpt is already known on the server but not returned | `rag.service.js:828-842` | Passage viewing is a small change |

**Approved plan and acceptance criteria**

Objective: make answers checkable and uploads recoverable, with a quality baseline recorded first.

| Item | Plan |
| --- | --- |
| Features | Evaluation set (R5, first part); passage view and page-exact citations (R1); status, retry and background processing (R3); document management (R6) |
| Backend | Repeatable test with fixed PDFs and questions; return the cited excerpt; chunk within page boundaries for new and reprocessed files; keep the PDF after failure; retry; recover stale "processing" rows; optional background mode through the job queue; rename |
| Frontend | Passage panel beside citations; retry button; live status; rename; "used of 20" count |
| Database | Add `documents.page_count`, `processing_attempts`, `processed_at`; record the embedding model with each vector |
| API and services | Add `excerpt` to `POST .../query` citations (`snake_case`, nothing removed). *Proposed:* `POST /api/rag/documents/:documentId/retry`; `PATCH /api/rag/documents/:documentId` |
| Roles | Owner only, including against staff |
| Depends on | Stages 0, 1, 3; decision D6 |
| Packages and services | None. Highlighting inside the PDF would need `pdfjs-dist` and is not planned |
| Risks and solutions | Background mode conflicts with `create-document.md` and upload tests: off by default. Kept files use disk: delete with the document and count toward the limit. Old failed documents have no file: ask for re-upload. Reprocessing changes chunk ids: store excerpts, not only ids |

**Testing and acceptance**

- [ ] Baseline retrieval and citation scores recorded before any chunking change
- [ ] Each new citation shows its exact passage and page
- [ ] A failed document retries without a new upload
- [ ] Stopping the server mid-processing leaves a recoverable document
- [ ] Existing documents work unchanged; ownership tests pass
- [ ] Evaluation score after the change is not lower than the baseline

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 11: RAG conversations and multi-document retrieval (High)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 11: RAG conversations and multi-document retrieval (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 11: RAG conversations and multi-document retrieval** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

None new for this stage.

Agree the retrieval quality target before building.

**Packages needing approval before installation:** none planned.

**Constraints verified after the roadmap was approved:** No `DISTANCE()` in 5.7: scoring stays in Node. `max_allowed_packet` is 1 MB. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Approved plan and acceptance criteria**

Objective: let learners study across several of their documents and ask follow-ups.

| Item | Plan |
| --- | --- |
| Features | Better retrieval (R5); questions across selected documents (R4); saved conversations and follow-ups (R2), in that order |
| Backend | Trial keyword plus vector ranking and keep it only if scores improve; compact vector storage and caching; check ownership of every selected document; rewrite a follow-up into a standalone question; cap history and document count |
| Frontend | Document selection; conversation list and thread; citations name their document |
| Database | Proposed `rag_conversations`, `rag_conversation_documents`, `rag_messages` (with citation excerpts); full-text index on chunk text; added binary embedding column, filled by a repeatable job |
| API and services | *Proposed:* `POST /api/rag/query`; `GET` and `POST /api/rag/conversations`; `GET` and `DELETE /api/rag/conversations/:conversationId`; `POST .../messages`. Existing single-document routes stay |
| Roles | Owner only |
| Depends on | Stage 10 |
| Packages and services | None; Gemini usage rises (one extra call per follow-up) |
| Risks and solutions | Memory: all vectors are scored in Node ([Community MySQL lacks ](https://dev.mysql.com/doc/refman/9.4/en/vector-functions.html)[`DISTANCE()`](https://dev.mysql.com/doc/refman/9.4/en/vector-functions.html)); estimated 15 KB per stored vector means about 75 MB for five full documents, so use binary form (about 3 KB), caps and cache. History carries injected text: treat as untrusted. Embedding model has an [earliest shutdown of May 2028](https://ai.google.dev/gemini-api/docs/deprecations): stored model name allows re-embedding |

**Testing and acceptance**

- [ ] Retrieval scores meet the agreed target against the Stage 10 baseline
- [ ] One foreign document in a selection rejects the whole request with 404
- [ ] Follow-ups resolve correctly and still cite sources
- [ ] Deleting a document removes its stored excerpts from conversations
- [ ] Response time and memory measured at the maximum selection

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

### Stage 12: Accessibility, performance and release check (Medium)

**Status: NOT APPROVED / NOT ISSUED.** Not started; no implementation record.

#### DRAFT PROMPT for Stage 12: Accessibility, performance and release check (NOT APPROVED / NOT ISSUED)

*Do not execute this draft. It applies only after the user issues or approves it.*

Start **Stage 12: Accessibility, performance and release check** only.

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` and verify the project folder, branch `feature/evangadi-additional-features`, current commit, working tree and test baseline. Confirm every stage listed under "Depends on" is approved and committed. Stop and report any mismatch.
2. Before changing anything, explain the decisions below and wait for confirmation.
3. Name any package to be installed and wait for approval.
4. Implement only the approved plan below. Items marked *Proposed* do not exist yet. Do not start the next stage.
5. Preserve existing functionality and data. No unapproved packages or features. Never print or commit secrets.
6. For database changes: show the plan, add numbered migrations, back up, test on a copy; never migrate the original database without explicit approval.
7. Meet the stage acceptance criteria and the "Done means" checklist below.
8. Report changed files, exact test, lint, build and CI results, migration verification, `git diff --check`, a change summary and unverified items. Update this tracker, including the exact prompt used and the next stage's prompt.
9. Do not commit until approved; do not push or merge without explicit approval. Stop.

**Decisions to confirm first** (recorded answers in section 4 take precedence)

None new for this stage.

**Packages needing approval before installation:** `@playwright/test` (optional).

**Constraints verified after the roadmap was approved:** Keep CI on MySQL 5.7 unless an upgrade is approved. The original database does not yet have even the baseline migrations. Code that needs a new column or table fails against it until it is migrated: back it up, rehearse on a copy, then ask for explicit approval before migrating it.

**Approved plan and acceptance criteria**

Objective: verify the whole product and prepare it for later transfer.

| Item | Plan |
| --- | --- |
| Features | Accessibility (U4); consistent states; performance; handover notes |
| Backend | Review slow queries; API and setup documentation |
| Frontend | Keyboard, screen-reader, contrast and narrow-screen audit; shared loading, error, empty and retry components; load pages on demand; error boundary; draw avatars locally instead of sending names to `ui-avatars.com` |
| Database | Indexes only where measurements justify them |
| API and services | No new routes |
| Roles | Full permission test pass |
| Depends on | All stages you have chosen to include |
| Packages and services | Optional `@playwright/test` for browser tests |
| Risks and solutions | Problems found late: every stage already checks its own screens. Scope growth: fix defects only. Differences in the group project: transfer one feature at a time, compare before copying |

**Testing and acceptance**

- [ ] Browser tests cover sign-up to answer, moderation, a help ticket and cited document answers
- [ ] Main pages pass a written WCAG 2.2 AA checklist with no serious failures
- [ ] First-load JavaScript is smaller than the 700.66 kB baseline
- [ ] Fresh setup from the README works, including all migrations
- [ ] Handover lists migrations, settings names, packages and tests per feature

**Rules for every stage**

| Area | Rule |
| --- | --- |
| Structure | Backend `api/<feature>/` with routes, controller, service, validations; matching front-end service, components and page |
| Compatibility | Existing endpoints, response envelopes and RAG `snake_case` stay; add fields rather than rename; intentional changes are listed |
| New endpoints | Everything marked *Proposed* below does not exist yet |
| Migrations | Additive, numbered files; one schema change per file; safe to re-run; recorded only after success; backup first. MySQL commits table changes immediately, so a failed step cannot be rolled back ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/implicit-commit.html)) |
| Constraints | A column cannot have both a `CHECK` and a foreign-key delete or update action ([MySQL](https://dev.mysql.com/doc/refman/9.4/en/create-table-check-constraints.html)) |
| Secrets | Keys only in `.env`; names added to `.env.example`; nothing secret printed or committed |
| Visibility | Deleted or hidden content is excluded from lists, detail, counts and vector search |
| Screens | New screens include loading, empty, error and retry states, keyboard use and a narrow-screen check |

**Done means, for every stage** (the roadmap's starting baseline of 137 has since grown: use the latest counts recorded in this tracker)

- [ ] All earlier tests pass (starting baseline: 137), plus the new ones; any changed test is explained
- [ ] From Stage 0 on: lint has no errors and front-end tests pass
- [ ] Front-end build passes and the server starts
- [ ] Both Postman collections pass against a disposable database, updated where the stage changes a contract
- [ ] Manual check of register, log in, ask, answer, and PDF upload, search and cited answer
- [ ] Migration run on a copy of real data, if the stage has one
- [ ] README and `.env.example` updated

## 9. History log

Append new entries at the end. Do not edit earlier ones.

| Date | Entry |
| --- | --- |
| 2026-11-30 | Assessment report delivered ([document](https://claude.ai/artifact/Rys4eN619c1SPP2nepatA6)) |
| 2026-11-30 | Roadmap delivered ([document](https://claude.ai/artifact/E7XcRFzLKnhfSVgoRpFzbd)); decisions confirmed |
| 2026-11-30 | Branch `feature/evangadi-additional-features` created from `c8b977a` |
| 2026-11-30 | Stage 0 approved and started; schema comparison reviewed; app database found to be MySQL 5.7.24 |
| 2026-11-30 | Stage 0 implemented and locally verified; not committed |
| 2026-11-30 | Tracker created; Stage 0 results re-run and recorded; awaiting review and commit approval |
| 2026-12-01 | Tracker verified against the repository and databases; all local checks re-run with unchanged results |
| 2026-12-01 | Correction: the rehearsal comparison covers 141 rows, not 142 as first reported |
| 2026-12-01 | Correction: the "standing approval conditions" in section 3 were summarised although labelled as the user's words; replaced with exact quotations |
| 2026-12-01 | Correction: the first results table was headed as re-run at 23:53, but server start and `git diff --check` had not been re-run then; both re-run at 00:06 |
| 2026-12-01 | Correction: the OneDrive redirection applies to the Windows `Documents` folder, not a project folder |
| 2026-12-01 | Stage 1–12 prompts completed and marked NOT APPROVED / NOT ISSUED; `CLAUDE.md` created. No application code changed; nothing committed |
| 2026-12-01 | User reported the Stage 0 browser checks complete and approved the two local commits only |
| 2026-12-01 | Pre-commit review: no secrets, `.env` files, uploads or database data; all local checks re-run with unchanged results |
| 2026-12-01 | Observation: the reported question, answer and PDF steps left no trace in this project's databases or uploads folder (section 6) |
| 2026-12-01 | Stage 0 committed locally as `f3e05713b99b1c24d472d6d3f49e5878a86bf7c4` |
| 2026-12-01 | Tracker updated, to be committed as `docs: add implementation tracker` |
| 2026-12-01 | Stage 1 approved with D3 confirmed; packages approved; migrations 008 and 009 approved for the test databases only |
| 2026-12-01 | Stage 1 implemented; migrations rehearsed on the copy and test databases; original database not migrated |
| 2026-12-01 | All local checks re-run at 01:00: 206 backend, 7 database, 42 front-end tests, lint and build passed. Browser, Postman and CI not verified |
| 2026-12-01 | Tracker updated for Stage 1; nothing committed or pushed; awaiting review |
| 2026-12-01 | Stage 1 browser checks reported complete by the user; read-only checks found a document added to the original database by a backend outside this project, and no matching activity in the copy (section 5). Stage 1 browser checks recorded as unconfirmed |
| 2026-12-01 | Stage 1 re-verified (backend 206, database 7, front end 42, lint, build, `git diff --check`, secret scan) and committed locally with the user's approval |
| 2026-12-01 | Stage 2 decisions D1 and D2 and defaults approved; Stage 2 implementation authorised after the Stage 1 commit |
| 2026-12-01 | Stage 1 committed locally as `c2381a4de61e47aac91e0a2eed39f7943f12cae4` (61 files); original database confirmed untouched by that commit |
| 2026-12-01 | Read-only investigation of document 21: its PDF is in a folder outside this project, so another backend wrote it; the browser-check commands were pasted with trailing backticks and most likely never set the variables (section 5) |
| 2026-12-01 | Stage 2 started; migrations 010 to 013 applied to `_test` and `_copy_test` only (all 21 copy users became active members); original not touched |
| 2026-12-01 | Stage 2 implemented; checks re-run at 13:31: backend 255, database 22, front end 89 tests, lint, build; 22 of 22 deliberate breakages caught; 28 of 28 live-server checks; reverse and re-apply of 010 to 013 rehearsed on `_test` |
| 2026-12-01 | Tracker updated for Stage 2; nothing committed or pushed; awaiting review |
| 2026-12-21 | The user asked to commit and push to GitHub with no Claude co-author and with their name (Prompt 2.3) |
| 2026-12-21 | All checks re-run before the commit: backend 255, database 22, front end 89 tests, lint, build, `git diff --check`; nothing in the project had changed since 2026-12-01 |
| 2026-12-21 | The three unpushed local commits carried a "Co-Authored-By" line, so they were rebuilt without it (same files, authors and dates; messages differ only by that line). Old to new: `f3e05713b99b1c24d472d6d3f49e5878a86bf7c4` to `62295e512fc8e61066e96a83b0606bae4ffe274e` (Stage 0); `bf560330d900e04a3126de8e5865ef0ee6f6c2e9` to `bbd149affad2b29b5bfa4d5b2951a134cdcc0eb4` (tracker); `c2381a4de61e47aac91e0a2eed39f7943f12cae4` to `f0b7f1493c5537b7daa6214023764d21ae00b55c` (Stage 1). The earlier rows of this log keep the old hashes. A local backup reference `refs/backup/before-coauthor-removal` still holds the old tip; it is not a branch and is not pushed |
| 2026-12-21 | Stage 2 committed with the user as author and no co-author line; the branch was pushed to `origin/feature/evangadi-additional-features` (hash and CI result recorded at the next update) |
| 2026-12-21 | The branch was pushed to `origin/feature/evangadi-additional-features` at `841fc2779cab87e2a73a452077418661fdfe1bc4` (the Stage 2 commit, with the user as author and no co-author line); the remote branch equals the local one; `main` on GitHub was not touched |
| 2026-12-21 | First GitHub Actions run, on `841fc27`: passed (both jobs). The Stage 0 and Stage 1 CI items are closed by it. A harmless submodule warning from elsewhere in the repository is recorded in section 5 |
