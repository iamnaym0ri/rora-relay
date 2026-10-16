# Checkpoint — imac — 2026-10-16T05:23Z

Written by the iMac setup session from local evidence gathered at 05:05–05:23Z. No secrets.

## Identity
- Role / host / OS: `imac` / Mortons-iMac (Intel x86_64) / macOS 15.7.9 (24G830).
- Relay checkout and HEAD (service checkout, not switched): `~/rora-relay` on `main` at `062600c394cc6421de8af1b7d1ed562f83e271a7`, clean. Its `src/` and `deploy/` are identical to `prep/main-b4`; `origin/main` is `8a9a735`, which only adds evidence and acceptance records.
- Relay context checkout: `~/rora-relay-b4-context`, detached at `6df216266e4bb9f17c8fb4199f2a68793a5f3197` (`prep/main-b4`). Read-only.
- Runner: launchd `com.rora.relay.runner`, log `~/Library/Logs/rora-relay-runner.log`.
  - Transport `daemon`: the shared Codex app-server daemon 0.163.0, over its Unix control socket `~/.codex/app-server-control/app-server-control.sock`. Codex CLI is 0.162.1; this pair passed SMOKE-2 (`docs/evidence/smoke-2-imac-2026-10-15.md` in the relay repo).
  - `codex_full_access: true`: managed threads run with `approvalPolicy: never`, `sandbox: danger-full-access`.
  - Idle at checkpoint time: `role-files.js check` reports `runner.idle: true` and 0 MAIN-B4 sessions.
  - Relay Node: `~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node` (plain `node` is not on PATH).
  - The daemon also serves the owner's own Codex sessions. Never restart it.

## Batch 4 worktree
- Path (`worktrees.rora`): `/Users/josh/Projects/rora-main-b4`. A fresh clone of `git@github.com:iamnaym0ri/rora.git` (`--no-checkout`, 05:13–05:21Z); `git fsck --connectivity-only` clean.
- Branch / full HEAD: `ios/main-batch4` / `8de78a8b100e91055ed02401c9864bdb53af21c2` (R12).
- Base and how it was verified:
  - `git switch -c ios/main-batch4 8de78a8b…`.
  - C `5d8e78da4ccc2918678b1d188a42be6913d9bd04` is an ancestor of HEAD.
  - `HEAD^{tree}` = `617da20b62e52fe179324703d13dc4a852dd1aad`, `HEAD:rora-frontend` = `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`, `HEAD:backend-logic` = `42a5b36b0708e8428afd36fa468943a7db7401fe`. All three equal `docs/batch4/baseline.md`.
- `git status --porcelain` count: 0.
- Remote tracking: no upstream. `ios/main-batch4` does not exist on origin; this session did not push it, and the managed session publishes it. R12 is on origin only through `origin/server/feed-batch3`, not `origin/main`.
- Git authentication: the checkout's `core.sshCommand` uses the iMac key through the macOS keychain (`ssh -i ~/.ssh/rora_imac_20260930 -o IdentitiesOnly=yes -o UseKeychain=yes -o AddKeysToAgent=yes`), so fetch and push do not depend on an ssh-agent surviving a reboot.
  - That key authenticates as the owner's GitHub account, not as a single-repository deploy key. With full access, nothing technical stops a push to `main`. **Never push `main`.**
- Exclusive ownership: the directory is new, made by this setup session.
  - `git worktree list` shows only itself.
  - No process has its working directory inside it (checked with `lsof -d cwd`).
  - The owner must not open it interactively while the batch runs (relay limit L7).

## Current accepted sources
- `git ls-remote` against origin at 05:16Z, re-verifying `baseline.md`:
  - `server/feed-batch3` = `a85ec0effb3f2ff05771f36682f68afce669bc63` (contains R12)
  - `ios/feed-batch1-review` = `3a1c2cb63d762d88995cc9d4ba77c04924836853`
  - `main` = `b4642c052118e47f296f9373b494e0deb673d1ae`
- Accepted combined R12: R `8de78a8b…`, C `5d8e78da…`, with the trees above.
- Anything newer: none found. There are 0 `release/*`, `batch/*`, `*main-batch4*` or `*refinement*` branches on origin, and `server/feed-batch3` is still at `a85ec0ef`. Re-check origin before editing.

## Other work on this machine (preserved, untouched)
- There are 48 Rora git checkouts under `/Users/josh/Projects`, in two worktree families. Their paths are clues only, never writable targets.
  - **`~/Projects/rora` family (39 worktrees).** `~/Projects/rora` itself is on `audit/phase-08a-prerequisite-20260927` with 4 dirty files.
    - Dirty counts above 10: `rora-ios-c7-delete-review` 81, `rora-ios-c7-final-review` 42, `rora-ios-feed-batch1-review` 37 (branch `ios/feed-batch1-review`, local `6781bc01`), `rora-ios-c7-inbox-review` 17, `rora-ios-c7-row-review` 17, `rora-ios-c7-successor-review` 10, `rora-ios-p8b` 10.
    - Most of the others have 0–5 dirty files.
  - **The 10-worktree family** (its origin is the local `rora-ios-feed2-cb0db`):
    - `rora-ios-feed3-r12` is detached at `8de78a8b` with 1 dirty file: the R12 build source.
    - `rora-ios-feed3-client-5d8e` (0), `rora-ios-feed3-server-79b5` (1), `rora-ios-service-r11` (2), `rora-ios-admin-f22` (5), `rora-ios-service-error-native` (2), and others with 0–2 dirty files.
  - These local clones are stale: they do not have `3a1c2cb6`.
- In use:
  - `~/Projects/rora` is the working directory of the Codex daemon processes, its code-mode host and one shell. No process works in any other checkout.
  - The owner's `relay watch` CLI (`codex … resume --remote unix://`) is still attached to the SMOKE-2 managed thread; leave it alone.
- Pending operations: no `xcodebuild`, Gradle, `devicectl install` or `rora-build.sh` process was running. Uncommitted edits in the checkouts above are other work; do not reset, clean or stash them.

## Latest receipts and unresolved findings
- iPhone R12 receipt: `origin/ios/feed-batch1-review` `3a1c2cb6…`, file `docs/reports/codex-ios-feed-batch3-r12-install-2026-10-14.md` (12 817 bytes, read at that commit).
  - It reports exact R12 installed in place. Account28, the existing session and signing, and all 19 freshly inspected draft/reply rows were preserved, with 0 mutations.
  - Installed Debug executable sha256 `6d8964db…46f7`; web manifest of 159 files `bdc25c79…028c`.
  - The phone was returned on Main Feed.
  - **The initial native caret paint is unverified.**
  - Device controls were driven through Web Inspector, which does not establish trusted finger gestures, native caret, IME, VoiceOver or enlarged-text behaviour.
  - Not yet reconciled by the server (`baseline.md`).
- Carried-forward limits (`baseline.md`; not fixed in R12):
  - the caret
  - keyboard, IME, accessibility and physical gestures not certified
  - iPhone authenticated reads and avatars pending at R12
  - Reader and Showcase fixtures missing
  - recipient layouts with 0, 1, 4 or 5+ recipients untested
  - live send, edit, share, retry and access-loss proven only in isolation
  - the session-reset/zero-height assertion unexplained
- The installed app's state today was not inspected (no launch, no Web Inspector). Before any install, inspect accounts, drafts and pending work freshly; historical counts are not a boundary.

## Tools and prerequisites
- Xcode 26.3 (17C529).
- Capacitor `@capacitor/core`, `ios` and `cli` 8.5.2. The iOS deployment target is 15.0 (`rora-frontend/ios/App/App.xcodeproj`); the project uses SPM (`CapApp-SPM`).
- Build helper `rora-frontend/ios/rora-build.sh` (present in the worktree; read it before use).
- Node 22.23.3 is relay-only. No JDK is needed on this host.
- Device (read-only `devicectl`, 05:12Z):
  - iPhone 11 (iPhone12,1), iOS 27.0 (24A437), booted.
  - Paired and `available`, developer mode enabled, developer disk image services available.
  - Connected over the local-network tunnel only: no USB cable at checkpoint time.
  - CoreDevice id ends `…3FB9` (use the hardware UDID for `xcodebuild`).
  - 2 valid code-signing identities.
- Local tooling: `~/.cache/rora-ios-tooling/venv` (pymobiledevice3 11.22.1) and `wi.py` (Web Inspector JS on the running Debug app).
- Physical-testing limitations:
  - **Owner required:** actual finger touch, swipes and keyboard typing.
    - These include: the downward swipe near the lower-left composer (B4-01.7), Edit in half and full detents (B4-01.6), the Messages and Look Into swipes and iOS edge navigation (section 7), caret painting (B4-03.6), and Create Verse focus (section 12).
    - The iOS project has no UI-testing target (0 `ui-testing` product types), so an agent cannot produce on-device touch or keyboard input unless the session authors one.
    - Batch everything into the single `iphone-observation` request (relay limit L3).
  - **Web Inspector needs the USB cable** (from this host's tooling notes, 2026-10-08; not re-tested today). `devicectl` install, launch and process info work over the network, but the network tunnel here is userspace-only and `sudo` needs a password, so inspector access needs the owner to plug in the cable. Today the phone is on the network tunnel only.
  - **Script timing** (same notes): a `wi.py` call made while the phone is locked or the app is in the background is queued, and runs when the page resumes.

## Authoring scope
- Files this role may author: `rora-frontend/ios/**`, iOS native bridges, `docs/reports/main-batch4/ios/**`, and the iMac section of `docs/reports/main-batch4/index.md`. All on `ios/main-batch4` in `/Users/josh/Projects/rora-main-b4`.
- Never edit `rora-frontend/src/**` (shared client: android implements from iMac findings) or `backend-logic/**` (server). Never push `main`. Never deploy.
- Shared changes are handled by android. `ledger.md` is android's; the iMac contributes through handoffs.

## Links
- Context index: `docs/batch4/README.md` in `~/rora-relay-b4-context` (`6df21626`).
- Role brief installed at `~/.config/rora-relay/role-brief.md`, sha256 `bc3cceeb0053d358aa5d6b0e84756575dae3c9749cef2705d33e7b9f3fde109b`, equal to the manifest's `roles.imac.brief_sha256`.
