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
- **O2. Server GitHub access: done.** You reloaded the SSH agent at about 05:15Z (`decisions.md` D7).
  - If a server push later fails, the server publishes `blocked` naming this reload step.
  - To check the agent:

    ```sh
    SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -l
    ```

  - If that says "Connection refused", start the agent again, then reload the key with a 24 h lifetime:

    ```sh
    rm -f ~/.ssh/rora-agent.sock; ssh-agent -a ~/.ssh/rora-agent.sock
    SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -t 24h ~/.ssh/id_ed25519
    ```
- **O3. Owner alerts: decided** (D3). An audible alarm on your Windows laptop, installed by the laptop setup session through `injections/rollout-laptop.md`, including one audible test. ntfy is not used.
- **O4. Dry-run brief: waived by you** (D2). The evidence and the residual limit are recorded.
- **O5. Standing phone availability: given** (D4). The exact `phones-available` text is in L5 below.
- **O6. Local setup receipts.**
  1. Send `injections/laptop.md` to the laptop setup session and `injections/imac.md` to the iMac setup session.
  2. Relay their evidence blocks to the server session, which consolidates them into `prep-report.md`.
  3. Launch only when all three show: role brief match, worktree mapped and clean, runner idle and refreshed, doctor OK.
- **O7. Interactive work.** While MAIN-B4 runs, do not send Rora instructions into the three Codex chats, and do not open the Batch 4 worktrees in an interactive session. The managed sessions own them.
- **O8. Not verified from here, recommended only:**
  - **Branch protection on Rora `main`:** the server has no GitHub API credential to read it. Check *Settings → Branches/Rulesets*.
  - **Persistence after a Windows reboot:** the board and runner units are enabled with linger, but nothing starts WSL after a reboot. A keep-WSL-alive scheduled task was not found.

  Neither is required by this batch's workflow, and both are listed in `prep-report.md`.

## R. Relay fix rollout (approved, D1)

1. **Server session:**
   1. Publish the rollout revision on relay `main` (see `prep-report.md`).
   2. Fast-forward the server's service checkout.
   3. Restart the board, then the server runner, at an idle boundary.
2. **Laptop and iMac setup sessions:** `injections/rollout-laptop.md` and `injections/rollout-imac.md`.
   - Fast-forward the service checkout and refresh the runner at an idle boundary.
   - The laptop also installs the notifier and runs one audible test.

The shared Codex daemons and app-servers are never restarted. Windows keeps port 7320.

## LAUNCH BLOCK — DO NOT RUN UNTIL READY (O1–O7 done; authorized by you, D5)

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
node src/cli.js admin request MAIN-B4 1 phones-available android "Standing owner availability for MAIN-B4: both phones are connected for builds, in-place installs and scoped verification of the exact combined R, without a renewed GO once actual readiness is freshly confirmed (device connected and unlocked, app not in active owner use). Preserve accounts, sessions, signing, drafts and pending operations. No uninstall, storage clearing or forced account change. Valid until the owner withdraws it." --board $B --dedup phones-available:MAIN-B4:1

unset RELAY_ADMIN_TOKEN
```

## While the batch runs

| Moment | What you do |
|---|---|
| **Backend live** (Owner attention → owner gates, when the server publishes a combined R) | Read the release proposal in that handoff. Deploy as proposed, or confirm that nothing server-side changed, then press **Confirm** on the dashboard. CLI: `node src/cli.js admin confirm-gate MAIN-B4 backend-live --board $B`. One confirmation per combined R |
| A requested owner gesture (iPhone or Android) | Follow the exact steps in the blocker, then send the command it names (`relay admin request MAIN-B4 1 iphone-observation imac "<what you saw>"`). This works once per batch |
| A blocker (the laptop alarm rings) | Read it on the dashboard. After fixing the cause: `node src/cli.js admin retry <role> <execution-id> --board $B`. That reconciles first: a still-running turn is reattached, an existing handoff completes the task, and nothing already installed is replayed. Resolving a blocker never retries anything |
| Emergency | **Ⅱ Pause all** on the dashboard. Then, if needed, **Batch details ↗ → Stop batch** |

**Optional watching.** Watching never starts a turn, but **typing into the attached Codex CLI steers the agent**, so watch only.

| Machine | Command |
|---|---|
| Server | `node ~/rora-relay/src/cli.js watch --wait --batch MAIN-B4` |
| Laptop (PowerShell) | `node $HOME\rora-relay\src\cli.js watch --wait --batch MAIN-B4` (attaches through the config's ws port 7320) |
| iMac | `~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node ~/rora-relay/src/cli.js watch --wait --batch MAIN-B4` |
