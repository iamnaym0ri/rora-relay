# Injection: relay rollout and owner alarm, laptop (after the Batch 4 setup injection)

This follows the Batch 4 setup injection (`injections/laptop.md`). If that is not finished, finish it first and return its evidence block too.

The owner approved this relay update and the laptop alarm. Scope:
1. Fast-forward the relay service checkout to the rollout revision, then refresh the runner at an idle boundary.
2. Install the owner-attention notifier and run one audible test **while the owner is at the laptop**.

**Do not:**
- start Batch 4 or post to the board;
- touch Rora, the phone, the `codex app-server` on `127.0.0.1:7320`, the relay token or ACLs, Node, MCP registration, or the runner's scheduled task definition;
- change the Windows volume.

If any check fails, stop and report.

## 1. Update the relay service checkout (fast-forward only)

```powershell
cd $HOME\rora-relay
git branch --show-current                                    # must be: main (otherwise stop and report)
git status --porcelain                                       # must print nothing (otherwise stop and report)
git fetch origin
git merge --ff-only origin/main
git rev-parse HEAD                                           # record (the rollout revision)
git merge-base --is-ancestor 78de0ac5d16e033455cedbdcf17db0c98047aaf4 HEAD; "fix included: $LASTEXITCODE"   # 0
git diff --stat 8a9a735 HEAD -- src                          # expect only src/board.js, src/runner.js, src/ops.js, src/mcp.js, src/cli.js
node $HOME\rora-relay-b4-context\docs\batch4\tools\role-files.js check   # role brief still matches; worktree still clean
```

The context checkout and the role brief do not change.

## 2. Refresh the runner at an idle boundary (loads the new runner code)

```powershell
node $HOME\rora-relay-b4-context\docs\batch4\tools\role-files.js check   # runner.idle must be true; otherwise stop and report
$ws = { Get-CimInstance Win32_Process | ? { $_.CommandLine -like '*app-server --listen ws://127.0.0.1:*' } | Select ProcessId, CreationDate }
& $ws                                                        # BEFORE
$r = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? { $_.CommandLine -like '*rora-relay*runner.js*' }); $r | Select ProcessId   # exactly one
Stop-Process -Id $r[0].ProcessId
Start-Sleep 3; Start-ScheduledTask rora-relay-runner; Start-Sleep 30
Get-Content $HOME\.local\state\rora-relay\runner.log -Tail 5   # "connected to codex app-server 0.162.1 via ws (reused server), full access …"
& $ws                                                        # AFTER: the same ProcessId and CreationDate
node $HOME\rora-relay\src\cli.js doctor                      # all ok, "worktree rora" ok
```

## 3. Owner-attention notifier

It is read-only toward the board and uses this laptop's existing relay credential. No new secret.

```powershell
$N = "$HOME\rora-relay\deploy\windows\notifier"
powershell -NoProfile -ExecutionPolicy Bypass -File "$N\rora-relay-notifier.ps1" -Check     # expect: "feed ok: … events, … still open, dashboard http://100.101.215.2:7311/"
```

**Audible test.** Do this with the owner present. Tell them a TEST alarm will ring for up to 60 s, and that they should click **"I heard it (acknowledge)"** when they hear it.

```powershell
Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$N\rora-relay-notifier.ps1`" -Test" -Wait
Get-Content "$env:LOCALAPPDATA\rora-relay-notifier\test-result.txt"        # "heard-and-acknowledged <time>"
Get-Content "$env:LOCALAPPDATA\rora-relay-notifier\notifier.log" -Tail 4
```

- If `test-result.txt` is missing, the log says "TEST not acknowledged within 3 minutes". Report it, and report whether the window appeared.
- Do not raise or change the volume yourself; tell the owner if the laptop is muted.

**Install the logon task and start it:**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$N\install-notifier-task.ps1"   # TaskName rora-relay-notifier, State Running
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | ? { $_.CommandLine -like '*rora-relay-notifier.ps1*' } | Select ProcessId   # exactly one
Get-Content "$env:LOCALAPPDATA\rora-relay-notifier\notifier.log" -Tail 3       # "notifier started (board http://100.101.215.2:7311, …)"
```

## Return this evidence block (no secrets)

- Relay HEAD after the fast-forward, the `src` diff stat, and the `role-files.js check` JSON.
- Runner: old and new PID, the log lines, the app-server PID and CreationDate before and after, the doctor summary.
- Notifier:
  - the `-Check` output;
  - the test result line, and the owner's own words on whether they heard it;
  - the task state, the notifier PID and the last log lines.
- Confirmation: nothing posted to the board; volume not changed.
