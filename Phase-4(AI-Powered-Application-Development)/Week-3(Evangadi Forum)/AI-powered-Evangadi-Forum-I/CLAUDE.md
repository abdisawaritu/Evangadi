# Evangadi Forum (individual project)

This folder is the individual project `AI-powered-Evangadi-Forum-I`. Never inspect or change the group project.

## Start of every session (also after context compaction)

1. Read `docs/EVANGADI_IMPLEMENTATION_TRACKER.md` before planning or changing anything. It is the single source of truth. It is long, so read it in parts: sections 1–6 in full, then the current stage in section 8.
2. Verify the actual state: project folder, branch, current commit, `git status`, and the relevant tests. If it differs from the tracker, report the difference before changing anything.
3. Follow the tracker's standing instructions. Stage prompts marked **NOT APPROVED / NOT ISSUED** are drafts: do not execute them.

## After each approved stage

Update the tracker: status, created and changed files, dependencies, migrations, exact test, lint, build and CI results, remaining issues and manual checks, the exact prompt used, and the next stage's draft prompt. Add to the history; never overwrite it. Never record unverified work as done.

## Always

- Work on `feature/evangadi-additional-features`, never directly on `main`.
- Start a stage only after the user approves it; commit only after approval. Never push, merge or delete branches without explicit approval.
- No new packages or unapproved features. Never print or commit secrets.
- Never migrate the original database without explicit approval. Never run `backend/db/schema.sql` on data you want to keep.
