# Injection for the LAPTOP (Android) Codex agent — Windows 11, native — rora-relay bootstrap

**Batch:** relay-bootstrap · **From:** coordinator (Claude) via owner · **Scope:** install this laptop's runner and agent tools. No Rora changes, no phone operations.

This laptop runs the **android** role locally. It also shows SSH terminals into the server, but those are the server's processes, not yours — install only for this Windows environment. Do the steps in PowerShell, return the evidence block, end your turn.

Hard rules: don't touch the Rora repo, Rora services, production, or the phone; never display a token; don't stop or modify your existing interactive sessions; if a step fails, stop and report it.

## L1. Inspect (no changes)

```powershell
[System.Environment]::OSVersion.VersionString; $env:COMPUTERNAME
node --version          # need >= v22.13
where.exe codex; codex --version
git --version
tailscale ip -4; tailscale status --self
adb devices             # report serials redacted to the last 4 characters
```

Confirm Codex for Android work runs natively on Windows (not WSL). If it actually runs in WSL, stop and report — the setup differs.

## L2. Install code

```powershell
git clone git@github.com:<OWNER>/rora-relay.git $HOME\rora-relay
cd $HOME\rora-relay; npm ci
node --test test/gates.test.js test/mcp.test.js     # report the pass/fail summary (the full e2e test is Linux/macOS only)
```

## L3. Private configuration

```powershell
New-Item -ItemType Directory -Force "$HOME\.config\rora-relay" | Out-Null
Copy-Item config.example.json "$HOME\.config\rora-relay\config.json"
```

Edit `config.json` (use forward slashes or escaped backslashes in paths):

- `"role": "android"`, `"board_url": "http://<board address>:7311"` (from the server evidence)
- `"codex_transport": "ws"`: on native Windows the runner starts its own `codex app-server` on `ws://127.0.0.1:7319` (loopback, token-protected), so `relay watch` can attach a Codex CLI to it. Change the port with `"codex_ws_port"`.
- `"codex_full_access": true` only if the owner wants runner-started turns to run without approval prompts or a sandbox (see OWNER.md, "Full access").
- `"codex_bin"`: the full path printed by `where.exe codex` (e.g. `C:/Users/<you>/AppData/Roaming/npm/codex.cmd`)
- `"state_dir": "~/.local/state/rora-relay"`, `worktrees.relay-smoke`: `C:/Users/<you>/rora-relay-smoke`

Restrict the folder to your account (Windows equivalent of chmod 700):
```powershell
icacls "$HOME\.config\rora-relay" /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)F"
```

Token: the owner delivers `android.token` privately (Taildrop arrives in Downloads). Move it without displaying it:
```powershell
Move-Item "$HOME\Downloads\android.token" "$HOME\.config\rora-relay\token"
```

## L4. Smoke worktree + agent tools

```powershell
git clone git@github.com:<OWNER>/rora-relay.git $HOME\rora-relay-smoke
codex mcp add rora_relay --env RELAY_CONFIG=$HOME\.config\rora-relay\config.json -- node $HOME\rora-relay\src\mcp.js
codex mcp list
node src\cli.js doctor
```

## L5. Start the runner at logon (Task Scheduler)

```powershell
powershell -ExecutionPolicy Bypass -File $HOME\rora-relay\deploy\windows\install-runner-task.ps1
```

Expected log line: `connected to codex app-server <version> via ws (started server)`. After a runner restart it says `(reused server)`.

Notes for the owner:
- Runner-started turns run in the runner's own Codex app-server, not in the VS Code Codex panel (it runs a private app-server that nothing else can reach). To watch them live, run `node $HOME\rora-relay\src\cli.js watch --wait` in a terminal (the VS Code terminal works). It opens the Codex CLI on the managed session.
- The app-server outlives a runner restart, so a running turn continues and the restarted runner reattaches. After a reboot the server is new, and an interrupted turn is reconciled: retried only if nothing had been changed yet, otherwise you get a blocker.
- Without full access, command and file approvals from runner-started turns appear on the dashboard (**Approve once / Decline / Decline + stop**). Other kinds of prompts, such as approving a tool call, cannot be answered there. You get a blocker telling you to interrupt the turn. Nothing is approved automatically.
- The laptop must be awake and logged in for Android work and USB installs. Report the sleep setting (`powercfg /query SCHEME_CURRENT SUB_SLEEP STANDBYIDLE`).

## Evidence to return

```text
RELAY-BOOTSTRAP EVIDENCE — android (Windows laptop)
Windows version / computer name:
node / codex (path + version) / git versions:
Codex for Android work runs: native Windows / WSL
tailscale ip:                 board /healthz reachable: yes/no
node --test summary:
`codex mcp list` shows rora_relay: yes/no
`node src\cli.js doctor` summary:
scheduled task state + last 5 log lines (no secrets):
sleep policy while plugged in:
adb devices (last 4 of serial only):
problems / deviations:
```
