# Injection for the iMAC (iPhone) Codex agent — rora-relay bootstrap

**Batch:** relay-bootstrap · **From:** coordinator (Claude) via owner · **Scope:** install this machine's runner and agent tools. No Rora changes, no phone operations.

Follow `docs/bootstrap/COMMON.md` with role `imac`. Do the steps, return the evidence block, end your turn.

## I1. Inspect (COMMON C1)

Report macOS version (`sw_vers`), Xcode version (`xcodebuild -version`), and whether Homebrew node is at `/opt/homebrew/bin/node` or elsewhere.

## I2–I5. COMMON C2 → C5 with `"role": "imac"`

## I6. Runner service (launchd)

```sh
cp ~/rora-relay/deploy/launchd/com.rora.relay.runner.plist ~/Library/LaunchAgents/
# edit: USERNAME, node path (command -v node), PATH must include dirname of `command -v codex`
plutil -lint ~/Library/LaunchAgents/com.rora.relay.runner.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.rora.relay.runner.plist
tail -n 20 ~/Library/Logs/rora-relay-runner.log      # expect "connected to codex app-server <version>"
```

The runner runs in the logged-in user's GUI session (LaunchAgent), so the iMac must stay logged in. Report the energy setting (sleep disabled while plugged in?).

## I7. Phone availability (report only)

Report whether the iPhone is visible (`xcrun devicectl list devices`, identifier redacted to the last 4 characters). No installs.

## Evidence to return

```text
RELAY-BOOTSTRAP EVIDENCE — imac
macOS / Xcode versions:
node path + version / codex / git versions:
tailscale ip:                     can reach board /healthz: yes/no
token file mode (expect 600):
`codex mcp list` shows rora_relay enabled: yes/no
`node src/cli.js doctor` summary:
launchd job loaded? first log lines (no secrets):
sleep/login policy during batches:
iPhone visible (last 4 of identifier only):
problems / deviations:
```
