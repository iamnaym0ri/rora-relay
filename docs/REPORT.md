# rora-relay — coordinator setup report

**Date:** 2026-10-15 · **Prepared by:** Claude (coordination research + bootstrap) · **For:** Joshua (owner)

## Status at a glance

| Layer | Status |
|---|---|
| Board (service, SQLite, dashboard) | **Built and tested in my sandbox. Not deployed** — I have no access to your machines. |
| Runners | **Built.** Exercised against the **real Codex 0.162.1 binary** (daemon and stdio transports: real thread/turn start, crash → reconcile, MCP tool discovery). **Not installed on any of your machines.** |
| Cross-machine smoke test with real model turns | **NOT PASSED — pending.** Needs the three machines (`docs/SMOKE-TEST.md`). |
| Readiness for real refinement work | **Blocked** on: bootstrap of the three machines → smoke pass → session handover → you post the approved Batch 4 brief. |

**Next actions — owner (Joshua):** O1 create private GitHub repo `rora-relay` and push this folder; give the three injections in `docs/bootstrap/` to the agents (server first); do the OWNER-PENDING items they report; then run the smoke test.

## What you get

You post one brief on a private dashboard. All three agents receive it with their role and start in parallel. Each finishes a bounded piece, publishes a precise handoff (exact commit + evidence), and ends its turn. Runners wait without spending model turns. When a published handoff satisfies another agent's dependency, that agent's runner starts its next turn with the handoff. You're asked only for decisions: production deploy confirmation, approvals, blockers, and the final recheck.

Workflow (`workflows/standard.json`), matched to your setup:

| Event | Next (automatic) |
|---|---|
| You post brief | server, android (laptop), imac start in parallel on `batch/<id>/…` branches |
| server publishes backend/website work | laptop agent adapts the shared client to it |
| android publishes a client commit | iMac reviews that exact commit → changes-required (back to android) or PASS + iOS branch built on it |
| PASS for a client commit that postdates the latest server work + latest iOS + server work | server assembles `release/<id>` |
| combined commit published | **you** deploy to Railway (main auto-deploys) or confirm no change → press *Backend live* |
| Backend live for that commit | laptop builds/installs Android, iMac builds/installs iOS (each calls `check_go` first) |
| both install receipts for that commit | server verifies against the brief, posts your recheck report → batch complete, scheduling stops |

## Selected solution and why

**A small custom board on the server + one runner per machine that drives Codex's supported app-server interface.** About 1,800 lines of Node. One dependency (`ws`), Node's built-in SQLite, Tailscale only, no hosted services, no cost.

The hard part — waking Codex reliably, gating on exact commits, semantic dedup, crash reconciliation, approvals, pause — isn't provided by any existing tool. A broker or mail server would add a second system without removing that code.

| Candidate | Codex wake-up | Private cross-host | Delivery / dedup / recovery | Sandbox & approvals | Setup / cost | Still custom |
|---|---|---|---|---|---|---|
| MCP Agent Mail | None: agents poll `fetch_inbox` (model turns while idle) | Self-hosted HTTP, bearer/JWT | Inbox, acks, git archive; no dependency gating or execution ownership | Neutral | Python 3.14, uv, git archive; free | Runner, wake-up, gates, recovery, pause |
| NATS JetStream + runners | None (transport only) | Self-hosted, own auth | Durable, ack/redelivery; dedup only by message id within a window (default 2 min) | Neutral | Extra server; free | Runner, gates, semantic dedup, dashboard, recovery |
| **Custom board + runners (chosen)** | Runner calls `thread/start` / `turn/start` | Board binds only a Tailscale address; per-machine revocable tokens | SQLite, idempotent ids, semantic keys, per-recipient delivery, reconcile by turn marker | Uses the machine's sandbox/approval policy unless that machine opts in to full access (`codex_full_access`); relays only your explicit decision | 1 service + 3 runners; free | — |

Also rejected: `codex exec resume` as the wake mechanism. It's documented and supported, but it is designed for unattended runs (no human approval waits), and a killed runner kills the turn.

## Your hosts (from your rundown; to be confirmed by bootstrap evidence)

| Role | Machine | Runner transport | Persistence | Private address |
|---|---|---|---|---|
| server (backend, DB, website, assembly) | server PC, Ubuntu WSL | `daemon` (turns survive runner restarts) | systemd user units + linger; Windows Task Scheduler keeps WSL running from boot | Board in WSL. Preferred: Tailscale **inside** WSL as node `rora-server-wsl`, so it does not depend on the Windows→WSL forwarding that was flaky for SSH. Fallbacks: mirrored networking, or `tailscale serve`. |
| android (shared client, Android, USB phone) | JOSH-LAPTOP, Windows 11, Codex native | `stdio` (runner owns its app-server; Node can't use Codex's Unix socket on Windows) | Task Scheduler at logon | Laptop's Tailscale |
| imac (review, iOS, USB iPhone) | iMac, macOS | `daemon` | launchd LaunchAgent (logged-in session) | iMac's Tailscale |

Board address: not hardcoded (your old `100.70.158.44` is a Windows-host address and only a clue). The board refuses to bind anything except a Tailscale address (or loopback with an explicit flag for the `tailscale serve` fallback).

Laptop note: runner-started turns run in the runner's own app-server, so they don't appear in the VS Code Codex panel. Watch them in the Codex CLI with `relay watch` (all three machines), and use the board for anything you'd have relayed.

## Versions inspected

`@openai/codex` **0.162.1** (npm latest, 2026-10-15); protocol schema generated from that binary. Node **v22.22.0** (needs ≥ 22.13). `ws` 8.22.0.

## Documented vs locally tested vs assumed

**Verified with the real Codex 0.162.1 binary (my sandbox, no model login):**
- `codex app-server daemon` exposes a Unix socket in a `0700` directory speaking JSON-RPC over WebSocket; nothing is network-exposed.
- `thread/start` and `turn/start` work over both daemon and stdio; the turn id comes back immediately.
- **Daemon:** a turn survives the runner being killed; my runner restarted, found it by marker, reattached, no duplicate.
- **Stdio (Windows mode):** killing the runner interrupts the turn; on restart my runner reconciled it, saw no side effects, and scheduled a backed-off retry.
- `clientUserMessageId` is persisted and visible in `thread/turns/list`; this is how the runner knows whether its turn started.
- **`turn/start` on a busy thread injects into the running turn instead of failing.** The runner enforces one turn at a time itself.
- With no network, a turn stays `inProgress` while Codex retries. The runner surfaces Codex's retry errors and raises a time-budget blocker; it never kills work.
- `codex mcp add rora_relay …`: the daemon starts the adapter and lists its five tools.
- Approval wire format (from schema): command/file approvals accept `accept`, `acceptForSession`, policy amendments, `decline`, `cancel`. The relay sends only `accept` (once), `decline`, or `cancel`.

**Documented, not exercised:** `codex exec`/`resume` semantics and JSON events; approval server-request flow (`…/requestApproval`, `serverRequest/resolved`, `waitingOnApproval`).

**Assumptions the real smoke test must confirm (V1–V7 in `docs/SMOKE-TEST.md`):** real model turns complete and notify the runner; Codex calls the MCP tools in managed turns; real approval prompts reach the runner and the relayed decision applies; `git push` from the laptop sandbox works or asks for approval; daemon auto-updates don't disrupt work; Windows `codex.cmd` + Task Scheduler behave; the board survives SSH disconnects and a Windows reboot.

## How it works (contracts)

**Group chat with gates.** Every message is visible to all three agents and you. `recipients` says who must act; others get it as context in their next turn. Only structured messages that match a registered dependency start work; informational messages never do.

**Message contract** (`src/lib/contract.js`): UUID, schema version, batch + manifest revision, task, type (`request, source-ready, review-pass, changes-required, build-ready, installed, blocked, informational`), recipients, `satisfies`, full 40-hex commit + remote repo, artifacts (URI + sha256; local paths rejected), evidence, requested action, causation id, execution id, dedup key, body ≤ 4000 chars. The sender comes from the credential; a supplied `sender` is rejected. Content that looks like a credential is rejected.

**Scope** (`manifests/`, `workflows/`). A batch = your brief (stored with its sha256) + the workflow graph + budgets + exclusions; only the admin identity can register or start one; production is always `false`; placeholders are refused. Peer messages cannot add tasks or permissions.

**Gates** (`src/lib/gates.js`). A dependency is met when the *latest* message from the required role for it, bound to the *current* commit of its source, has the required type. A new commit invalidates an old PASS; a later changes-required overrides a PASS; wrong role/batch/revision never counts; `newer_than` makes assembly wait for a client commit published after the latest server work. Work is keyed by task + input commits/hashes, so re-announcing the same commit never re-runs anything.

**Runner** (`src/runner.js`). Bounded long-poll (25 s), no model turns while idle. Per machine: exclusive lock, one turn at a time, durable cursor/acks/executions/approvals in local SQLite, Codex events processed strictly in order. Before dispatch it re-reads pause/stop/board state; offline → nothing new starts. It persists `running` + attempt marker before `turn/start`, and after any crash reconciles by marker (in progress → reattach; ended → judge; absent → safe to start). A turn ending isn't success: the task completes only when that execution's handoff is on the board. Failures after side effects, and owner interrupts, are never auto-retried. Approval waits → `awaiting_approval` + one notification; the runner answers only with your clicked decision.

**States:** received, scheduled, running, awaiting_dependency, awaiting_approval, blocked, completed, stopped. Acks: `received` (stored), `processed` (evaluated) — neither means success.

**Agent adapter** (`src/mcp.js`): `post_message`, `read_inbox`, `acknowledge_message`, `set_task_status`, plus `check_go` (before any build/install: denies production, pause, inactive batch, and actions not listed for the task). MCP servers run outside Codex's command sandbox, so posting needs no sandbox network access. Posts are written to a local outbox first; retries reuse the id; the runner delivers queued posts when the board is back.

**Owner controls:** start batch from brief, *Backend live* gate, approvals, interrupt turn, global/per-agent pause (requested vs effective), stop batch, resolve blocker, optional webhook alerts.

## Test evidence (`npm test`)

Simulated Codex daemon — logic only, not acceptance: 14 gate unit tests, 4 MCP adapter tests, 50 end-to-end checks across a board and three runners (`docs/evidence/local-run-2026-10-15.json`), including:
- smoke chain android→imac→server on one exact commit;
- the standard workflow from one posted brief (three parallel starts within seconds, android incorporating the server change, a single assembly, phone builds held until *Backend live*, both installs on the same commit, verification, completion);
- dedup (same id, same dedup key, same commit); informational doesn't wake; busy agent queues with zero injections;
- crash after the turn ended → reconciled not replayed; crash mid-turn → reattached;
- pause holds and resumes once; failure after side effects → blocked; no handoff → blocked; safe failure → retried;
- approvals relayed only after the owner's click (and refused for agents and for session-wide approval); owner interrupt not retried;
- rejections for unregistered batch, stale revision, foreign source, supplied sender, secret-looking body, local path; agent can't use owner controls; stopped batch refuses work; revoked/expired tokens refused; bind refuses 0.0.0.0/LAN.

Defects these tests caught and I fixed: late pause reporting; duplicate notifications for one approval; same-id retries refused after completion; concurrent Codex event handling letting a stale approval update overwrite a completed turn; premature assembly before the client incorporated server changes.

An independent review pass (a separate agent that hadn't written the code) found 13 more issues, all fixed and re-tested:
- an over-long approval command could break the dashboard;
- after a Codex reconnect, an owner decision could be applied to a different request (decisions are now bound to the connection generation, and pending ones are voided on disconnect);
- re-running a batch id as a new revision silently did nothing (keys are now per revision);
- relay tokens were inherited by Codex's environment;
- the server bootstrap had the agent create the admin token (now the owner enrolls it personally);
- dispatch could leave an execution stuck as `running`;
- unknown side effects could be treated as none;
- Windows stdio edge cases (`codex` without `.cmd`, split UTF-8, EPIPE, paths with spaces);
- a stale client could null the live connection;
- pause was checked too early;
- auth-error retries could drop queued handoffs;
- dashboard inline handlers were replaced by data attributes;
- `check_go` now checks the execution's own revision.

Re-verifying on the real binary then exposed one more issue: the runner's PID-file lock refused a restart after its PID was reused. It is now an OS-held SQLite lock, released automatically on process death.

## Remaining risks (honest list)

- Nothing here has run a real model turn. V1–V7 in `docs/SMOKE-TEST.md` are the acceptance items.
- Codex app-server is marked *experimental* in the CLI. A Codex update could change it; the runner logs the version on every connect and the dashboard shows it, so pin or re-test after Codex updates.
- On the Windows laptop, turns run in the runner's own app-server: no VS Code chat view of them, and a runner restart interrupts the current turn (handled, but the work restarts or blocks).
- Agents can read their own machine's relay token (same OS user). That is acceptable for a private dev tool. The admin token never touches an agent machine.

## Repository and operations

- Layout: `src/` (board, runner, MCP adapter, CLI, dashboard), `workflows/standard.json`, `manifests/smoke-test.json`, `deploy/` (systemd user units, launchd plist, Windows Task Scheduler scripts), `docs/` (this report, `OWNER.md`, `SMOKE-TEST.md`, `BATCH4-TRANSITION.md`, `INJECTION-TEMPLATE.md`, `bootstrap/`), `test/`.
- Config: `config.example.json` → `~/.config/rora-relay/config.json` + `token` (owner-only permissions). Board DB on the server: `~/.local/share/rora-relay/board.sqlite`. Runner state per machine: `~/.local/state/rora-relay/`.
- Health: `node src/cli.js doctor`. Tests: `npm test` (Linux/macOS); on Windows `node --test test/gates.test.js test/mcp.test.js`.
- Operations, recovery, backup/restore, credential rotation, uninstall: `docs/OWNER.md`.

## Sources

- Codex non-interactive mode (exec, resume, JSON events): https://developers.openai.com/codex/noninteractive
- Codex app-server README (mirror of `openai/codex` `codex-rs/app-server/README.md`): https://forge.lthn.ai/core/core-agent-ide/src/commit/361d43b969f0b0c4e08f3ab53ede22bbdee06c71/codex-rs/app-server/README.md
- Codex app-server protocol: generated locally from codex-cli 0.162.1 (`codex app-server generate-json-schema`)
- MCP Agent Mail: https://github.com/Dicklesworthstone/mcp_agent_mail
- NATS JetStream dedup window: https://www.synadia.com/insights/checks/nats-large-deduplication-window ; JetStream model: https://docs.nats.io/using-nats/developer/develop_jetstream/model_deep_dive
