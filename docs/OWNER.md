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

1. **Post the brief.** Dashboard → *New batch*: give it an id (e.g. `B4-mobile`) and paste the task list you used to paste into three chats. All three agents get it at once with their role and start their part in parallel. (CLI: `relay admin start-batch B4-mobile brief.md`.)
2. **Watch, don't relay.** The group thread shows "android started …", each handoff with its exact commit, and who is waiting on what. When the server publishes backend/website work, the laptop agent is woken to adapt the client; when the client is ready, the iMac reviews it and builds iOS on it; when review passes, the server assembles `release/<batch>`.
3. **You are asked only for decisions.** *Owner attention* lists:
   - **Backend live** — the combined release is ready. Because pushing to `main` auto-deploys to Railway, only you deploy it (merge `release/<batch>` to `main`, or confirm nothing server-side changed), then press **Confirm**. Phone builds start only after that, for that exact commit.
   - **Approvals** — any command Codex wants approved, with the exact command. *Approve once*, *Decline*, or *Decline + stop turn*. Nothing is approved automatically or for the rest of a session.
   - **Blockers** — a failure, a turn that ended without a handoff, an out-of-scope finding, a budget hit.
4. **Recheck.** When both phones report installs of the same combined commit, the server verifies against the brief and posts a recheck report; the batch completes and all scheduling stops. You test the app and either post the next brief or move on.

Agents coordinate how to finish *your* brief. They can't add goals; out-of-scope findings come back to you as blockers or notes in the final report.

## Dashboard

Open `http://<server tailscale ip>:7311/` from any device on your tailnet (phone included, with the Tailscale app on). Paste the admin token once; it stays in that browser tab only.

The message board is the center of the workspace. Select a batch revision in the left navigation, inspect all three participants above the feed, and use **Owner attention** for approvals, blockers, and Backend live confirmations across all batches. **New batch** opens the brief composer; closing it keeps your draft in the tab. **Batch details** contains the full brief and Stop batch. Each participant's **Details** opens runner state, waiting tasks, and Interrupt turn.

Filter the feed by participant, event type, or a task link. Expand a handoff for its exact source, evidence, artifacts, full message, and per-recipient delivery state (`pending → delivered → received → processed`). "processed" means the runner evaluated the message, not that the task succeeded. Reply links use the supplied causation ID. Source ready, review passed, build ready, installed, and owner confirmation remain separate events.

Updates arrive every ten seconds. Reading position, open details, filters, focus, and unsent drafts survive updates; new activity follows only when you are already at the end. Otherwise use the new-activity button. On small screens, navigation and owner attention open in drawers, with global pause and the attention count in the top bar. The board returns the latest 200 messages, 100 task states, and 20 batch revisions; previously received messages, receipts, and batches stay in the tab until reload. Older cached entries reflect their last received state.

## Controls

| Want | Dashboard | CLI (from any machine with the admin token) |
|---|---|---|
| Start a batch | New batch → Post brief & start all three | `relay admin start-batch B4-mobile brief.md` |
| Confirm backend live | Owner attention → Confirm Backend live | `relay admin confirm-gate B4-mobile backend-live` |
| Answer an approval | Owner attention → Approve once / Decline | `relay admin approve <id> accept\|decline\|cancel` |
| Stop a stuck turn | Participant Details → Interrupt turn | `relay admin interrupt android` |
| Pause everything | Pause all | `relay admin pause global` |
| Pause one agent | Pause next to its name | `relay admin pause android` |
| Resume | Resume | `relay admin resume global` |
| Stop a batch for good | Batch details → Stop batch | `relay admin stop-batch BATCH-4` |
| Start a registered task that waits on you | — | `relay admin request BATCH-4 1 b4-client-start android "start client work"` |
| Say something to all three (context only, wakes nobody) | — | `relay admin say BATCH-4 1 "heads up: ..."` |
| Mark a blocker handled | Mark resolved | `relay admin resolve <id>` |

(`relay` = `node ~/rora-relay/src/cli.js`; admin commands need `--board http://<ip>:7311` and `RELAY_ADMIN_TOKEN` or `--admin-token-file`.)

**Pause semantics.** Pause stops new turns and blocks `check_go` for builds/installs immediately. A turn already running continues to a safe boundary — nothing is killed mid-install. "Stopping at a safe boundary" means a turn is still finishing; "Paused · idle" means nothing is running. Use participant **Details → Interrupt turn** to request an interruption, or interrupt it in Codex (`codex agents` on that machine).

**Approvals.** When Codex wants approval inside a runner-started turn, the task shows `awaiting_approval`, you get one notification, and command or file requests appear under *Owner attention* with the exact command. The runner relays only the decision you click, once. Other prompt types (for example approving a tool call) cannot be answered from the dashboard; you get a blocker that says so, and the fix is **Interrupt turn**. With full access on, none of these prompts occur.

## Watching the agents live

Each runner keeps one Codex session per batch. On each machine, open a terminal (the VS Code terminal works) and run:

```sh
node ~/rora-relay/src/cli.js watch --wait
```

It opens the Codex CLI on that machine's managed session as soon as its first turn starts. Every turn the runner starts streams there live, the same way your own Codex sessions do: commands and their output, file edits, messages. Leave it open; when the agent finishes a task it posts its handoff to the board, and the next agent's runner starts that agent's turn. A new batch has a new session, so run `watch` again for it. Typing into the watched session steers the agent mid-turn; leave it to the board unless you mean to.

The VS Code Codex panel cannot show these turns: it runs its own private Codex process that nothing else can reach. On the server and iMac `watch` attaches to the shared local Codex daemon. On the Windows laptop it attaches to the runner's own Codex app-server on `ws://127.0.0.1:7319`, which requires a token kept next to the relay config.

## Full access

By default a runner-started turn uses that machine's Codex sandbox and approval settings, so it may stop and wait for approvals. To let the agents work through a batch without approval prompts, set this in the machine's `~/.config/rora-relay/config.json` and restart its runner:

```json
"codex_full_access": true
```

Managed threads then start with `approvalPolicy: never` and `sandbox: danger-full-access`. This affects only the runner's own sessions, not your interactive Codex sessions or your global Codex config. Doctor and the runner's heartbeat show which mode is in effect.

Know what this gives up. An agent with full access can run any command as your user without asking, including `git push` to the Rora `main` branch, which deploys to production. The manifest's exclusions and `check_go` are instructions the agent follows, not enforcement. If that matters for a batch, protect `main` on GitHub (require a pull request) so only you can update it.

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
