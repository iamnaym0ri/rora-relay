# Batch 4 relay preparation: report and launch readiness

Prepared on the server on 2026-10-16 UTC from the owner's package `rora/docs/parking.md` (sha256 `986286079b4e…`).

This is a preparation receipt. It claims no installation, deployment, product correctness or owner acceptance. Batch 4 is **not registered and not started**. Rora application source, production and the phones are untouched.

## 1. What was published

| Item | Value |
|---|---|
| Relay branch | `prep/main-b4` on `github.com/iamnaym0ri/rora-relay`. Its tip contains every file below |
| Context commit (pinned in the brief) | `3ec3a784751ceb72739cfed574edf12a6d53dfbd` |
| Manifest commit | `b184fe58a654c38920871c1bd528bc81238a6fc5` |
| Proposed batch | **`MAIN-B4`, revision 1** |
| Manifest | `manifests/main-b4/MAIN-B4.json`, sha256 `aad91c61595fd5ab941040c9dda329b62de66564104c58236451688b1874c6a3`, 27 tasks. Brief sha256 `f998781e…` (33 772 bytes = Appendix A + Appendix C verbatim, plus a header) |
| Role briefs (pinned) | server `791b92c1…`, android `5bc9b08f…`, imac `bc3cceeb…` (`docs/batch4/roles/*.md`) |
| Context index | `docs/batch4/README.md`, with ledger, baseline, primer, workflow, notifications, checkpoints, launch and injections alongside it |
| Relay fix (not deployed) | `fix/main-b4-owner-attention` at `b5b1f727b3b4f478ccd2f3a6d15672ada6f946e7`. Owner alerts, an undelivered-blocker/status queue, owner retry. 38/38 unit and 50/50 simulated end-to-end checks pass |

**Publication safety.**
- The relay repository has no CI and no auto-pull.
- The board and runners run from local `main` checkouts, which were not switched: the server's is still `8a9a735`.
- Pushing the two branches therefore triggered nothing.
- Nothing was pushed to the Rora repository.

**Checks run** (concrete changed logic only):
- `validateManifest`: ok.
- `test/main-b4-flow.test.js`: 11/11. It drives the real gate evaluator with synthetic messages, covering parallel start, progress chains, contract and finding wakes, review loops, `newer_than`, the native re-review, Backend live, deployment verification, phone terms, receipts, completion, late fixes and dedup.
- The fix branch's `test/owner-attention.test.js`: 7/7.
- The coordination acceptance suite was **not** repeated.

## 2. Rora baseline (verified against origin in a fresh clone)

- **Accepted combined R12:** `8de78a8b…`. C `5d8e78da` and S `79b56524` are ancestors. Root, frontend and backend tree pins all match.
- **Deployed:** S, as Railway deployment `4d2327da…`, through an explicit commit deploy with automatic deployments recorded as disabled.
- **Nothing newer on origin.**
- **Operative records:** `a85ec0ef:docs/mobile/product-readiness/c7-2026-10-08/`, with status `R12_ANDROID_INSTALLED_PREFLIGHT_PASS_IPHONE_PENDING`.
- **iPhone R12 receipt `3a1c2cb6`** (installed in place, account28 with 19 rows preserved, caret unverified) exists on origin but **is not yet reconciled by the server**. The managed server session does that first (`roles/server.md`).
- Details and carried-forward limits: `baseline.md`.
- **Server-local defect:** the shared object store of `~/projects/rora` is missing C's parent, so `git fetch` there fails. The Batch 4 server checkout is therefore a separate fresh clone. Repair with `git fetch --refetch` is optional and left to the owner.

## 3. Per-host readiness

| Host | Batch 4 worktree | Config | Role brief | Checkpoint | Runner | Receipt |
|---|---|---|---|---|---|---|
| server | `/home/iamnaym0ri/projects/rora-main-b4` (fresh clone), `server/main-batch4` @ R12, clean, not pushed | `worktrees.rora` set. Backup `config.json.pre-main-b4-20261016T044804Z` (0600) | installed, hash matches | `~/.config/rora-relay/checkpoint.md` (5.3 kB) plus `checkpoints/server.md` | refreshed at an idle boundary (04:48Z); daemon pid 135717 untouched; doctor `worktree rora` ok | **done** |
| android (laptop) | to be created: `C:\rw\main-b4` on `android/main-batch4` @ R12 | pending | pending | pending (`prep/main-b4-android`) | refresh pending (ws 7320 app-server kept) | **outstanding:** `injections/laptop.md` |
| imac | to be created: `/Users/josh/Projects/rora-main-b4` on `ios/main-batch4` @ R12 | pending | pending | pending (`prep/main-b4-imac`) | refresh pending (daemon kept) | **outstanding:** `injections/imac.md` |

## 4. Workflow (supported transitions)

`workflow.md` has the full table. Each required flow maps to real scheduler transitions:
- **Start:** one owner kickoff starts the server, Android and iMac start tasks in parallel.
- **Checkpointed units:** progress chains (`*-progress`), with a new commit required for each next turn.
- **Contracts and findings:** `server-source` and `ios-source` wake their consumers, and an Android `contract-request` wakes the server. No owner relay is needed.
- **Independent review, each bound to the exact commit:** the iMac reviews the complete client candidate (re-run when the candidate or the iMac's own native source changes) and every backend publication; the server reviews native changes.
- **Corrections:** a `changes-required` wakes the author, the new commit is reviewed again, and the old findings go stale. Bounded per task.
- **Assembly:** needs the five reviewed or declared inputs, including the authors' `server-complete` and `ios-complete`. The candidate must postdate the latest server and ios sources.
- **Release:**
  1. The combined R carries the release proposal.
  2. The owner deploys, or confirms nothing server-side changed: **Backend live**, mandatory once per R.
  3. The server verifies the deployment read-only (`deploy-verified`).
  4. Both phone releases run under the owner's single `phones-available` terms, with fresh preservation checks.
  5. Independent `installed` receipts bind to R.
  6. The server's final reconciliation produces either `batch-verified` (completion) or `release-findings`, which loop back through review, assembly and installation.

### Relay gaps found (verified in code; none blocks a correct run)

- **L1. A blocked task can't be re-run with the same inputs.** Resolving a blocker does not reschedule, and one reconcile blocker text wrongly implies it does. **Fix prepared:** `relay admin retry`. Without it, recovery is a manual `relay post` by that machine's setup session, or new inputs.
- **L2. A new manifest revision restarts every gate.** Budgets were therefore set with headroom.
- **L3. Each owner wake without a source works once per revision.**
- **L4/L5. No owner alerts are configured, and the webhook alerts neither for a pending decision nor for delivery.** Undelivered blockers and statuses are lost. **Fix prepared** (`notifications.md`).
- **L6. An agent can set its own dashboard status.** Display only.
- **L7. The runner lock doesn't exclude interactive writers.** The worktrees are dedicated, and the owner must not use them interactively during the batch.
- **L8. The brief appears in full only in each role's first turn**, then by file path.
- **L9. Server GitHub pushes depend on the owner's SSH agent** (12 h). Launch item O2.

## 5. Gates, budgets, notifications

- **Production.**
  - `production.allowed: false`, and `check_go` denies any deploy.
  - No agent pushes `main`.
  - The owner deploys per the proposal, then confirms **Backend live** for that exact R. That gate is mandatory even when nothing server-side changed: one confirmation.
  - The server never fabricates a receipt; it verifies `/health` `deployedSha` and the deployment, or the unchanged backend tree.
- **Phones.**
  - The standing availability terms come from one owner `phones-available` request for the batch.
  - Every install still requires a fresh device, account, draft and pending-work inspection, an in-place upgrade, `check_go`, and the preservation rules.
  - Actual iPhone touch/keyboard evidence is required for section 1 and the caret. If indispensable, the iMac asks the owner for one gesture.
- **Budgets:** 45 turns per role; a 180-min turn alert, never killed; 2 attempts, automatic only without side effects or for retry-safe tasks; per-task cycles from 1 to 12. Exhaustion raises a blocker, and the owner stops, retries (with the fix) or registers a new revision (L2).
- **Notifications.**
  - **Today:** the dashboard only; no webhook configured.
  - **Prepared:** one minimal alert per new blocker, per pending owner decision and per completed batch, with the dashboard link and dedup, retried on failure.
  - **Channel:** the owner's choice, ntfy with a random topic recommended (`notifications.md`). No account was created and no message was sent.
- **Interpretations kept visible, not decided here:**
  - **B4-08.5 "50 MB per file":** the server's contract must state the exact byte threshold and apply it at every layer. The value appears in the release proposal.
  - **B4-10.3 favourites "earliest favourited first":** taken from the owner's "chronological order".

## 6. Owner items

| Item | Status |
|---|---|
| ACCEPT-D5 | **already stopped** (03:31:54Z), blockers resolved. No action |
| Dry-run brief | **your choice** (`launch.md` O4): run as documented, run the relay-fixture equivalent of this exact graph, or waive it with the stated evidence and residual limit. No waiver has been recorded |
| Branch protection on Rora `main` | not verifiable from the server (no GitHub API credential). Recommended, not required by this workflow |
| Power-cycle persistence | board and runner units are enabled with linger, so they start with WSL; nothing starts WSL after a Windows reboot (no keep-alive task found). Recommended for unattended running |
| Server SSH agent | reload with a 24 h lifetime right before launch (O2) |
| Owner alerts | choose O3a (approve the fix plus a channel) or O3b (dashboard only) |
| Standing phone terms | one sentence (O5) |
| Interactive work | keep it out of the Batch 4 worktrees during the batch (O7) |

## 7. Rollout and owner decisions (2026-10-16, about 05:15–05:30Z)

- **Decisions recorded** in `decisions.md`:
  - D1: fix rollout approved;
  - D2: the extra dry run explicitly waived, with the evidence kept and the residual limit;
  - D3: an audible alarm on the owner's Windows laptop instead of ntfy (no ntfy server, account or topic created; `rora-watchdog` not used);
  - D4: standing phone availability, with the exact `phones-available` text;
  - D5: launch authorized once the receipts and prerequisites are met;
  - D6: production approval stays separate;
  - D7: the server SSH agent was reloaded.
- **Rollout revision:** relay `main` = **`8f8edd5a3f946219e41bc60604ccfc4a7e51a24f`**. It is the merge of `fix/main-b4-owner-attention` (`b5b1f727` + `78de0ac5`) and `prep/main-b4` (`48ab0ec`).
  - The manifest, role briefs and task semantics are unchanged: manifest sha `aad91c61…`, 27 tasks.
- **Checks:**
  - **Fix branch:** 41/41 unit and 50/50 simulated end-to-end.
  - **Rollout merge:** 52/52 unit, including `owner-attention` 10/10 and `main-b4-flow` 11/11.
  - **Notifier:** `-Check` was run against a throwaway board (feed OK, 401 for a wrong credential, no token in the log). Both PowerShell scripts parse.
- **The four required properties:**
  - **Retry reconciles before anything restarts.** A still-running Codex turn is reattached. An existing valid handoff completes the task. Otherwise it re-runs with the previous attempt's outcome and side-effect evidence in its prompt.
  - **No blind replay.** `check_go` refuses builds and installs on a retried execution until the agent reports the verified current state, and deploys stay denied.
  - **Resolving a blocker never retries anything.**
  - **Alerts by kind:** blocker, decision and delivered alerts are kept apart from notices (a turn past its budget). Each alert is recorded once; webhook retries are bounded at 20 within 24 h; the laptop rings at most 3 times and suppresses duplicates.
- **Server deployed** at an idle boundary (05:27Z):
  - service checkout fast-forwarded to `8f8edd5a`;
  - board restarted (pid 184391; `notifications` table created; dashboard 200; feed answers);
  - server runner restarted (pid 184402, connected via daemon);
  - shared daemon pid 135717 untouched;
  - all three runners reconnected.
- **Laptop and iMac:** they still run the earlier relay code, which is compatible with the new board. Their update is `injections/rollout-laptop.md` and `injections/rollout-imac.md`. The laptop also installs the notifier and runs one audible test with the owner present.

## 8. Readiness

**Not ready to launch yet.** One prerequisite remains: **the laptop and iMac receipts.**
- **Laptop:** the setup injection evidence (`laptop.md`), plus the rollout evidence (`rollout-laptop.md`), including the owner's confirmation of the audible test.
- **iMac:** the setup injection evidence (`imac.md`), plus the rollout evidence (`rollout-imac.md`).

When those reconcile (role brief match, `worktrees.rora` mapped and clean on R12, checkpoint published, runner refreshed on the rollout revision with its app-server/daemon unchanged, doctor OK, notifier test heard), the owner runs the launch block in `launch.md`:
1. register;
2. check;
3. kickoff, in a separate step;
4. the `phones-available` request.

The launch is authorized (D5), and the hidden token prompt is only the credential step.
