# Checkpoint — android — 2026-10-16T05:25Z

Written from local evidence gathered by the laptop setup session on 2026-10-16 (UTC). No secrets.

## Identity
- Role / host / OS: android / JOSH-LAPTOP / Windows 11 Home 10.0.26200 (native Windows, not WSL).
- Relay checkout and HEAD (service checkout, not switched): `C:\Users\Joshua\rora-relay`, branch `main`, `bd58876e7f596130b4adfb9d5b319b0020e190db`, clean. `origin/main` has moved on to `8a9a735`; the service checkout is deliberately not updated.
- Relay context checkout (path, commit): `C:\Users\Joshua\rora-relay-b4-context`, detached at `origin/prep/main-b4` = `6df216266e4bb9f17c8fb4199f2a68793a5f3197` (contains `b184fe58`).
- Runner: transport `ws`, `ws://127.0.0.1:7320` (not the documented 7319: on this laptop 127.0.0.1:7319 is held by a VS Code forwarded port). Full access for managed threads (`approvalPolicy=never`, `danger-full-access`). Idle at checkpoint time (`role-files.js`: `runner.idle true`, no busy executions, 0 MAIN-B4 sessions). One runner process under the `rora-relay-runner` scheduled task.

## Batch 4 worktree
- Path (`worktrees.rora`): `C:/rw/main-b4`. It is a fresh, separate clone of `https://github.com/iamnaym0ri/rora.git` (HTTPS; SSH to GitHub is refused for this account, and all existing laptop clones use HTTPS). It is not a worktree of any other checkout.
- Branch / full HEAD: `android/main-batch4` at `8de78a8b100e91055ed02401c9864bdb53af21c2` (R12).
- Base: R12 combined R `8de78a8b…`. Verified in this clone:
  - `merge-base --is-ancestor 5d8e78da4ccc2918678b1d188a42be6913d9bd04 HEAD` = 0 (C is an ancestor)
  - `HEAD^{tree}` = `617da20b62e52fe179324703d13dc4a852dd1aad`
  - `HEAD:rora-frontend` = `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`
  - `HEAD:backend-logic` = `42a5b36b0708e8428afd36fa468943a7db7401fe`
  - All three match `baseline.md`.
- `git status --porcelain` count: 0. `core.autocrlf=false` (copied from `C:\rw\feedr12`).
- Remote tracking: no upstream. `android/main-batch4` does not exist on origin; it is not pushed (the managed session publishes it).
- Exclusive ownership: created by this setup session at 2026-10-16 ~05:15Z. No process references `C:\rw\` (checked with a Win32_Process command-line scan; no java/gradle processes). The setup session does not edit it after this checkpoint.

## Current accepted sources
- Re-verified with `git ls-remote` against origin on 2026-10-16:
  - `android/feed-repair-batch3` = `69b976adf2b606b79376ca0a9f12d830b65f8ff0` (Android R12 receipt)
  - `server/feed-batch3` = `a85ec0effb3f2ff05771f36682f68afce669bc63`
  - `main` = `b4642c052118e47f296f9373b494e0deb673d1ae`
- R12 (`8de78a8b`), C (`5d8e78da`) and the trees as in `baseline.md`.
- Anything newer found on origin: none. There are no `*batch4` branches on origin, and no combined R newer than R12 was seen. The iPhone receipt `3a1c2cb6` (`ios/feed-batch1-review`) is still for the server to reconcile; this session did not inspect it.

## Other work on this machine (preserved, untouched)
- All `C:\rw\*` checkouts are worktrees of `C:\Users\Joshua\projects\rora-android-testing` (30 worktrees in total). Checkouts with uncommitted changes:
  - `C:\rw\c7next` (`android/c7-client-consolidated` `afe687f6`): 2 dirty
  - `C:\rw\c7return` (`android/c7-return-consolidated` `f8c0fe2b`): 6 dirty
  - `C:\rw\feed1` (`android/feed-repair-batch1` `585cc7c1`): 1 dirty
  - `C:\Users\Joshua\projects\rora-android-testing` (`android/phase8b-device-testing` `51bee618`): 9 dirty (reports, parking notes, local settings)
  - `C:\Users\Joshua\projects\rora` (`main` `a8ec8a2b`, its own clone): 3 dirty
- Clean, relevant to Batch 4:
  - `C:\rw\feed2` (`android/feed-repair-batch2` `06d001f7`)
  - `C:\rw\feed3` (`android/feed-repair-batch3` `69b976ad`, the receipt line)
  - `C:\rw\feedr12` (detached `8de78a8b`, the R12 build tree)
  - `C:\rw\feedr11` (detached `718d27d6`)
- Other clean checkouts: `a11y`, `c6ret`, `c7batch`, `c7client`, `c7edit`, `c7header`, `c7inbox`, `c7journey`, `c7mw`, `c7reconnect`, `c7row`, `c7r1`–`c7r7`, `feedr8`, `feedr8-receipts`, `feedr9`, `feedr10`. `C:\rw\c7-artifacts` and `C:\rw\c7-tools` are not git checkouts.
- Pending operations: none found. No builds or installs are running, and no other session uses `C:\rw\main-b4`. Interactive Codex/VS Code sessions exist on this laptop; none uses the Batch 4 worktree.
- The Rora `AGENTS.md` at R12 is identical to the one in `rora-android-testing`.

## Latest receipts and unresolved findings
- Latest Android installation receipt: `69b976ad` "Deliver exact R12 on Android with preservation and Feed verification" (`origin/android/feed-repair-batch3`). The server reconciled it at `a85ec0ef`.
- Installed on the phone now (read-only `dumpsys`, 2026-10-16): `com.rorasocial.app`, versionName `1.0.0`, versionCode `2`, firstInstall 2026-10-01 13:54, lastUpdate 2026-10-14 20:39 (the R12 install), signing digest `c786ac4e`, one signature with no past signatures.
  - The default `applicationId` in `rora-frontend/android/app/build.gradle` is `com.rorasocial.trial`. The device app ID comes from `RORA_APP_ID=com.rorasocial.app` at build time, so build with it, or the APK will not upgrade in place.
- Unresolved findings carried into Batch 4: the carried-forward limits in `baseline.md`:
  - initial caret paint
  - keyboard/IME/accessibility/gestures uncertified
  - iPhone authenticated reads and avatars at R12
  - missing Reader/Showcase fixtures
  - recipient layouts with 0/1/4/5+ recipients and continuation
  - live send/edit/share/retry/access-loss proven only in isolation
  - reply continuation, Verse notifications and Overview aggregation tracked separately
  - the session-reset/zero-height assertion
  - None of these is closed on Android.

## Tools and prerequisites
- Node v24.21.0. JDK: Amazon Corretto 25.0.3 (`JAVA_HOME`; the only JDK installed). Gradle wrapper 8.14.3, AGP 8.13.0 (no system Gradle; use `gradlew`). Android SDK at `%LOCALAPPDATA%\Android\Sdk`: platform `android-36`, build-tools 35.0.0 and 36.0.0, adb 1.0.41. Capacitor 8.5.2 (core, cli, android), React 19.2.7, Vite 6.4.3.
- Device: Samsung Galaxy A16 (`SM-A166U`, serial ending `932P`), connected over USB, `adb` state `device`, screen awake, launcher in the foreground (Rora not in use at inspection).
- Signing:
  - `RORA_ANDROID_KEYSTORE` is not set (user, machine or process).
  - No release keystore exists under the user profile; only the Android debug keystore is present.
  - The release variant stays unsigned without a keystore, by design (`RORA_REQUIRE_SIGNING`).
  - Match the installed signer `c786ac4e` when upgrading in place; verify this before any install.
- Physical-testing limitations:
  - one Android phone, shared with the owner; install only at a fresh safe stopping point under `phones-available`
  - read-only observation only; no real social interactions
  - Windows host, so the relay's Linux/macOS e2e test does not run here

## Authoring scope
- Files and directories this role may author:
  - `rora-frontend/src/**` and shared client tests
  - `rora-frontend/android/**`
  - the client entries of `shared/legal/release.json`
  - `docs/reports/main-batch4/android/**`, `docs/reports/main-batch4/ledger.md`, and the android section of `docs/reports/main-batch4/index.md`
- Never edit `backend-logic/**` or `rora-frontend/ios/**`.
- Shared changes handled by: backend, contracts, `shared/**` and assembly are the server's; native iOS is the iMac's. No agent pushes `main` or triggers a deploy.

## Links
- Context index: `docs/batch4/README.md` in `C:\Users\Joshua\rora-relay-b4-context`.
- Role brief installed at `C:\Users\Joshua\.config\rora-relay\role-brief.md`, sha256 `5bc9b08f32f8f06f7728866879e602d6630a0a94dec0a934ef8a19a6c38768cc` (equals the manifest's `roles.android.brief_sha256`).
