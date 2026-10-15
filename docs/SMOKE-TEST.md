# Cross-machine smoke test (real Codex turns) — required before Batch 4

Pass criterion: three **automatically started, real** Codex turns (laptop → iMac → server) complete the `SMOKE-1` batch with no manual relay, plus the checks below. Simulated runs (`npm test`) do not count.

After the smoke test, run one **dry-run brief** through the standard workflow before Batch 4: post a harmless brief such as "add a one-line comment to README on each of your batch branches; do not change app code; skip phone installs and report them as not done" and stop the batch after the server assembles. That exercises parallel start, incorporation and assembly on the real hosts without touching phones.

Prerequisites: all three bootstrap evidence blocks returned clean; `SMOKE-1` registered; dashboard shows three runners with recent contact.

## Run

Owner, in your own terminal (admin token from your password manager, never stored on an agent machine):

```sh
export RELAY_ADMIN_TOKEN='<paste>'      # this shell only
relay admin register-manifest manifests/smoke-test.json --board http://<ip>:7311
relay admin request SMOKE-1 1 smoke-start android "start smoke test" --board http://<ip>:7311
```

To watch each agent work, run `node ~/rora-relay/src/cli.js watch --wait` on each machine first (OWNER.md, "Watching the agents live").

To rerun after a stopped attempt, register a copy under a new batch id, for example `sed 's/"SMOKE-1"/"SMOKE-2"/' manifests/smoke-test.json > /tmp/smoke-2.json`, then use `SMOKE-2` in both commands.

Then do nothing. Watch the dashboard group thread:

1. `owner: request smoke-start` → laptop runner starts a Codex turn (`publish-fixture`) → `android: source-ready fixture-source` with a commit on `smoke/<execution-id>` of the rora-relay repo.
2. iMac runner starts a turn (`review-fixture`) → `imac: review-pass fixture-review`, same commit, hash verified.
3. Server runner starts a turn (`reconcile-smoke`) → `server: review-pass smoke-reconciled`.
4. Batch `SMOKE-1` shows `complete`; nothing further is scheduled.

If the laptop turn needs approval for `git push` (network from the sandbox), you get one blocker; approve it in Codex on the laptop — that also exercises check V3.

## Additional checks (on the real hosts, proportionate)

Register a fresh copy with `batch_id` `SMOKE-2` for checks that need an active batch.

| # | Check | How | Expected |
|---|---|---|---|
| D1 | Duplicate delivery | During SMOKE-2, after the source-ready, on the laptop: post the same source-ready again via `relay post --json` with a new dedup key and the same commit | No second iMac review turn (semantic key dedup) |
| D2 | Busy agent queues | Use the queue manifest from `test/local-e2e.js` (SMOKE-Q pattern) or request two iMac tasks back to back | Second turn starts only after the first `turn/completed` |
| D3 | Restart recovery | While the iMac review turn runs: `launchctl kickstart -k gui/$(id -u)/com.rora.relay.runner` | Log shows `reattached`; exactly one review turn |
| D4 | Global pause | `relay admin pause global`, then a request | No turn; dashboard "paused (idle)"; resume runs it once |
| D5 | Failure ≠ completion | A task whose turn ends without posting (e.g. interrupt it in `codex agents`) | Task `blocked` + one blocker, batch not complete |
| D6 | Informational doesn't wake | `relay admin say SMOKE-2 1 "hello"` | No turns |
| D7 | Wrong batch / stale revision / unauthorized sender | `relay post` from imac claiming `source-ready fixture-source`; post with `manifest_rev` 9 | 403 / 409 |
| D8 | Revoked credential | `node src/board.js revoke imac`, then `relay inbox` on the iMac; re-enroll after | 401, then works after re-enrollment |

## Assumptions this test must confirm (could not be verified without a Codex login)

| ID | Assumption | Locally verified so far |
|---|---|---|
| V1 | A real model turn started via `turn/start` on the daemon completes and emits `turn/completed` to the runner's connection | Turn start, IDs, `inProgress` state, survival across runner restart, reconcile-by-`clientUserMessageId`, interrupt — yes. Completion with a model — no. |
| V2 | Codex in the managed thread calls the `rora_relay` MCP tools (your approval settings may prompt for MCP tool calls) | Daemon starts the MCP server and lists its 5 tools — yes. A model calling them — no. |
| V3 | Approval requests in runner-started turns reach the runner and the dashboard decision is applied (all hosts); on daemon hosts, `codex agents` can also answer | Relay logic tested with the simulated daemon (request shown with exact command, nothing answered until the owner clicks, decision relayed once, session-wide approvals refused). Real Codex approval prompt — no. |
| V4 | `git push` from the laptop's sandbox works or surfaces as an approval | No |
| V5 | Codex daemon auto-update (`daemon-updater`) does not interrupt runner turns unexpectedly | No; the runner reconnects and reconciles if it does |
| V6 | Windows laptop: stdio transport with `codex.cmd`, Task Scheduler start at logon, restart reconciliation | stdio transport + restart reconciliation verified with the real Linux binary (interrupted turn → reconciled → backed-off retry). On Windows — no. |
| V7 | Server: board reachable over the private address after all SSH sessions close and after a Windows reboot | No (SERVER.md S7) |

## Evidence template (fill and keep in `docs/evidence/smoke-<date>.md`)

```text
SMOKE-1 started (owner request message id + time):
android: execution id / thread id / turn id / start time / source-ready message id / fixture commit:
imac:    execution id / thread id / turn id / start time / review-pass message id / hash verified:
server:  execution id / thread id / turn id / start time / reconciled message id:
batch complete at:
D1..D8 expected vs observed:
V1..V5 outcome:
sanitized runner log excerpts (no tokens):
```

Get IDs from `relay admin status` (tasks show `thread … turn …`) and each runner log (`dispatched <exec> … thread=… turn=…`).
