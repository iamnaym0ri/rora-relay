# Injection for the SERVER Codex agent (Ubuntu WSL on the server PC) — rora-relay bootstrap

**Batch:** relay-bootstrap · **From:** coordinator (Claude) via owner · **Scope:** install the private board + server runner inside your WSL environment. No Rora changes, no Railway/production changes, no changes to the existing SSH forwarding.

You will host a small development-only coordination board and your own runner. Shared steps are in `docs/bootstrap/COMMON.md`. Do the steps, return the evidence block, end your turn. Some steps need the owner on the Windows host; mark them `OWNER-PENDING` instead of guessing.

## S1. Inspect (no changes)

```sh
uname -a; cat /etc/os-release | head -3; whoami; hostname
node --version; codex --version; git --version
ps -p 1 -o comm=                       # "systemd" if WSL systemd is enabled
cat /etc/wsl.conf 2>/dev/null
ip -4 addr | grep -E "inet (100\.|172\.|10\.|192\.)"
command -v tailscale && tailscale ip -4 && tailscale status --self
```

Report whether a `100.x` address is visible **inside WSL**. Historically Tailscale ran on the Windows host and SSH reached WSL through a Windows forwarding rule that was intermittently unreliable. The board must not depend on that forwarding path.

## S2. Give the board a reliable private address (pick the first that works; report which)

**A (preferred): Tailscale inside WSL as its own node.** Independent of Windows port forwarding.
```sh
curl -fsSL https://tailscale.com/install.sh | sh        # if you are not allowed to install packages: OWNER-PENDING
sudo tailscale up --hostname rora-server-wsl             # prints a login URL -> OWNER-PENDING: owner approves the node
tailscale ip -4                                          # board address
```
Requires WSL systemd (S3). The existing Windows-host Tailscale node and SSH setup stay as they are.

**B: WSL mirrored networking** (owner edits `%UserProfile%\.wslconfig` on Windows: `[wsl2]` `networkingMode=mirrored`, then `wsl --shutdown`). Then the Windows Tailscale `100.x` address appears in `ip addr` inside WSL and the board binds it. OWNER-PENDING.

**C (fallback): `tailscale serve` on the Windows host** forwarding tailnet TCP 7311 to the board on WSL loopback (`node src/board.js serve --bind 127.0.0.1 --allow-loopback`, Windows: `tailscale serve --bg --tcp 7311 tcp://localhost:7311`). Uses Windows→WSL localhost forwarding, the path that was flaky for SSH; use only if A and B are impossible.

## S3. Persistence without any open SSH session

```sh
# WSL systemd (one time; needs `wsl --shutdown` from Windows afterwards -> OWNER-PENDING)
printf '[boot]\nsystemd=true\n' | sudo tee -a /etc/wsl.conf
loginctl enable-linger "$USER"          # user services run without a login session
```

Owner, on the Windows host (elevated PowerShell): run `deploy/windows/keep-wsl-alive-task.ps1` (adjust distro name / Linux user first). It starts the distro at Windows boot and keeps it running when nobody is connected. Also set the Windows power plan to never sleep.

## S4. Install code + identities (COMMON C2, then:)

```sh
mkdir -p ~/.local/share/rora-relay && chmod 700 ~/.local/share/rora-relay
cd ~/rora-relay
DB=~/.local/share/rora-relay/board.sqlite
mkdir -p ~/relay-enroll && chmod 700 ~/relay-enroll
for r in server android imac; do node src/board.js enroll $r --db $DB --out ~/relay-enroll/$r.token; done
node src/board.js identities --db $DB      # roles + dates only
```

Tokens go to files (mode 600) and are never printed. Do not open them. After COMMON C3 creates `~/.config/rora-relay/`:
```sh
install -m 600 ~/relay-enroll/server.token ~/.config/rora-relay/token && rm ~/relay-enroll/server.token
```
Leave `android.token` and `imac.token` for the owner (OWNER.md, O2). **Do not create the admin identity** — the owner enrolls it in their own terminal (O3), so no agent ever holds owner authority.

## S5. Board service, bound to the private address only

```sh
mkdir -p ~/.config/systemd/user
BIND=$(tailscale ip -4 | head -1)     # option A/B; for option C use 127.0.0.1 and add --allow-loopback to ExecStart
sed "s/100.x.y.z/$BIND/" deploy/systemd/rora-relay-board.service > ~/.config/systemd/user/rora-relay-board.service
systemctl --user daemon-reload && systemctl --user enable --now rora-relay-board
ss -ltnp | grep 7311                 # must show ONLY $BIND:7311 — never 0.0.0.0, *, 172.x or a LAN address
curl -s http://$BIND:7311/healthz    # {"ok":true}
curl -s -o /dev/null -w '%{http_code}\n' http://$BIND:7311/v1/status   # 401
```

## S6. Server runner (COMMON C3–C6, role `server`, transport `daemon`)

In `config.json`: `"codex_transport": "daemon"`, `worktrees.relay-smoke` = your smoke clone. Then:
```sh
cp deploy/systemd/rora-relay-runner.service ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now rora-relay-runner
journalctl --user -u rora-relay-runner -n 20 --no-pager     # "connected to codex app-server <ver> via daemon"
```

## S7. Persistence proof (required)

Ask the owner to close every SSH/VS Code session to the server, wait 2 minutes, then from the laptop run `curl http://<board-ip>:7311/healthz`. After the next Windows reboot (owner's timing), repeat. Report both.

## S8. Smoke manifest

Do not register it or start the smoke test yourself — both need the owner's admin authority (SMOKE-TEST.md).

## Evidence to return

```text
RELAY-BOOTSTRAP EVIDENCE — server (WSL)
WSL distro / Ubuntu version / user@hostname:
node / codex / git versions:
systemd as PID 1: yes/no      linger: yes/no
private address option used (A/B/C) and board address:
`ss -ltnp | grep 7311` line:
/healthz:            /v1/status without token (401?):
survives closing all SSH sessions: yes/no/OWNER-PENDING
survives Windows reboot: yes/no/OWNER-PENDING
identities listed (roles + dates only):
runner active + first log lines (no secrets):
`node src/cli.js doctor` summary:
OWNER-PENDING items:
problems / deviations:
```
