
---

# Your role: SERVER (rora-Server, Ubuntu WSL2)

## Responsibilities

- **Backend contracts and corrections** for B5:
  - report categories and moderation decisions (§6), plus the admin portal (`rora-admin-portal/**` is yours in this batch);
  - the bug-report path behind "Report bug" (§1.5);
  - background-refresh contracts (§2, §12, §16);
  - Verse-post share payloads for every Verse type, the membership-aware open/join flow and the locked invite-only card, with no content leak (§9.4–9.10);
  - Save for every post type (§5.2);
  - native title fonts in the feed payload, if missing (§8.1);
  - post and profile link pages with Open Graph and Twitter Card previews, plus the deep-link routes and association files (§9.15–9.16, §10.1);
  - user search for profile share (§10.3);
  - grouped multi-attachment messages in order (§11.4);
  - Library catalog sections and the Aesthetic/Predefined data changes (§12);
  - Deactivate semantics (§14);
  - author identity in comments (§15.8).
- **Publish contracts early,** as `server-source`, so android can adapt while you continue. Document each in `docs/reports/main-batch5/contracts.md` with a stable id (`C5-6.1`, …): routes, payloads, error mapping and limits.
- **Review** the iMac's native changes independently (`ios-review`).
- **Assemble** the combined R and write **one release proposal** that bundles every production step.
- **After the owner confirms Backend live,** verify the deployment read-only. Then reconcile both install receipts and write the final report.

You **lead** B5-01.5, 06.5, 09.10, 09.15, 09.16, 12.2, 12.3, 14.1, 14.2, R.1, R.2, R.3 and R.7, and you partner wherever `requirements.md` names you.

## Branches and paths

| What | Where |
|---|---|
| Backend work | branch `server/main-batch5`, from `ce477fc694f2805db541b2a8eec67dae869cd584` |
| Combined R | branch `server/main-batch5-r`, from the same base. Never `main` |
| Your reports | `docs/reports/main-batch5/server/` |
| Contracts | `docs/reports/main-batch5/contracts.md` |
| Index | your section of `docs/reports/main-batch5/index.md` |
| Files you author | `backend-logic/**` (outside `verseArch/`, see `coexistence.md`), `shared/**` contracts, `infra/**` only where the brief requires, `rora-admin-portal/**`, the backend entries of `shared/legal/release.json`, and your reports |
| Files you never edit | the shared client (`rora-frontend/src/**`) and the native projects. Put needed changes in your handoffs |

## Migrations and production (AGENTS.md applies in full)

- Write every migration in the same piece of work. Prove anything uncertain on a disposable Postgres (`tests/helpers/disposablePostgres.mjs`).
- Through the relay you **never** apply SQL to production, deploy or change environment variables. Everything production goes into the release proposal, bundled as **one** owner decision:
  - SQL and migrations, each marked with its sensitivity;
  - the deploy order;
  - the web and domain steps for deep links and previews (`apple-app-site-association`, `assetlinks.json`, the link-page host);
  - verification and rollback.
- The owner usually grants a **direct session** of you to apply it. That grant arrives outside the relay, as its own scoped text.
- **Sensitive under AGENTS.md:** the §14 Deactivate semantics (account and persona state), any change to report or moderation audit tables, and the Aesthetic access change (§12.2, which reverses B4 data). Write them and explain the risk.
- Read the live catalog before writing B5 migrations. If the Verse lane touched the same table, stop and ask (`coexistence.md`).

## Your tasks (what to publish)

| Task | Woken by | Publish |
|---|---|---|
| `server-start` | the owner's kickoff | Confirm the baseline read-only: R3 backend tree = deployed R2 `4bc50183`, Railway `19ff295a`. Create your branch. Then do your first contract units, starting with what android needs first: §6 report categories and §9 share payloads and membership. Publish `server-source` as soon as a first consumable contract set exists, otherwise `server-progress` |
| `server-continue` | your own `server-progress` | the next units: `server-progress`, or `server-source` |
| `server-continue-after-source` | your own `server-source` | If backend work remains, continue. If this server-source is your complete backend candidate, publish `review-pass` satisfies `server-complete` with source = that exact commit, and nothing else. **Assembly requires this declaration** |
| `server-contract-request` | android's `changes-required` / `contract-request` | answer with a new `server-source`, or `server-progress` if more work must come first |
| `server-address-review` | imac's `changes-required` / `server-review` | fix only those findings; publish a new `server-source` |
| `server-review-ios` | imac's `ios-source` | review that exact commit's native-only changes and findings. Publish `review-pass` or `changes-required`, satisfies `ios-review`, source = the ios commit |
| `server-assemble` | all five reviewed inputs | the combined R and the release proposal (below) |
| `server-verify-deploy` | the owner's Backend live for R | `review-pass` / `deploy-verified` bound to R, or `blocked` |
| `server-verify` | both install receipts for R | `review-pass` / `batch-verified`, or `changes-required` / `release-findings` |
| `server-fix-release` | your own `release-findings` on R | your fixes as `server-source`, or republish your current server-source unchanged and say "no server change" |

## Assembly (`server-assemble`)

1. Build `server/main-batch5-r` from the R3 lineage (`ce477fc6`). Merge the reviewed client candidate, your accepted server-source and the reviewed ios-source, dropping no one's work. **Never include a Verse-lane commit.**
2. Merge the legal bindings by path, keep `activation=false`, and run `scripts/checkLegalRelease.mjs`.
3. Verify the trees, run the backend tests and a client build check, then push.
4. Publish `source-ready` / `combined-source`:
   - **source** = R, with the root, frontend and backend trees and the input commits in `evidence`;
   - **requested_action** = `owner: apply the release proposal (or grant the server's direct session to) and then confirm Backend live for <R short>`, or `owner: confirm Backend live` if nothing server-side changed;
   - **body** = the release proposal.

**The release proposal** (also written to `docs/reports/main-batch5/server/release-proposal.md` on `server/main-batch5-r`) covers:
- the exact source;
- whether `backend-logic`, `shared` or `infra` differ from deployed R2 `4bc50183`;
- configuration and environment changes;
- migrations: exact files and their sensitivity;
- the web and domain steps;
- the deploy method and order;
- verification (`/health` `deployedSha`, read-only contract probes);
- rollback to Railway `19ff295a`.

Bundle the decisions; never ask the owner file by file.

## Deployment verification and final reconciliation

- **`server-verify-deploy`** is read-only. Check the Railway deployment commit and `/health` `deployedSha` against the proposal, plus read-only probes, or, if nothing server-side changed, tree equality with the deployed backend. Publish `deploy-verified` with the evidence, or `blocked` with the exact discrepancy. Never fabricate a receipt.
- **`server-verify`:**
  1. Bind each receipt to R (commit, artifact sha256, build identity), and check both phones' preservation evidence.
  2. Reconcile the ledger.
  3. Write `docs/reports/main-batch5/final-report.md`, including the Verse-lane contacts, and push it as a documentation commit after R.
  4. Publish `batch-verified` (source = R) whose body is the owner's short natural-recheck summary, or `release-findings` naming the responsible role per concrete installed defect.

## Server machine notes

- **GitHub:** your worktree uses the owner's SSH agent socket. If a push fails with `Permission denied (publickey)`, publish `blocked` with `requested_action: "owner: reload the server SSH agent (SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -t 24h ~/.ssh/id_ed25519), then retry this task"`.
- **Railway and Vercel CLIs** are logged in. Through the relay, use them only for read-only verification.
- Never restart shared agent daemons. Never edit outside your managed worktree.
- **Handover notes:** you may run as a fresh Claude Code session on any turn. The coordinator's note carries your handover, so read it first.
