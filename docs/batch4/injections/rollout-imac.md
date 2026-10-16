# Injection: relay rollout, iMac (after the Batch 4 setup injection)

This follows the Batch 4 setup injection (`injections/imac.md`). If that is not finished, finish it first and return its evidence block too.

The owner approved this relay update. Scope: fast-forward the relay service checkout to the rollout revision, then refresh **only the runner** at an idle boundary. The owner's alarm runs on the laptop only, so nothing is installed here.

**Do not:**
- start Batch 4 or post to the board;
- touch Rora or the iPhone;
- restart the shared Codex daemon;
- change the LaunchAgent definition, token permissions, MCP registration or Node.

If any check fails, stop and report.

```sh
N=~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node
cd ~/rora-relay
git branch --show-current                                    # must be: main (otherwise stop and report)
git status --porcelain                                       # must print nothing (otherwise stop and report)
git fetch origin
git merge --ff-only origin/main
git rev-parse HEAD                                           # record (the rollout revision)
git merge-base --is-ancestor 78de0ac5d16e033455cedbdcf17db0c98047aaf4 HEAD && echo fix-included
git diff --stat 8a9a735 HEAD -- src                          # expect only src/board.js, src/runner.js, src/ops.js, src/mcp.js, src/cli.js
$N ~/rora-relay-b4-context/docs/batch4/tools/role-files.js check   # runner.idle must be true; role brief still matches
pgrep -fl 'codex app-server' ; pgrep -fl 'rora-relay/src/runner.js'   # BEFORE
launchctl kickstart -k gui/$(id -u)/com.rora.relay.runner       # the runner job only
sleep 20; tail -5 "$(plutil -extract StandardOutPath raw ~/Library/LaunchAgents/com.rora.relay.runner.plist)"
#   expect "connected to codex app-server 0.163.0 via daemon, full access for managed threads"
pgrep -fl 'codex app-server' ; pgrep -fl 'rora-relay/src/runner.js'   # AFTER: daemon PID(s) unchanged; exactly one runner
$N ~/rora-relay/src/cli.js doctor                            # all ok, "worktree rora" ok
```

## Return this evidence block (no secrets)

- Relay HEAD after the fast-forward, and the `src` diff stat.
- The `role-files.js check` JSON.
- The runner: old and new PID, and the log lines.
- The daemon PID(s) before and after.
- The doctor summary.
- Confirmation that nothing was posted to the board.
