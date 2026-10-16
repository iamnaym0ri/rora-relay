# MAIN-B4 launch: owner checklist and launch block

Everything below is the owner's to run. No agent registers the batch, sends the kickoff, confirms an owner gate, deploys, or handles the admin token.

## Fixed identities (verify before launch)

| What | Value |
|---|---|
| Relay preparation branch | `prep/main-b4` (`github.com/iamnaym0ri/rora-relay`) |
| Context commit pinned in the brief | `3ec3a784751ceb72739cfed574edf12a6d53dfbd` |
| Manifest commit | `b184fe58a654c38920871c1bd528bc81238a6fc5` |
| Manifest | `manifests/main-b4/MAIN-B4.json`, sha256 `aad91c61595fd5ab941040c9dda329b62de66564104c58236451688b1874c6a3`, batch `MAIN-B4`, revision 1, 27 tasks |
| Brief | sha256 `f998781edfadd112db30e6d2f0b2508cac8c7d223f514076f8ba8decf26f4888`, 33 772 bytes |
| Role brief sha256 | server `791b92c1ad70eb794c387bfaf6e551fccbe4967eece0244f5a92658213e9dfe6`<br>android `5bc9b08f32f8f06f7728866879e602d6630a0a94dec0a934ef8a19a6c38768cc`<br>imac `bc3cceeb0053d358aa5d6b0e84756575dae3c9749cef2705d33e7b9f3fde109b` |
| Rora baseline | R12 `8de78a8b100e91055ed02401c9864bdb53af21c2` |

## Checklist before launch

- **O1. Test batches.**
  - ACCEPT-D5 is already stopped (03:31:54Z) and its blockers are resolved.
  - ACCEPT-D1 to D4 and SMOKE-2 are complete. SMOKE-1 is stopped. Nothing else to clean up.
- **O2. Server GitHub access for the whole batch.** The server pushes through your SSH agent, which you loaded at 12:02 PDT for 12 h. Right before launch, in your own terminal on the server:

  ```sh
  SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -t 24h ~/.ssh/id_ed25519
  ```

  If `ssh-add -l` says "Connection refused", restart the agent first:

  ```sh
  rm -f ~/.ssh/rora-agent.sock; ssh-agent -a ~/.ssh/rora-agent.sock
  ```

  The laptop and iMac use their own GitHub credentials, as in SMOKE-2.
- **O3. Owner alerts.** Without O3 there are no alerts while the dashboard is closed (`notifications.md`). Choose one:
  - **a. Recommended:**
    1. Approve the relay fix `fix/main-b4-owner-attention` (`b5b1f727`) for deployment (block R below).
    2. Choose a channel: ntfy with a long random topic, for example.
    3. On the server, run `systemctl --user edit rora-relay-board` and add:

       ```ini
       [Service]
       Environment=RELAY_OWNER_WEBHOOK=https://ntfy.sh/<your-random-topic>
       Environment=RELAY_NOTIFY_DETAIL=minimal
       Environment=RELAY_DASHBOARD_URL=http://100.101.215.2:7311/
       ```

       Then run `systemctl --user restart rora-relay-board`.
  - **b.** Run dashboard-only and check it at the milestones.
- **O4. Dry-run brief.** `SMOKE-TEST.md` asks for one dry run through the standard workflow before Batch 4. Choose one; no waiver is assumed:
  1. **Run it as documented.** It pushes `batch/` and `release/` branches to the Rora repo.
  2. **Run an equivalent against relay fixtures** (the rora-relay repo, a harmless one-line change per role) using `MAIN-B4.json` with the batch id changed. That exercises this exact task graph on the real hosts without touching Rora.
  3. **Waive it**, with the accepted evidence: SMOKE-2 (three real automatic turns) and ACCEPT-D1–D5 (dedup, queueing, pause, failure ≠ completion, restart on ws and daemon) on the real hosts, plus `test/main-b4-flow.test.js` for this manifest's gates.
     - **Residual limit:** the 27-task graph, real review/correction loops, assembly, Backend live and phone release have never run end to end on the real hosts. The first real occurrence of each is in Batch 4 itself.
- **O5. Standing phone availability.** This is the single phone question. Write the terms once; they are sent with the `phones-available` request (L5). For example: "Install in place when the phone is connected, unlocked and not in use, any time between 09:00 and 23:00 CT; otherwise publish blocked". Fresh preservation checks still happen at every install.
- **O6. Local setup receipts.**
  1. Send `injections/laptop.md` to the laptop setup session and `injections/imac.md` to the iMac setup session.
  2. Relay their evidence blocks to the server session, which consolidates them into `prep-report.md`.
  3. Launch only when all three show: role brief match, worktree mapped and clean, runner idle and refreshed, doctor OK.
- **O7. Interactive work.** While MAIN-B4 runs, do not send Rora instructions into the three Codex chats, and do not open the Batch 4 worktrees in an interactive session. The managed sessions own them.
- **O8. Not verified from here, recommended only:**
  - **Branch protection on Rora `main`:** the server has no GitHub API credential to read it. Check *Settings → Branches/Rulesets*.
  - **Persistence after a Windows reboot:** the board and runner units are enabled with linger, but nothing starts WSL after a reboot. A keep-WSL-alive scheduled task was not found.

  Neither is required by this batch's workflow, and both are listed in `prep-report.md`.

## R. Relay fix deployment (only if you approve O3a; at an idle boundary, before L2)

This changes the live board and runners: an announced runtime change.
1. **Server session** (on your approval):
   1. Fast-forward relay `main` to `fix/main-b4-owner-attention` and push.
   2. Fast-forward the service checkout and run the tests.
   3. Restart the board, then the server runner, at an idle boundary.
2. **Laptop and iMac setup sessions:** after the server confirms, fast-forward `~/rora-relay` to the new `main` (test-only and runner changes), verify the runner is idle, then refresh the runner the same way as in their setup injection.

The shared Codex daemons and app-servers are never restarted.

## LAUNCH BLOCK — DO NOT RUN UNTIL READY (O1–O7 done)

Run it in your own terminal on the server, not with `!`. The token is read at a hidden prompt and never stored.

```sh
cd ~/rora-relay
B=http://100.101.215.2:7311
CTX=~/rora-relay-b4-context
M=$CTX/manifests/main-b4/MAIN-B4.json

# L1. Verify: the manifest commit is in the context checkout, and the manifest is the reviewed one.
git -C $CTX merge-base --is-ancestor b184fe58a654c38920871c1bd528bc81238a6fc5 HEAD && echo "context ok"
sha256sum $M        # expect aad91c61595fd5ab941040c9dda329b62de66564104c58236451688b1874c6a3

read -rs -p 'Relay admin token: ' RELAY_ADMIN_TOKEN; echo; export RELAY_ADMIN_TOKEN

# L2. REGISTER. This starts nothing: every start task waits for the kickoff request.
node src/cli.js admin register-manifest $M --board $B                   # expect {"ok": true}

# L3. Check: the dashboard shows MAIN-B4 tasks "awaiting request brief from owner" and no task running.
#     If anything looks wrong:  node src/cli.js admin stop-batch MAIN-B4 --board $B
```

**Stop here until you decide to start.** Then run:

```sh
# L4. KICKOFF. All three agents start their part in parallel.
node src/cli.js admin request MAIN-B4 1 brief server "Start Batch 4: follow your role brief and the batch brief." --board $B --dedup kickoff:MAIN-B4:1

# L5. STANDING PHONE TERMS (O5). One message for the whole batch. Send it now or whenever the terms are decided.
#     The phone releases wait for it. Keep the text under 500 characters.
node src/cli.js admin request MAIN-B4 1 phones-available android "<your standing phone terms from O5>" --board $B --dedup phones-available:MAIN-B4:1

unset RELAY_ADMIN_TOKEN
```

## While the batch runs

| Moment | What you do |
|---|---|
| **Backend live** (Owner attention → owner gates, when the server publishes a combined R) | Read the release proposal in that handoff. Deploy as proposed, or confirm that nothing server-side changed, then press **Confirm** on the dashboard. CLI: `node src/cli.js admin confirm-gate MAIN-B4 backend-live --board $B`. One confirmation per combined R |
| A requested owner gesture (iPhone or Android) | Follow the exact steps in the blocker, then send the command it names (`relay admin request MAIN-B4 1 iphone-observation imac "<what you saw>"`). This works once per batch |
| A blocker | Read it on the dashboard. With fix R deployed, after fixing the cause: `node src/cli.js admin retry <role> <execution-id> --board $B` |
| Emergency | **Ⅱ Pause all** on the dashboard. Then, if needed, **Batch details ↗ → Stop batch** |

**Optional watching.** Watching never starts a turn, but **typing into the attached Codex CLI steers the agent**, so watch only.

| Machine | Command |
|---|---|
| Server | `node ~/rora-relay/src/cli.js watch --wait --batch MAIN-B4` |
| Laptop (PowerShell) | `node $HOME\rora-relay\src\cli.js watch --wait --batch MAIN-B4` (attaches through the config's ws port 7320) |
| iMac | `~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node ~/rora-relay/src/cli.js watch --wait --batch MAIN-B4` |
