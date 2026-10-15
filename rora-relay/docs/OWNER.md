# Owner guide — rora-relay

## One-time owner actions (only you can do these)

| # | Action | Why it needs you |
|---|--------|------------------|
| O1 | Create a **private** GitHub repo `rora-relay`, push this folder to `main`, give the three machines read+push access (their existing GitHub credentials). | Source of the tool + smoke fixtures; agents have no account-level access. |
| O2 | After the server bootstrap, move `android.token` → laptop and `imac.token` → iMac privately, e.g. `tailscale file cp ~/relay-enroll/android.token <laptop>:` (receive with `tailscale file get`). Delete the copies from `~/relay-enroll` afterwards. | Credentials must not pass through chat, Git, or an agent's reply. |
| O3 | In **your own** SSH terminal to the server (not through Codex): `cd ~/rora-relay && node src/board.js enroll admin --db ~/.local/share/rora-relay/board.sqlite --out /tmp/a.tok && cat /tmp/a.tok && rm /tmp/a.tok`. Save it in your password manager. Never store it on an agent machine or give it to an agent. It logs you into the dashboard and authorizes batches. | Owner authority must stay out of every agent's reach. |
| O4 | Optional: restrict port 7311 in your Tailscale ACL to the three machines + your phone (snippet below). | Network policy is yours to change. |
| O5 | Optional: set `RELAY_OWNER_WEBHOOK` on the board service to a private ntfy topic for blocker push alerts. | You choose where alerts go. |
| O6 | Server PC: run `deploy/windows/keep-wsl-alive-task.ps1` (elevated), enable WSL systemd (`wsl --shutdown` after the agent edits `/etc/wsl.conf`), approve the `rora-server-wsl` Tailscale node, set the PC to never sleep. | Windows-host and tailnet admin actions. |
| O7 | After the smoke test passes: post the approved Batch 4 brief on the dashboard (see "Your routine"). | Only you set the goal. |

Tailscale ACL snippet (adapt tags/hosts to your tailnet):

```json
{ "action": "accept", "src": ["tag:rora-dev", "autogroup:owner"], "dst": ["tag:rora-board:7311"] }
```

## Your routine (what replaces manual relaying)

1. **Post the brief.** Dashboard → *Start a batch from a brief*: give it an id (e.g. `B4-mobile`) and paste the task list you used to paste into three chats. All three agents get it at once with their role and start their part in parallel. (CLI: `relay admin start-batch B4-mobile brief.md`.)
2. **Watch, don't relay.** The group thread shows "android started …", each handoff with its exact commit, and who is waiting on what. When the server publishes backend/website work, the laptop agent is woken to adapt the client; when the client is ready, the iMac reviews it and builds iOS on it; when review passes, the server assembles `release/<batch>`.
3. **You are asked only for decisions.** *Waiting on you* lists:
   - **Backend live** — the combined release is ready. Because pushing to `main` auto-deploys to Railway, only you deploy it (merge `release/<batch>` to `main`, or confirm nothing server-side changed), then press **Confirm**. Phone builds start only after that, for that exact commit.
   - **Approvals** — any command Codex wants approved, with the exact command. *Approve once*, *Decline*, or *Decline + stop turn*. Nothing is approved automatically or for the rest of a session.
   - **Blockers** — a failure, a turn that ended without a handoff, an out-of-scope finding, a budget hit.
4. **Recheck.** When both phones report installs of the same combined commit, the server verifies against the brief and posts a recheck report; the batch completes and all scheduling stops. You test the app and either post the next brief or move on.

Agents coordinate how to finish *your* brief. They can't add goals; out-of-scope findings come back to you as blockers or notes in the final report.

## Dashboard

Open `http://<server tailscale ip>:7311/` from any device on your tailnet (phone included, with the Tailscale app on). Paste the admin token once; it stays in that browser tab only.

You see: controls (requested vs effective pause per agent), runners (last contact, Codex version, active task, queue), open blockers with the exact action needed, batches, task states, and the group thread with per-recipient delivery state (`pending → delivered → received → processed`). "processed" means the runner evaluated the message, not that the task succeeded.

## Controls

| Want | Dashboard | CLI (from any machine with the admin token) |
|---|---|---|
| Start a batch | Start a batch from a brief | `relay admin start-batch B4-mobile brief.md` |
| Confirm backend live | Waiting on you → Confirm | `relay admin confirm-gate B4-mobile backend-live` |
| Answer an approval | Waiting on you → Approve once / Decline | `relay admin approve <id> accept\|decline\|cancel` |
| Stop a stuck turn | Runners → Interrupt turn | `relay admin interrupt android` |
| Pause everything | Pause all | `relay admin pause global` |
| Pause one agent | Pause next to its name | `relay admin pause android` |
| Resume | Resume | `relay admin resume global` |
| Stop a batch for good | Stop batch | `relay admin stop-batch BATCH-4` |
| Start a registered task that waits on you | — | `relay admin request BATCH-4 1 b4-client-start android "start client work"` |
| Say something to all three (context only, wakes nobody) | — | `relay admin say BATCH-4 1 "heads up: ..."` |
| Mark a blocker handled | Mark resolved | `relay admin resolve <id>` |

(`relay` = `node ~/rora-relay/src/cli.js`; admin commands need `--board http://<ip>:7311` and `RELAY_ADMIN_TOKEN` or `--admin-token-file`.)

**Pause semantics.** Pause stops new turns and blocks `check_go` for builds/installs immediately. A turn already running continues to a safe boundary — nothing is killed mid-install. "Effective: draining" means a turn is still finishing; "paused (idle)" means nothing is running. To stop a running turn, interrupt it in Codex itself (`codex agents` on that machine).

**Approvals.** When Codex wants approval inside a runner-started turn, the task shows `awaiting_approval`, you get one notification, and the request appears under *Waiting on you* with the exact command. The runner relays only the decision you click, once. On the server and iMac you can alternatively answer in Codex itself (`codex agents` attaches to the same local daemon); on the Windows laptop the dashboard is the only place, because that runner owns its own app-server.

## Credentials

- Rotate one machine: on the server `node src/board.js enroll android --db ~/.local/share/rora-relay/board.sqlite --out ~/relay-enroll/android.token` (old token stops working immediately), then O2 again.
- Revoke: `node src/board.js revoke android --db ...` → that machine can no longer read or post.
- Time-limited token: add `--days 30`.
- List (no secrets): `node src/board.js identities --db ...`.

## When something goes wrong

| Symptom | What it means | Do |
|---|---|---|
| Runner "last contact" stale | Machine asleep, offline, or service stopped | Wake it / check the service log. Nothing is lost; it catches up from its cursor. |
| Blocker "turn ended without a handoff" | Codex finished but posted nothing | Read the turn in Codex; post the handoff with `relay post`, or stop the batch. |
| Blocker "failed after N side-effect items" | Something may have half-happened | Inspect the worktree/phone, then post the correct outcome or resolve after fixing. Never auto-retried. |
| Blocker "exceeded its time budget" | Turn still running past budget (e.g. Codex retrying network) | Look at it in `codex agents`; interrupt there if stuck. |
| Blocker "could not determine the outcome … after a restart" | Reconciliation could not read the Codex thread | Check the thread; post/resolve manually. |
| Blocker "revision-cycle limit" / "turn budget" | Loop guard tripped | Decide in a new manifest revision or stop. |
| `/v1/status` says 401 | Wrong/old admin token | Use the current one (O3). |

## Backup, restore, uninstall

- Backup (server): `sqlite3 ~/.local/share/rora-relay/board.sqlite ".backup ~/relay-backup-$(date +%F).sqlite"` (or stop the service and copy the file + `-wal`). Runner state lives in `~/.local/state/rora-relay/` per machine.
- Restore: stop the board, put the backup in place as `board.sqlite`, start. Runners resume from their cursors; anything newer than the backup must be re-posted.
- Uninstall a machine: stop the service (`systemctl --user disable --now rora-relay-runner` / `launchctl bootout gui/$(id -u)/com.rora.relay.runner`), `codex mcp remove rora_relay`, revoke its token on the server, delete `~/.config/rora-relay`, `~/.local/state/rora-relay`, `~/rora-relay`, `~/rora-relay-smoke`.
- Uninstall the board: `systemctl --user disable --now rora-relay-board`, back up then delete `~/.local/share/rora-relay`.
- The runner leaves the Codex app-server daemon running (it is Codex's own component). `codex app-server daemon stop` stops it.
