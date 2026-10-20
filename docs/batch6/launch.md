# VERSE-B6 Stage 1 launch: owner steps

Only you run these steps. No agent and no coordinator registers the batch, sends the kickoff, deploys, or handles the admin token.

## Fixed identities (the coordinator re-verifies them before Step 4)

| What | Value |
|---|---|
| Manifest | `C:\Users\Joshua\rora-coordinator\b6\package\manifests\verse-b6\VERSE-B6.json`: batch `VERSE-B6`, revision 1, 30 tasks. The coordinator gives its exact sha256 when you reach Step 4 (it changes when your pre-launch answer is recorded) |
| Role briefs | server `f8b6e3ee6f34d7d5d5c97009d3d98b01ae4f76989839dfd6a665ae6d4f4e154d`<br>android `fb85b0921baca643af5f9e85167a5af3f451fb1191135c8580d0877ecdc501a8`<br>imac `42c33beb23acb9dc70cdd71fd354dc2e05dc6177602f541e52b14d06c7b4d705` |
| Base | `dec33f2181d378b97cae4d62e7281a672d27692d` (R4 plus your seven fixes), installed on both phones |
| Pinboard seed | `manifests/verse-b6/pinboard-items.json`: 26 Stage 1 items (the coordinator seeds them) |
| Budgets | 60 turns per role, 180-minute turns, 2 attempts |

## Step 0: before anything

- **The one pre-launch question is answered:** each Verse keeps and refines its own colour scheme; black is Main's (V13). It's recorded and built in.
- **Stop the outside Verse-lane agents:** tell their coordinator that B6 starts, and they stop writing. Their folders become read-only inputs that the B6 agents import.

## Step 1: laptop (PowerShell). Publish the package and install the Android role brief

```powershell
$P = "C:\Users\Joshua\rora-coordinator\b6\package"
$C = "C:\Users\Joshua\rora-relay-b6-context"
git clone https://github.com/iamnaym0ri/rora-relay.git $C
git -C $C checkout -b prep/verse-b6 origin/main
Copy-Item -Recurse -Force "$P\docs\batch6" "$C\docs\"
New-Item -ItemType Directory -Force "$C\manifests" | Out-Null
Copy-Item -Recurse -Force "$P\manifests\verse-b6" "$C\manifests\"
git -C $C add docs/batch6 manifests/verse-b6
git -C $C commit -m "Add the Rora Verse Batch 6 (VERSE-B6) Stage 1 preparation package"
git -C $C push -u origin prep/verse-b6
Copy-Item -Force "$P\docs\batch6\roles\android.md" "$HOME\.config\rora-relay\role-brief.md"
(Get-FileHash "$HOME\.config\rora-relay\role-brief.md").Hash   # expect FB85B0921BACA643AF5F9E85167A5AF3F451FB1191135C8580D0877ECDC501A8
```

If the push asks you to sign in, sign in as you normally do for GitHub. If the hash differs, stop and tell the coordinator.

## Step 2: server and iMac (direct sessions)

Paste these into a direct session on each machine:
- `docs\batch6\injections\server.md` into the server session;
- `docs\batch6\injections\imac.md` into the iMac session.

Each one:
- stops any outside Verse work on that machine;
- fetches `prep/verse-b6`;
- installs that machine's role brief (sha256 checked);
- checks that the managed worktree is clean and the runner is idle;
- inventories the old investigation folder, read-only;
- reports back.

The server also pushes its unpushed B5 timeout report if its SSH key is loaded. **Relay both reports to the coordinator.**

## Step 3: start the coordinator (fresh session)

Start a fresh Claude Code session on the laptop with:

> You are the VERSE-B6 coordinator. Read `C:\Users\Joshua\rora-coordinator\B6-CONTEXT-PACKET.md` and follow its Startup.

It starts the board watcher, checks Steps 1–2, queues fresh agent sessions, and tells you when to run Step 4. **Run Step 4 only after it says it's watching.** Otherwise the first dispatches go out without review.

## Step 4: laptop (PowerShell). Register, kick off, phone terms

```powershell
$R = "C:\Users\Joshua\rora-relay-board"
$M = "C:\Users\Joshua\rora-relay-b6-context\manifests\verse-b6\VERSE-B6.json"
(Get-FileHash $M).Hash   # expect the sha256 the coordinator gives you
$env:RELAY_ADMIN_TOKEN = Read-Host "admin token"
node $R\src\cli.js admin register-manifest $M
node $R\src\cli.js admin request VERSE-B6 1 brief server "Start VERSE-B6 Stage 1: read transition.md first, then follow the batch brief and your role brief." --dedup kickoff:VERSE-B6:1
node $R\src\cli.js admin request VERSE-B6 1 phones-available android "Standing owner availability, VERSE-B6 Stage 1: both phones are ready at all times for in-place installs of B6 dev builds and of the exact Stage 1 R, without a renewed GO once readiness is freshly confirmed (connected, unlocked, not in owner use). Preserve accounts, sessions, signing, drafts, failed and pending work (Android account 30, 12 drafts; iPhone account 28, 30 drafts + 3 failed). No uninstall, storage clearing, forced account change or network change. Valid until withdrawn." --dedup phones-available:VERSE-B6:1
Remove-Item Env:RELAY_ADMIN_TOKEN
```

- **Expect `{"ok": true}`** from each command. The coordinator then seeds the pinboard, sets the directives and approves the three start turns with handover notes.
- **If anything looks wrong:** run `node $R\src\cli.js admin stop-batch VERSE-B6`, with the token set as above.

## While Stage 1 runs

- **Design checkpoints:**
  - **Reader:** after the evidence round, the coordinator brings you **one** Reader direction review, with concrete boards.
  - **Channel Hub and Showcase:** short checkpoints.
  - Answer in chat; the coordinator records your decision and passes it to the agents.
- **Release:**
  1. The server writes one proposal.
  2. The coordinator drafts your one-time grant for a direct server session.
  3. After the grant is applied (or if nothing server-side changed), you confirm Backend live.
- **Blockers:** fix the cause, then run `admin retry <role> <execution-id>`.
- **One-time owner observations:** `admin request VERSE-B6 1 iphone-observation imac "<what you saw>"`, or `android-observation android`.
- **Emergency:** Pause all on the dashboard.
