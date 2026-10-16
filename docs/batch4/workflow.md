# MAIN-B4 workflow: tasks, gates, budgets and relay limits

**Manifest:** `manifests/main-b4/MAIN-B4.json`, batch `MAIN-B4`, revision 1. It is built by `manifests/main-b4/build.js` and checked by the relay's own validator (`validateManifest`). Its dependency predicates are exercised against the real gate evaluator in `test/main-b4-flow.test.js` (11 checks, synthetic messages, no board).

It replaces the generic `workflows/standard.json` for this batch. Registration and kickoff are separate owner steps (`launch.md`). The dashboard's "Start a batch from a brief" is **not** used: it would register the standard workflow and kick off in one step.

## How the relay schedules (verified in the code, relay `src/` at `062600c`)

- **Eligibility.** A task is eligible when every `requires` entry resolves. A requirement resolves when the **latest** message from that role with that `satisfies` has the required type.
  - With `bind_to`, only messages whose `source.commit` equals the current commit of the named source count. A newer source makes older reviews and receipts stale automatically.
  - `newer_than` additionally needs the bound source to have been published after the named sources.
- **One execution per semantic key.** The key is the task plus its inputs (type, satisfies, commit, artifact hashes), not the message ids. A new commit means new work; the same commit republished means no new turn. Reusing a completed task id with the same inputs never schedules another turn.
- **Serial turns.** Each machine runs one turn at a time. Eligible work queues in trigger order (a busy agent queues: acceptance D2). Scheduled work whose inputs changed before dispatch is superseded, not run.
- **What counts as a finished task.** The turn completes **and** the execution posted a message matching one of the task's `produces`. Otherwise the task is `blocked` and the owner gets a blocker (acceptance D5).
- **Pause and stop** are re-checked immediately before a turn starts (acceptance D4).
- **Restarts** reattach to an in-progress turn and never replay it (acceptance D3).
- **One managed Codex thread per role per batch**, created fresh with the role brief as developer instructions, and never adopted from an interactive session. The local `checkpoint.md` is imported in the role's first turn.

## Task graph

Messages are written `type/satisfies`; sources in **bold** are bound commits.

| Task (owner) | Requires | Produces | Cycles |
|---|---|---|---|
| server-start (server) | owner `request/brief` | `server-source` · `server-progress` | 1 |
| server-continue | own `server-progress` | `server-progress` · `server-source` | 12 |
| server-continue-after-source | own `server-source` | `server-progress` · `server-source` · `review-pass/server-complete` | 8 |
| server-contract-request | android `changes-required/contract-request` @**server-source** | `server-source` · `server-progress` | 4 |
| server-address-review | imac `changes-required/server-review` @**server-source** | `server-source` · `server-progress` | 5 |
| server-review-ios | imac `ios-source` | `review-pass` · `changes-required` `/ios-review` | 8 |
| **server-assemble** | imac `review-pass/client-review` @**client-candidate** newer than server-source and ios-source; imac `review-pass/server-review` @**server-source**; own `review-pass/server-complete` @**server-source**; own `review-pass/ios-review` @**ios-source**; imac `review-pass/ios-complete` @**ios-source** | `combined-source` (R plus the release proposal) | 5 |
| server-verify-deploy | `combined-source`; owner `request/backend-live` @**combined-source** | `review-pass/deploy-verified` | 5 |
| server-verify | android `installed/android-installed` @**R**; imac `installed/ios-installed` @**R** | `review-pass/batch-verified` · `changes-required/release-findings` | 4 |
| server-fix-release | own `changes-required/release-findings` @**R** | `server-source` · `server-progress` | 3 |
| android-start | owner `request/brief` | `client-progress` · `client-candidate` · `changes-required/contract-request` | 1 |
| android-continue | own `client-progress` | same | 12 |
| android-incorporate-server | server `server-source` | same | 8 |
| android-incorporate-ios | imac `ios-source` | same | 8 |
| android-address-review | imac `changes-required/client-review` @**client-candidate** | same | 5 |
| android-fix-release | server `changes-required/release-findings` @**R** | `client-progress` · `client-candidate` | 3 |
| android-owner-observation | owner `request/android-observation` | same as android-start | 1 |
| **android-release** | `combined-source`; server `review-pass/deploy-verified` @**R**; owner `request/phones-available` | `installed/android-installed` (side effects: android-build, android-install) | 4 |
| imac-start | owner `request/brief` | `ios-progress` · `ios-source` | 1 |
| imac-continue | own `ios-progress` | `ios-progress` · `ios-source` | 10 |
| imac-continue-after-source | own `ios-source` | `ios-progress` · `ios-source` · `review-pass/ios-complete` | 8 |
| **imac-review-client** | android `client-candidate` **and** own `ios-source` (re-runs when either changes) | `review-pass` · `changes-required` `/client-review` · `ios-progress` (native-first) | 8 |
| imac-review-server | server `server-source` | `review-pass` · `changes-required` `/server-review` | 8 |
| imac-address-ios-review | server `changes-required/ios-review` @**ios-source** | `ios-progress` · `ios-source` | 5 |
| imac-fix-release | server `changes-required/release-findings` @**R** | `ios-progress` · `ios-source` | 3 |
| imac-owner-observation | owner `request/iphone-observation` | `ios-progress` · `ios-source` | 1 |
| **ios-release** | `combined-source`; `deploy-verified` @**R**; owner `phones-available` | `installed/ios-installed` (side effects: ios-build, ios-install) | 4 |

**Completion:** server `review-pass/batch-verified` @**R**. The batch completes on it, and then all scheduling stops.

### How each required flow is expressed

1. **Parallel initial work.** One owner kickoff wakes all three start tasks. The server works on contracts and investigation, Android on independent UI work, and the iMac on iPhone reproduction and native investigation.
2. **Contracts and findings reach the responsible role without the owner.**
   - Each `server-source` wakes Android (`android-incorporate-server`) and the iMac (`imac-review-server`).
   - Each `ios-source` wakes Android (`android-incorporate-ios`) and the server (`server-review-ios`).
   - Android's `contract-request`, bound to the server's current publication, wakes the server.
3. **Client adaptation.** Android re-runs on every new server or ios publication. Assembly additionally requires the reviewed candidate to be newer than both (`newer_than`). If nothing needs to change, a republish of the same commit satisfies this without another review, because the same commit keeps the same review.
4. **Independent review.**
   - iMac: the exact complete client candidate (`client-review`), and every backend publication (`server-review`).
   - Server: the iMac's native changes (`ios-review`).
   - No author reviews its own work.
5. **Corrections.** A `changes-required` bound to the reviewed commit wakes its author. A new commit gets reviewed again, and the old findings go stale. Bounded by the cycles above.
6. **Assembly.** Requires all five reviewed or declared inputs. The authors' `server-complete` and `ios-complete` stop assembly from using a partial backend or native contribution.
7. **Production.** The combined R handoff carries the release proposal.
   - The **owner** deploys, or decides nothing server-side changed, and confirms **Backend live** for that exact R.
   - The server then verifies the deployment read-only (`deploy-verified`), which is the dependency receipt.
   - **The Backend live gate is mandatory for every R**, including when no backend deployment is needed. In that case it is one confirmation that nothing server-side changed. The gate can't be skipped, and the relay never deploys (`check_go` denies any deploy action).
8. **Phones.**
   - Both releases need R, `deploy-verified` for R, and the owner's `phones-available` request carrying the standing availability terms.
   - That request is one owner message for the whole batch, not one per install.
   - At install time each lead still freshly checks the device, account, drafts and pending work, and that the owner isn't using the phone.
9. **Independent receipts.** `installed` messages carry the artifact hash and bind to R. A new R makes the old receipts stale.
10. **Final reconciliation.** `server-verify` produces the 15-section report and `batch-verified`, or `release-findings` naming the responsible owner for each finding. Each role's fix task then acts only on its own items, and the fixes flow back through review, assembly, Backend live and installation.

A frontend or backend change invalidates the affected reviews and receipts through `bind_to`. Unaffected evidence stays valid, because the same commit means the same review. No machine waits on unrelated work.

## Budgets and what happens when they run out

| Budget | Value | When exhausted |
|---|---|---|
| `max_turns_per_role` | 45 turns per role for the whole batch (counts attempts) | That role stops dispatching; owner blocker "used its turn budget" |
| `turn_timeout_minutes` | 180 | Owner alert "exceeded its budget and is still running". The turn is **not** killed |
| `max_attempts` | 2 | A failed or interrupted turn is retried once, after 120 s and then 600 s, only if it had no side effects or the task is `retry_safe` (the review and verify tasks). Otherwise: blocker |
| `max_cycles` | per task (table above; default 4) | That task stops with blocker "reached its revision-cycle limit" |

**Estimated use:**

| Role | Estimate |
|---|---|
| Android | start 1, about 8 units, about 4 + 4 incorporations, up to 4 review fixes, about 2 release turns: roughly 23–27 |
| iMac | about 6 units and continuations, about 6 client and 6 server reviews, a few native fixes, 1–2 releases: roughly 22–28 |
| Server | about 8 units and continuations, about 4 native reviews, about 3 contract or review fixes, assembly 2–3, deploy verification 2, final verification 1–2: roughly 22–28 |

45 leaves headroom without being unbounded.

**Your options when a budget runs out:** stop the batch, or register a new revision with higher budgets. See limit L2: a new revision restarts the gates. You can also retry one blocked task (L1).

## Relay limits that matter for this batch

These are verified in the code at `062600c`. L1, L4 and L5 are fixed by the approved rollout (`decisions.md` D1, `fix/main-b4-owner-attention` merged into relay `main`).

| # | Limit | Effect | In this batch |
|---|---|---|---|
| L1 | A blocked task cannot be re-run with the same inputs. Resolving a blocker does not reschedule, because only `scheduled`/`retry_wait` executions dispatch. Some reconcile blocker text even says "resolve this blocker to allow a fresh scheduling decision", which the code does not do | Something that blocks for a transient reason (phone unplugged, SSH agent expired, a turn that forgot its handoff) stays blocked | **Fixed:** `relay admin retry <role> <execution-id>` reconciles first. A still-running turn is reattached, and an existing handoff completes the task. Otherwise the task re-runs with the previous attempt's evidence, and `check_go` refuses builds/installs until the current state is verified. Resolving a blocker still never retries |
| L2 | A new manifest revision ignores every earlier-revision message for gating, and the board refuses stale revisions | Raising a budget mid-batch restarts every gate: each role must republish its latest sources in the new revision | Budgets set with headroom. A revision bump is a deliberate restart |
| L3 | Owner requests without a source share one key per `satisfies` | Each owner wake (`iphone-observation`, `android-observation`, `phones-available`, `brief`) works once per revision | Role briefs say to put everything into one request |
| L4 | Owner alerts: the board webhook fires only for blockers and approvals, sends the full text, has no dashboard link, and does not retry. No alert for a pending owner gate (Backend live) or for final delivery. **No webhook is configured** | With the dashboard closed, the owner hears nothing | **Fixed:** every attention event is recorded once and served by `GET /v1/owner/attention`. The owner's laptop alarm rings for blockers, waiting decisions and delivery (`notifications.md`) |
| L5 | A blocker or final status report that fails to reach the board (a brief board outage) is lost. Status reports are not retried | Dashboard state can go stale; a lost blocker means no alert | Completion stays message-gated. **Fixed:** the runner queues and retries undelivered blockers and status reports |
| L6 | An agent can set its own dashboard status (seen in D5: "completed" for 2.6 s) | Display only | Reconcile against handoffs, not the status card |
| L7 | The runner's lock excludes a second runner, not an interactive writer | An interactive Codex session in a Batch 4 worktree would compete | The Batch 4 worktrees are new and dedicated. The owner must not work in them interactively while the batch runs |
| L8 | The brief is longer than 24 000 characters | It appears in full in each role's first turn; later turns get its saved path (`<state_dir>/briefs/MAIN-B4-r1.md`) | Role briefs (developer instructions) carry the standing rules every turn |
| L9 | The server reaches GitHub only through the owner's SSH agent (`~/.ssh/rora-agent.sock`, loaded for 12 h) | Server pushes fail when the agent expires | Launch checklist: reload it with enough lifetime. The role brief makes the server publish `blocked` with the exact owner action if a push fails |
