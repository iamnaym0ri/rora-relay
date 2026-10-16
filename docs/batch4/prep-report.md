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
| Relay fix (deployed, §7) | `fix/main-b4-owner-attention` (`b5b1f727` + `78de0ac5`), merged into relay `main` at `8f8edd5a`; all three hosts now run `ae6e479`. Owner alerts, an undelivered-blocker/status queue, owner retry |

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
| android (laptop) | `C:\rw\main-b4` (fresh HTTPS clone), `android/main-batch4` @ R12, clean, not pushed | `worktrees.rora` set. Backup `config.json.pre-main-b4-20261016T051913Z` (owner-only ACL) | installed, hash matches | `prep/main-b4-android` `f48b7eb5` (7 802 bytes) | on the rollout revision `ae6e479` (06:44Z, pid 24728); ws app-server pid 596 unchanged; doctor 10/10. Notifier installed, test heard | **done** (§9, §10) |
| imac | `/Users/josh/Projects/rora-main-b4` (fresh clone), `ios/main-batch4` @ R12, clean, not pushed | `worktrees.rora` set. Backup `config.json.pre-main-b4-20261016T052217Z` (0600) | installed, hash matches | `prep/main-b4-imac` `7284743d` (9 547 bytes) | on the rollout revision `ae6e479` (06:45Z, pid 18355); daemon pids 755/11794 unchanged; doctor 10/10 | **done** (§9, §10) |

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
  - **In place:** every attention event is recorded once and served read-only by `GET /v1/owner/attention`. No webhook is configured.
  - **Alarm:** the owner's laptop rings for each new blocker, pending owner decision and completed batch, with the reason and the dashboard link, deduplicated, at most 3 times (`notifications.md`, §10).
  - **Channel:** the laptop alarm (D3). ntfy is not used: no server, account or topic was created, and `rora-watchdog` was not touched.
- **Interpretations kept visible, not decided here:**
  - **B4-08.5 "50 MB per file":** the server's contract must state the exact byte threshold and apply it at every layer. The value appears in the release proposal.
  - **B4-10.3 favourites "earliest favourited first":** taken from the owner's "chronological order".

## 6. Owner items

| Item | Status |
|---|---|
| ACCEPT-D5 | **already stopped** (03:31:54Z), blockers resolved. No action |
| Dry-run brief | **waived by the owner** (D2), with the existing acceptance evidence kept and the residual limit recorded |
| Branch protection on Rora `main` | not verifiable from the server (no GitHub API credential). Recommended, not required by this workflow |
| Power-cycle persistence | board and runner units are enabled with linger, so they start with WSL; nothing starts WSL after a Windows reboot (no keep-alive task found). Recommended for unattended running |
| Server SSH agent | **reloaded** by the owner at about 05:15Z (D7); key loaded at 06:55Z. If a push later fails, the server publishes `blocked` naming the reload step (O2) |
| Owner alerts | **done:** laptop alarm installed, test heard (D3, §10) |
| Standing phone terms | **given** (D4); sent as the L5 `phones-available` request at launch |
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

**Ready to launch** (2026-10-16, about 06:55Z). Every receipt is in and reconciled: setup (§9) and rollout (§10). The launch is authorized (D5), so the owner runs the launch block in `launch.md`:
1. register;
2. check;
3. kickoff, in a separate step;
4. the `phones-available` request.

The hidden token prompt is only the credential step.

## 9. Setup receipts reconciled (2026-10-16, about 06:40Z)

The owner relayed both setup evidence blocks. The server checked them against GitHub and the board, read-only.

**Checked from the server**
- **Checkpoint branches.** Each adds exactly one file on top of the context commit `6df21626`, and nothing else:
  - `prep/main-b4-android` = `f48b7eb52ba28a5d844dbfc6c27dac8f7a0950f4`: `docs/batch4/checkpoints/android.md`, 7 802 bytes;
  - `prep/main-b4-imac` = `7284743d90e687053e50f1efcd9078b25ec04d0a`: `docs/batch4/checkpoints/imac.md`, 9 547 bytes.
  - Both are under the 12 000-character import limit, follow `TEMPLATE.md`, and contain no credentials (pattern scan plus a full read).
- **Rora origin is unchanged** (`git ls-remote`): `server/feed-batch3` `a85ec0ef`, `android/feed-repair-batch3` `69b976ad`, `ios/feed-batch1-review` `3a1c2cb6`, `main` `b4642c05`. No `*batch4*` branches exist yet.
- **Board** (read-only database query):
  - all three runners heartbeat (within 30 s), idle, Codex connected, not paused: android `ws` 0.162.1, imac `daemon` 0.163.0, server `daemon` 0.163.0, all with full access;
  - android and imac show a stale `last_error "fetch failed"` from the 05:27Z board restart; it clears on their next runner start;
  - MAIN-B4 is not registered; the last message is still seq 41, with none since 04:00Z; no open blockers; no notifications.
- **Host service checkouts.** `bd58876` (laptop) and `062600c` (iMac) are both ancestors of relay `main`, so the rollout's `--ff-only` applies cleanly.

**Taken from the receipts (host-local, not re-checkable from here)**

| Check | Laptop (android) | iMac |
|---|---|---|
| `role-files.js check` | `ok: true`, brief `5bc9b08f…` matches | `ok: true`, brief `bc3cceeb…` matches |
| Worktree | `C:/rw/main-b4`, `android/main-batch4` @ `8de78a8b`, 0 dirty, C ancestor, three tree pins match | `/Users/josh/Projects/rora-main-b4`, `ios/main-batch4` @ `8de78a8b`, 0 dirty, C ancestor, three tree pins match |
| Runner | one runner, 32224 → 12556, idle, 0 MAIN-B4 sessions | one runner, 12259 → 17787, idle, 0 MAIN-B4 sessions |
| Shared Codex | `codex.exe` pid 596 (ws 7320), same CreationDate before and after; launchers unchanged | daemon pids 755 and 11794 before and after |
| Doctor | all pass, `worktree rora` ok | 10/10, `worktree rora` ok |
| Board / phone | nothing posted; nothing installed | nothing posted; nothing installed |

**Deviations, accepted**
- **Laptop, HTTPS clone.** SSH to GitHub is refused for that account, and every existing laptop clone uses HTTPS. The Android R12 receipt `69b976ad` was published from such a clone, so publication works the same way; a push was not re-tested.
- **Laptop, checkpoint header time.** It says 05:25Z but the file was written at about 05:19–05:20Z. Nothing depends on it; the correction is in the laptop report.
- **iMac, git authentication.** The Batch 4 clone's `core.sshCommand` reads the key through the macOS keychain, the same as the relay clones, so fetch and push survive a reboot. That key authenticates as the owner's account, so "never push `main`" is policy, not a technical limit, on the iMac (as on the server).
- **iMac, checkpoint commit.** Committed under the owner's git identity with a Co-Authored-By line.
- **iMac, clone exit code.** Blank because of a zsh quirk; confirmed separately with `git fsck --connectivity-only` and the ref and tree checks.

**Facts the managed sessions inherit** (both are in the published checkpoints, which each role imports in its first turn)
- **Android install.**
  - Builds must set `RORA_APP_ID=com.rorasocial.app`, because `build.gradle` defaults to `com.rorasocial.trial`, which is not on the phone.
  - No release keystore exists; only the debug keystore is present. The installed app has a single signer, `c786ac4e`, unchanged since R12 was upgraded in place on 2026-10-14, so the debug keystore is probably that signer. This is **unverified**. The Android session must confirm the match before installing.
- **iPhone.**
  - Real finger, swipe and keyboard input needs the owner: B4-01.6, B4-01.7, section 7, the caret (B4-03.6) and Create Verse focus (section 12). The iOS project has no UI-testing target. The iMac batches all gestures into its single `iphone-observation` request (L3).
  - The phone was on the network tunnel only. The iMac's notes say Web Inspector, which it used to inspect drafts at R12, needs the USB cable. Plugging the cable in before the iPhone release lets the fresh preservation check run.
- **iMac, owner process.** The owner's `relay watch` (pid 13439) is still attached to the SMOKE-2 managed thread. Watching never starts a turn, so it was left alone.

**Other Rora checkouts on both hosts:** listed, none changed, none in use by a build. Dirty files in them were left untouched.

**Still for the server's managed session:** reconcile the iPhone R12 receipt `3a1c2cb6`, its first task (`roles/server.md`).

## 10. Rollout receipts reconciled (2026-10-16, about 06:55Z)

**Taken from the receipts (host-local)**

| Check | Laptop (android) | iMac |
|---|---|---|
| Relay service checkout | fast-forwarded `bd58876` → `ae6e479`, `main`, clean | fast-forwarded `062600c` → `ae6e479`, `main`, clean |
| Fix included (`78de0ac5` ancestor) | yes (exit 0) | yes |
| `src` diff since `8a9a735` | only `board.js`, `runner.js`, `ops.js`, `cli.js`, `mcp.js` (225 insertions, 26 deletions) | the same five files and counts |
| `role-files.js check` | `ok: true`, brief matches, worktree clean on R12, runner idle | `ok: true`, brief matches, worktree clean on R12, runner idle |
| Runner | 12556 → 24728 at 06:43:58Z / 06:44:02Z, "connected … via ws (reused server)", exactly one | 17787 → 18355 at 06:45:25Z / 06:45:26Z, "connected … via daemon", exactly one |
| Shared Codex | `codex.exe` pid 596, same CreationDate; launchers 11548 and 24516 unchanged | daemon pids 755 and 11794 unchanged |
| Doctor | 10/10 | 10/10 (see the note below) |
| Board / phone / volume | nothing posted; volume neither changed nor queried | nothing posted; nothing installed |

**Owner alarm (laptop)**
- `-Check`: `feed ok: 0 events, 0 still open, dashboard http://100.101.215.2:7311/`.
- Audible test: rang at 06:48:58Z. `test-result.txt` = `heard-and-acknowledged 2026-10-16T06:49:02Z`. The owner's words: **"Heard it clearly"**.
- Logon task `rora-relay-notifier` is Running, with exactly one notifier process (pid 20076). Log: `notifier started (board http://100.101.215.2:7311, poll 15s, ring 120s x3, re-ring 10 min, sound wav)`.
- The laptop session read both scripts before running them: read-only toward the board, no token output, no volume change.

**Checked from the server** (read-only)
- Board: all three runners heartbeat, idle, Codex connected, not paused, and `last_error` is now null on every runner (the stale "fetch failed" cleared on restart). MAIN-B4 is not registered. The last message is still seq 41, with no open blockers, no notifications and no audit entries since 06:00Z.
- Server: relay service checkout `ae6e479`, clean. Board and runner units active. Shared daemon pid 135717 present and untouched. `role-files.js check` `ok: true` (brief `791b92c1…` matches, worktree clean on R12, runner idle). The context checkout contains `b184fe58`, and the manifest sha256 is `aad91c61…`. The SSH agent has its key loaded.

**Notes, accepted**
- **iMac doctor PATH.** The injection's literal `doctor` gives 9/10 there ("tailscale CLI not found"), because the Tailscale CLI lives only inside the app bundle. With `/Applications/Tailscale.app/Contents/MacOS` on PATH, as in every earlier doctor run on that Mac, it is 10/10 and the iMac is online. The rollout did not change this check, and the runner does not use the Tailscale CLI.
- **Context checkouts stay at `6df21626`** on all three hosts. They contain the manifest commit, and the manifest, brief and role briefs are unchanged since. `prep/main-b4` moved only for documentation.
- **One `fetch failed`** in each host's runner log at 05:27Z: the board restart. Both runners kept running.
- The iMac session checked that `package.json` changes only the test script (no dependency install needed) and ran `node --check` on the five files before restarting.

