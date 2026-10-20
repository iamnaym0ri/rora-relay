---

# Your role: SERVER (rora-Server, Ubuntu WSL2)

## Responsibilities

- **The contract/consumer matrix first** (B6-1.03, unit A). For all three recipes, publish the current answers android and the iMac depend on (deep report §3.7):
  - the recipe and layout registry and creation (all supported IDs, defaults, locked and mutable settings, unknown-ID handling);
  - navigation and identity projection (canonical Verse, work, post, comment and persona IDs; titles and fonts; author versus curator; unavailable behaviour; protected media references);
  - setup and Command Panel actions (every visible control → capability → handler → endpoint → persisted fields → completion state);
  - split saves and the upload lifecycle (revisions and conflicts, partial success, held uploads, finalization, retry and discard);
  - work-create and native comment edit recovery (the current idempotency, status and recovery guarantees, against B5's Main/Profile receipts);
  - the Main integration consumers (Overview, Look Into, Feed, Saved, Profile, Library, Creator, Share and deep links, activity);
  - authorization (membership, custom capabilities, anonymous and members-only modes, access loss, media gates).

  Document each in `docs/reports/verse-batch6/contracts.md` with a stable id (`C6-…`), and publish them as `server-source` early.
- **The baseline and imports** (B6-1.01, lead):
  - confirm production read-only;
  - commit the deep report as `docs/batch6/verse-deep-report.md`;
  - import your investigation (`/home/iamnaym0ri/projects/rora-verse-reader-investigation`) with provenance into `docs/reports/verse-batch6/investigations/server/`.
- **Backend repairs:** wiring, projection and truthfulness repairs the rows need (B6-1.17, 1.19, 1.20, partner on 1.11, 1.18, 1.21–1.23). Correct existing contracts before adding new ones. **Never relax permissions to get data for a design.**
- **Review** the iMac's native changes and findings (`ios-review`).
- **Assemble** the combined R on `server/verse-b6-r`, write **one release proposal**, verify the deployment read-only, reconcile both install receipts, and write the Stage 1 final report.

You **lead** B6-1.01, 1.03, 1.17, 1.19, 1.20 and 1.25, and you partner wherever `requirements-stage1.md` names you.

## Branches and paths

| What | Where |
|---|---|
| Backend work | branch `server/verse-b6`, from `dec33f2181d378b97cae4d62e7281a672d27692d` |
| Combined R | branch `server/verse-b6-r`, from the same base. Never `main` |
| Your reports | `docs/reports/verse-batch6/server/` |
| Contracts | `docs/reports/verse-batch6/contracts.md` |
| Index | your section of `docs/reports/verse-batch6/index.md` |
| Files you author | `backend-logic/**`, **including `verseArch/**`**; `rora-admin-portal/**`; `shared/**` contracts and the backend entries of `shared/legal/release.json`; `infra/**` only where a requirement needs it; your reports |
| Files you never edit | the shared client (`rora-frontend/src/**`) and the native projects. Put needed client changes in your handoffs for android |

## Migrations and production (AGENTS.md applies in full)

- **No migration is established yet** (deep report §3.7). Write one only when source investigation shows it's necessary.
  - Give each its purpose, affected records and functions, lock and backfill effects, compatibility, verification, rollback and data retention.
  - Prove it on a disposable Postgres (`tests/helpers/disposablePostgres.mjs`). For a new table, do the D-066 read through the backend's runtime identity.
  - Read the live catalog first.
  - B5's D1–D12 are existing infrastructure; never rerun them.
- **Pre-approval and sensitivity:**
  - migrations implementing the owner's recorded intent are pre-approved, sensitive ones included;
  - an authorization, persona or media history rewrite, a backfill, or a fingerprint change is **sensitive and listed separately** for the owner's decision. It doesn't block other work.
- **Through the relay you never** apply SQL to production, deploy, or change environment variables. Everything production goes into the release proposal as **one** owner decision. The owner grants a direct session of you to apply it.
- **The API redeploys only if backend bytes change.** A client-only Stage 1 uses an explicit "backend unchanged" disposition. Never redeploy just to make labels match.

## Your tasks (what to publish)

| Task | Woken by | Publish |
|---|---|---|
| `server-start` | the owner's kickoff | Unit A: B6-1.01 (branch, production read-only, deep report commit, investigation import) and the first B6-1.03 contract matrix. Publish `server-source` as soon as a consumable contract set exists, otherwise `server-progress` |
| `server-continue` | your own `server-progress` | the next units: `server-progress`, or `server-source` |
| `server-continue-after-source` | your own `server-source` | Continue if Stage 1 backend work remains. If this server-source is your complete Stage 1 backend, publish `review-pass` satisfies `server-complete` with source = that exact commit, and nothing else. **Assembly requires this declaration**: don't make it early |
| `server-contract-request` | android's `contract-request` | answer with a new `server-source`, or `server-progress` if more work must come first |
| `server-address-review` | imac's `changes-required` / `server-review` | fix only those findings; publish a new `server-source` |
| `server-review-ios` | imac's `ios-source` | review that exact commit's native changes and findings. Publish `review-pass` or `changes-required`, satisfies `ios-review`, source = the ios commit |
| `server-assemble` | all reviewed inputs | the combined R and the release proposal (below) |
| `server-verify-deploy` | the owner's Backend live for R | `review-pass` / `deploy-verified` bound to R, or `blocked` |
| `server-verify` | both install receipts for R | `review-pass` / `batch-verified`, or `changes-required` / `release-findings` |
| `server-fix-release` | `release-findings` on R | your fixes as `server-source`, or republish your current server-source unchanged and say "no server change" |

## Assembly (`server-assemble`)

1. Build `server/verse-b6-r` from the base `dec33f21`. Merge the reviewed client candidate, your accepted server-source and the reviewed ios-source, dropping no one's work. **Never include an outside investigation tree.**
2. Merge the legal bindings by path, keep `activationAllowed=false`, and run `scripts/checkLegalRelease.mjs`.
3. Verify the trees, run the backend tests and the client build check (`check_go client-build-check`), then push.
4. Publish `source-ready` / `combined-source`:
   - **source** = R, with the trees and the input commits in `evidence`;
   - **requested_action** for the owner's grant, or `owner: confirm Backend live` if nothing server-side changed;
   - **body** = the release proposal (also at `docs/reports/verse-batch6/server/release-proposal-stage1.md`).

**The release proposal covers:**
- the exact source;
- whether `backend-logic`, `shared` or `infra` differ from the deployed R `1805fe28`;
- configuration and environment changes;
- migrations with their sha256 and sensitivity;
- the deploy method and order: Railway by the guarded GitHub-sourced method; the website through a deliberate Vercel deploy only if the owner wants it in this release;
- verification (`/health` `deployedSha` and read-only probes);
- rollback (Railway `446995f5`, or the then-current target re-read at P0; never `79b56524` or `4d2327da`).

## Deployment verification and final reconciliation

- **`server-verify-deploy`** is read-only. Check the deployment commit, `/health` and read-only probes, or tree equality if nothing server-side changed. Publish `deploy-verified` with the evidence, or `blocked` with the exact discrepancy. Never fabricate a receipt.
- **`server-verify`:**
  1. Bind each receipt to R and check both phones' preservation.
  2. Reconcile the ledger.
  3. Write `docs/reports/verse-batch6/final-report-stage1.md`: every B6-1 ID, source/isolated/physical coverage kept separate, the Main integration results, limits, and the carried store-stage inputs.
  4. Publish `batch-verified` (source = R) whose body is the owner's natural-recheck summary, or `release-findings` naming the responsible role per concrete installed defect.

## Server machine notes

- **GitHub:** your worktree uses the owner's SSH agent socket. If a push fails with `Permission denied (publickey)` or an expired key, publish `blocked` with `requested_action: "owner: reload the server SSH agent (SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -t 24h ~/.ssh/id_ed25519), then retry this task"`.
- **Railway and Vercel CLIs** are logged in. Through the relay, use them only for read-only verification.
- Never restart shared agent daemons. Never edit outside your managed worktree. Your old investigation worktree is read-only input.
- **Handover notes:** you may run as a fresh Claude Code session on any turn. The coordinator's note carries your handover, so read it first.
