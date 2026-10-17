# MAIN-B5 launch: owner steps

Only you run these steps. No agent and no coordinator registers the batch, sends the kickoff, deploys, or handles the admin token.

## Fixed identities

| What | Value |
|---|---|
| Manifest | `manifests/main-b5/MAIN-B5.json`: batch `MAIN-B5`, revision 1, 27 tasks, sha256 `c5df405f74f2cb7ab3db288bf1c49af667160f67a51e9a74d86e0dc6d9227dc8` |
| Brief | sha256 `c4fb5637c55dce20289bf8971df5b53389d4f300ac92b183323c6623e78d0e7b`, 48,071 bytes |
| Role briefs | server `40b4ea8c5754513c229b7e4d74bd30857c8cacde88e599beea00b7a2e6bbc9e1`<br>android `ae34803a7267818073ee1252bb3c73a12816f656f616168f45dc40b3e4b8d3d5`<br>imac `6c109e316438b821b79fe61c0bb5ddc45e64b581181bad1f809e5479049f00ae` |
| Baseline | R3 `410590b8`; branch from `ce477fc6` |
| Pinboard seed | `manifests/main-b5/pinboard-items.json`: 86 items (the coordinator seeds it) |

## Step 1: laptop (PowerShell). Publish the package and install the Android role brief

Run it now, whenever you're ready:

```powershell
$P = "C:\Users\Joshua\rora-coordinator\b5\package"
$C = "C:\Users\Joshua\rora-relay-b5-context"
git clone https://github.com/iamnaym0ri/rora-relay.git $C
git -C $C checkout -b prep/main-b5 origin/main
Copy-Item -Recurse -Force "$P\docs\batch5" "$C\docs\"
New-Item -ItemType Directory -Force "$C\manifests" | Out-Null
Copy-Item -Recurse -Force "$P\manifests\main-b5" "$C\manifests\"
git -C $C add docs/batch5 manifests/main-b5
git -C $C commit -m "Add the Batch 5 (MAIN-B5) preparation package"
git -C $C push -u origin prep/main-b5
Copy-Item -Force "$P\docs\batch5\roles\android.md" "$HOME\.config\rora-relay\role-brief.md"
(Get-FileHash "$HOME\.config\rora-relay\role-brief.md").Hash   # expect AE34803A7267818073EE1252BB3C73A12816F656F616168F45DC40B3E4B8D3D5
(Get-FileHash "$C\manifests\main-b5\MAIN-B5.json").Hash        # expect C5DF405F74F2CB7AB3DB288BF1C49AF667160F67A51E9A74D86E0DC6D9227DC8
```

If the push asks you to sign in, sign in as you normally do for GitHub. If either hash differs, stop and tell the coordinator.

## Step 2: server and iMac (direct Claude sessions)

Paste these into a direct session on each machine:
- `docs/batch5/injections/server.md` into the server session;
- `docs/batch5/injections/imac.md` into the iMac session.

Each one fetches `prep/main-b5`, installs that machine's role brief (sha256 checked), checks that the managed worktree is clean and the runner is idle, and reports back. Relay both reports to the coordinator.

## Step 3: start the coordinator

Start the fresh coordinator session with:

> You are the MAIN-B5 coordinator. Read `C:\Users\Joshua\rora-coordinator\B5-CONTEXT-PACKET.md` and follow its Startup.

It starts the board watcher and tells you when to run Step 4. **Run Step 4 only after it says it's watching.** Otherwise the first dispatches go out without review.

## Step 4: laptop (PowerShell). Register, kick off, phone terms

```powershell
$R = "C:\Users\Joshua\rora-relay-board"
$env:RELAY_ADMIN_TOKEN = Read-Host "admin token"
node $R\src\cli.js admin register-manifest C:\Users\Joshua\rora-relay-b5-context\manifests\main-b5\MAIN-B5.json
node $R\src\cli.js admin request MAIN-B5 1 brief server "Start Batch 5: follow your role brief and the batch brief." --dedup kickoff:MAIN-B5:1
node $R\src\cli.js admin request MAIN-B5 1 phones-available android "Standing owner availability for MAIN-B5: both phones are connected for in-place installs of B5 development builds during work and of the exact combined R at release, with scoped verification, without a renewed GO once readiness is freshly confirmed (device connected and unlocked, app not in active owner use). A dev build may stay installed. Preserve accounts, sessions, signing, drafts and pending operations. No uninstall, storage clearing or forced account change. Valid until withdrawn." --dedup phones-available:MAIN-B5:1
Remove-Item Env:RELAY_ADMIN_TOKEN
```

Expect `{"ok": true}` from the first command. The coordinator then seeds the pinboard, sets the directives, and approves the three start turns with handover notes.

**If anything looks wrong:** `node $R\src\cli.js admin stop-batch MAIN-B5`, with the token set as above.

## Step 5: the Verse lane

Give `C:\Users\Joshua\rora-coordinator\b5\verse-lane-notice.md` to the Verse lane's external coordinator before the Verse agents start editing.

## While the batch runs

Same as B4:
- **Backend live:** confirm it on the dashboard after the release proposal is applied, by you or by the server's direct session under your grant. The coordinator drafts the grant.
- **Blockers:** fix the cause, then `admin retry <role> <execution-id>`.
- **One-time owner gestures:** `admin request MAIN-B5 1 iphone-observation imac "<what you saw>"`.
- **Emergency:** Pause all on the dashboard.
