# rora-relay bootstrap — steps shared by all three machines

Referenced by `SERVER.md` (Ubuntu WSL) and `IMAC.md` (macOS). The Windows laptop follows `LAPTOP-ANDROID.md`, which has its own PowerShell versions of these steps. Do these only when your machine's injection tells you to.

## Hard rules for this bootstrap

- Do not touch the Rora repository, Rora services, deployment watchers, production data, or any phone.
- Never print, echo, `cat`, log or paste a token. Move token files with `mv`/`install`, check them with `stat`, nothing else.
- Do not stop, adopt, or modify your existing interactive Codex sessions. Session transition happens later (Batch 4), not now.
- If any step fails, stop and report it in the evidence block. Do not improvise around security steps.

## C1. Inspect and report (no changes)

```sh
uname -a; sw_vers 2>/dev/null; cat /etc/os-release 2>/dev/null | head -3
node --version          # need >= v22.13 (tested: v22.22.0)
codex --version         # tested: codex-cli 0.162.1; report yours exactly
git --version
tailscale ip -4; tailscale status --self
codex app-server daemon version   # may say not running; that is fine
```

If Node is older than 22.13, install a current Node 22 or 24 LTS via your normal package manager before continuing.
If this machine runs **native Windows** (not WSL2), stop and report: the Codex daemon's Unix-socket transport is unverified there.

## C2. Get the relay code (separate from Rora)

```sh
git clone git@github.com:<OWNER>/rora-relay.git ~/rora-relay
cd ~/rora-relay && npm ci
npm test   # local logic tests with a SIMULATED Codex; expect "passed" lines, report the summary line
```

## C3. Private configuration

```sh
mkdir -p ~/.config/rora-relay && chmod 700 ~/.config/rora-relay
cp ~/rora-relay/config.example.json ~/.config/rora-relay/config.json
chmod 600 ~/.config/rora-relay/config.json
```

Edit `~/.config/rora-relay/config.json`:

- `board_url`: `http://<server tailscale ip>:7311` (the server injection's evidence gives it).
- `role`: `server`, `android` or `imac`.
- `codex_bin`: output of `command -v codex` (absolute path; services have a minimal PATH).
- `worktrees.relay-smoke`: absolute path of the smoke clone from C4.
- Leave `worktrees.rora`, `role_brief_file`, `checkpoint_file` as they are for now (Batch 4 step).

Credential: the owner places this machine's token file privately (for example with Taildrop). Then:

```sh
install -m 600 <received-token-file> ~/.config/rora-relay/token && rm <received-token-file>
stat -c '%a %n' ~/.config/rora-relay/token 2>/dev/null || stat -f '%Lp %N' ~/.config/rora-relay/token   # must show 600
```

## C4. Smoke-test worktree (relay repo only, never Rora)

```sh
git clone git@github.com:<OWNER>/rora-relay.git ~/rora-relay-smoke
```

The smoke fixture is committed to `smoke/<execution-id>` branches of the **rora-relay** repo, so it is retrievable from every machine by exact commit.

## C5. Register the agent tools with Codex

```sh
codex mcp add rora_relay --env RELAY_CONFIG=$HOME/.config/rora-relay/config.json -- node $HOME/rora-relay/src/mcp.js
codex mcp list   # rora_relay should be listed and enabled
```

Verified on codex-cli 0.162.1: the app-server daemon starts this server and discovers its five tools.

## C6. Check, then start the runner service

```sh
cd ~/rora-relay && node src/cli.js doctor
```

Every check should be `"ok": true` except possibly the daemon (the runner starts it). Then install the service from your machine-specific injection and confirm the runner appears on the dashboard (owner checks) or via its log line `connected to codex app-server <version>`.

Do not change your Codex sandbox or approval settings for this. The runner uses them unless this machine's relay config sets `"codex_full_access": true` (owner's choice, see OWNER.md). It never answers approval prompts on its own.
