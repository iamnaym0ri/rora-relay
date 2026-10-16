# Injection: Batch 4 preparation, iMac local setup

You are the iMac's setup session for Rora Relay. This is **preparation only**. Afterwards the relay runner will start a fresh, managed iMac session for Batch 4 from the checkpoint you write. You are not that session.

**Do not:**
- start Batch 4, register anything, or post to the board;
- edit Rora source, install on or modify the iPhone, reproduce defects by posting real data, or begin native or shared implementation;
- restart the shared Codex daemon;
- change the LaunchAgent definition, token permissions, MCP registration, Node or the full-access choice;
- upgrade Codex (the tested pair is CLI 0.162.1 / daemon 0.163.0);
- disturb other Codex sessions;
- switch or modify the relay service checkout `~/rora-relay` (only `git fetch` and `git worktree add`).

If any check below fails, **stop and report**; do not work around it.

Relay commands use the dedicated Node:

```sh
N=~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node
```

If current inspection shows the runner uses a different configured executable, use that one and say so.

## 1. Fetch the preparation package (read-only context checkout)

```sh
cd ~/rora-relay
git status --porcelain; git branch --show-current          # record both; they must be identical at the end
git fetch origin
git merge-base --is-ancestor b184fe58a654c38920871c1bd528bc81238a6fc5 origin/prep/main-b4 && echo ancestor-ok
git worktree add --detach ~/rora-relay-b4-context origin/prep/main-b4
git -C ~/rora-relay-b4-context rev-parse HEAD               # record
```

## 2. Read

In `~/rora-relay-b4-context/docs/batch4/`:
- `README.md`, `primer.md`, `roles/imac.md`
- `requirements.md`, `ledger.md`, `baseline.md`, `workflow.md`
- `checkpoints/TEMPLATE.md`

Also read Rora's `AGENTS.md`, from the new checkout in step 4.

## 3. Verify the runner (read-only)

```sh
$N ~/rora-relay/src/cli.js doctor                           # expect: daemon transport, full access
$N ~/rora-relay-b4-context/docs/batch4/tools/role-files.js check   # expect runner.idle true (worktree_rora not mapped yet)
pgrep -fl 'codex app-server' ; pgrep -fl 'rora-relay/src/runner.js'   # record: daemon PID(s) BEFORE; exactly one runner
plutil -extract StandardOutPath raw ~/Library/LaunchAgents/com.rora.relay.runner.plist   # the runner log path
```

## 4. Rora state and the Batch 4 checkout

**Inspect, read-only.** Do not reset, clean, stash or switch anything.
- Existing Rora checkouts: `/Users/josh/Projects/rora-ios-feed3-r12` and any others you know. For each, record:
  - `git -C <path> branch --show-current`
  - `git -C <path> rev-parse HEAD`
  - `git -C <path> status --porcelain | wc -l`
  - `git -C <path> worktree list`
- Record which are dirty or in use. These paths are clues only.
- Note the latest iPhone receipt: `origin/ios/feed-batch1-review` = `3a1c2cb63d762d88995cc9d4ba77c04924836853`. It reports R12 installed in place, account28 with 19 rows preserved, and the initial caret unverified.

**Create the isolated Batch 4 checkout.**
- Preferred: a fresh clone (about 2.2 GB).
- Allowed: a `git worktree add` from an existing clone, if that clone fetches cleanly and passes the same checks. Say which you used.
- If `/Users/josh/Projects/rora-main-b4` already exists, stop and report.

```sh
git clone --no-checkout git@github.com:iamnaym0ri/rora.git /Users/josh/Projects/rora-main-b4
git -C /Users/josh/Projects/rora-main-b4 switch -c ios/main-batch4 8de78a8b100e91055ed02401c9864bdb53af21c2
git -C /Users/josh/Projects/rora-main-b4 merge-base --is-ancestor 5d8e78da4ccc2918678b1d188a42be6913d9bd04 HEAD && echo C-ancestor-ok
git -C /Users/josh/Projects/rora-main-b4 rev-parse 'HEAD^{tree}' HEAD:rora-frontend HEAD:backend-logic
#   expect 617da20b62e52fe179324703d13dc4a852dd1aad / 21ff1fa264ff690d8ca5dbef0718e01e0a9a778f / 42a5b36b0708e8428afd36fa468943a7db7401fe
git -C /Users/josh/Projects/rora-main-b4 status --porcelain | wc -l     # 0
```

**Do not push `ios/main-batch4`.** The managed session publishes it.

## 5. Config, role brief and checkpoint

```sh
C=~/.config/rora-relay; TS=$(date -u +%Y%m%dT%H%M%SZ)
cp -p $C/config.json $C/config.json.pre-main-b4-$TS
$N -e 'const fs=require("fs");const f=process.argv[1];const c=JSON.parse(fs.readFileSync(f,"utf8"));c.worktrees=Object.assign({},c.worktrees,{rora:"/Users/josh/Projects/rora-main-b4"});c.role_brief_file=c.role_brief_file||"~/.config/rora-relay/role-brief.md";c.checkpoint_file=c.checkpoint_file||"~/.config/rora-relay/checkpoint.md";fs.writeFileSync(f,JSON.stringify(c,null,2)+"\n",{mode:0o600});console.log(JSON.stringify({worktrees:c.worktrees,role_brief_file:c.role_brief_file,checkpoint_file:c.checkpoint_file}))' $C/config.json
stat -f '%Sp %N' $C/config.json $C/config.json.pre-main-b4-$TS       # -rw------- for both
$N ~/rora-relay-b4-context/docs/batch4/tools/role-files.js install
#   expect ok true, role_brief.match true (sha256 bc3cceeb0053d358aa5d6b0e84756575dae3c9749cef2705d33e7b9f3fde109b),
#   worktree_rora /Users/josh/Projects/rora-main-b4 on ios/main-batch4 with dirty_files 0
```

**Write the checkpoint** from `checkpoints/TEMPLATE.md`, using current evidence only, to `~/.config/rora-relay/checkpoint.md`:
- at most 12 000 characters, no secrets;
- `chmod 600` it afterwards.

## 6. Publish the checkpoint (relay repository; non-scheduling)

```sh
git -C ~/rora-relay worktree add -b prep/main-b4-imac ~/rora-relay-b4-imac origin/prep/main-b4
cp ~/.config/rora-relay/checkpoint.md ~/rora-relay-b4-imac/docs/batch4/checkpoints/imac.md
git -C ~/rora-relay-b4-imac add docs/batch4/checkpoints/imac.md
git -C ~/rora-relay-b4-imac commit -m "Add the iMac Batch 4 setup checkpoint"
git -C ~/rora-relay-b4-imac push -u origin prep/main-b4-imac
git -C ~/rora-relay-b4-imac rev-parse HEAD                  # record
git -C ~/rora-relay worktree remove ~/rora-relay-b4-imac
```

The board accepts no messages for an unregistered batch, so this publication plus your evidence block is the receipt. **Do not post to the board.**

## 7. Refresh the runner only, at an idle boundary (loads `worktrees.rora`)

```sh
$N ~/rora-relay-b4-context/docs/batch4/tools/role-files.js check   # runner.idle must be true; otherwise stop and report
launchctl kickstart -k gui/$(id -u)/com.rora.relay.runner      # restarts the runner job only
sleep 20; tail -5 "<runner log path from step 3>"
#   expect "connected to codex app-server 0.163.0 via daemon, full access for managed threads"
pgrep -fl 'codex app-server' ; pgrep -fl 'rora-relay/src/runner.js'   # daemon PID(s) unchanged; exactly one runner
$N ~/rora-relay/src/cli.js doctor                            # expect "worktree rora" ok
```

## 8. Read-only device and build inspection

- `xcodebuild -version`.
- `xcrun devicectl list devices`: is the iPhone paired and available?
- The count of valid code-signing identities: `security find-identity -v -p codesigning | tail -1`, the count line only.
- Concrete physical-testing limits: whether actual touch/keyboard evidence on the iPhone needs the owner, and which gestures.
- Do not install, launch-and-mutate, change accounts or clear data.

## 9. Finish

- Do not edit `/Users/josh/Projects/rora-main-b4` after this point. The managed session owns it.
- Confirm that the service checkout's `git status --porcelain` and branch are unchanged from step 1.
- End without starting Batch 4.

## Return this evidence block (no secrets)

- **Context checkout:** path and HEAD. Commit of `prep/main-b4-imac`.
- **Batch 4 checkout:** path, and how it was made; branch, HEAD, the three tree checks, dirty count.
- **Config:** mapping (`worktrees`, `role_brief_file`, `checkpoint_file`; no token), backup file name, permissions.
- **`role-files.js`:** full `install` and final `check` JSON.
- **Runner:**
  - log path, and the old and new runner PID
  - log lines, and the daemon PID(s) before and after
  - doctor summary
- **Other Rora checkouts:** path, branch, HEAD, dirty count, and anything in use.
- **Device and build inspection:** results, physical-testing limits, and any concrete blocker.
- **Confirmation:** nothing posted to the board, nothing installed, service checkout unchanged.
