# Injection: Batch 4 preparation, laptop (android) local setup

You are the laptop's setup session for Rora Relay. This is **preparation only**. Afterwards the relay runner will start a fresh, managed Android session for Batch 4 from the checkpoint you write. You are not that session.

**Do not:**
- start Batch 4, register anything, or post to the board;
- edit Rora source, install on the phone, change accounts, clear data, run product mutations, or begin shared-client fixes;
- stop or restart any `codex app-server` (the runner's is on `127.0.0.1:7320`);
- change the relay token, ACLs, Node, MCP registration or the scheduled task;
- disturb other Codex sessions;
- switch or modify the relay service checkout `C:\Users\Joshua\rora-relay` (only `git fetch` and `git worktree add`).

If any check below fails, **stop and report**; do not work around it.

## 1. Fetch the preparation package (read-only context checkout)

```powershell
cd $HOME\rora-relay
git status --porcelain; git branch --show-current          # record both; they must be identical at the end
git fetch origin
git merge-base --is-ancestor b184fe58a654c38920871c1bd528bc81238a6fc5 origin/prep/main-b4; "ancestor exit: $LASTEXITCODE"   # 0
git worktree add --detach $HOME\rora-relay-b4-context origin/prep/main-b4
git -C $HOME\rora-relay-b4-context rev-parse HEAD           # record
```

## 2. Read

In `$HOME\rora-relay-b4-context\docs\batch4\`:
- `README.md`, `primer.md`, `roles\android.md`
- `requirements.md`, `ledger.md`, `baseline.md`, `workflow.md`
- `checkpoints\TEMPLATE.md`

Also read Rora's `AGENTS.md`, from the new checkout in step 4.

## 3. Verify the runner (read-only)

```powershell
node $HOME\rora-relay\src\cli.js doctor                     # expect: codex transport ws on 127.0.0.1:7320, full access
node $HOME\rora-relay-b4-context\docs\batch4\tools\role-files.js check   # expect runner.idle true (worktree_rora not mapped yet)
$ws = { Get-CimInstance Win32_Process | ? { $_.CommandLine -like '*app-server --listen ws://127.0.0.1:*' } | Select ProcessId, CreationDate }
& $ws                                                        # record: the runner's app-server BEFORE
$r = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? { $_.CommandLine -like '*rora-relay*runner.js*' }); $r | Select ProcessId   # exactly one
```

## 4. Rora state and the Batch 4 checkout

**Inspect, read-only.** Do not reset, clean, stash or switch anything.
- Existing Rora checkouts: `C:\rw\feed2`, `C:\rw\feedr12` and any others you know. For each, record:
  - `git -C <path> branch --show-current`
  - `git -C <path> rev-parse HEAD`
  - `(git -C <path> status --porcelain | Measure-Object).Count`
  - `git -C <path> worktree list`
- Record which are dirty or in use. These paths are clues only.
- Note the latest Android receipt: `origin/android/feed-repair-batch3` = `69b976adf2b606b79376ca0a9f12d830b65f8ff0`.

**Create the isolated Batch 4 checkout.**
- Preferred: a fresh clone (about 2.2 GB).
- Allowed: a `git worktree add` from an existing clone, if that clone fetches cleanly and passes the same checks. Say which you used.
- If `C:\rw\main-b4` already exists, stop and report.

```powershell
git clone --no-checkout git@github.com:iamnaym0ri/rora.git C:\rw\main-b4
git -C C:\rw\feedr12 config --get core.autocrlf             # if this prints a value, copy it:
# git -C C:\rw\main-b4 config core.autocrlf <value>
git -C C:\rw\main-b4 switch -c android/main-batch4 8de78a8b100e91055ed02401c9864bdb53af21c2
git -C C:\rw\main-b4 merge-base --is-ancestor 5d8e78da4ccc2918678b1d188a42be6913d9bd04 HEAD; "C ancestor: $LASTEXITCODE"   # 0
git -C C:\rw\main-b4 rev-parse "HEAD^{tree}" "HEAD:rora-frontend" "HEAD:backend-logic"
#   expect 617da20b62e52fe179324703d13dc4a852dd1aad / 21ff1fa264ff690d8ca5dbef0718e01e0a9a778f / 42a5b36b0708e8428afd36fa468943a7db7401fe
(git -C C:\rw\main-b4 status --porcelain | Measure-Object).Count   # 0; if not, report it (do not commit or reset)
```

**Do not push `android/main-batch4`.** The managed session publishes it.

## 5. Config, role brief and checkpoint

```powershell
$C = "$HOME\.config\rora-relay"; $ts = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
Copy-Item "$C\config.json" "$C\config.json.pre-main-b4-$ts"
node -e "const fs=require('fs');const f=process.argv[1];const c=JSON.parse(fs.readFileSync(f,'utf8'));c.worktrees=Object.assign({},c.worktrees,{rora:'C:/rw/main-b4'});c.role_brief_file=c.role_brief_file||'~/.config/rora-relay/role-brief.md';c.checkpoint_file=c.checkpoint_file||'~/.config/rora-relay/checkpoint.md';fs.writeFileSync(f,JSON.stringify(c,null,2)+'\n');console.log(JSON.stringify({worktrees:c.worktrees,role_brief_file:c.role_brief_file,checkpoint_file:c.checkpoint_file}))" "$C\config.json"
icacls "$C\config.json"                                      # record: still only your user (inherited restricted ACL)
node $HOME\rora-relay-b4-context\docs\batch4\tools\role-files.js install
#   expect ok true, role_brief.match true (sha256 5bc9b08f32f8f06f7728866879e602d6630a0a94dec0a934ef8a19a6c38768cc),
#   worktree_rora C:/rw/main-b4 on android/main-batch4 with dirty_files 0
```

**Write the checkpoint** from `checkpoints\TEMPLATE.md`, using current evidence only, to `$HOME\.config\rora-relay\checkpoint.md`:
- UTF-8 **without BOM**, at most 12 000 characters, no secrets.
- Use your file tool or node, not `Set-Content`/`Out-File`, which add a BOM or write UTF-16.

## 6. Publish the checkpoint (relay repository; non-scheduling)

```powershell
git -C $HOME\rora-relay worktree add -b prep/main-b4-android $HOME\rora-relay-b4-android origin/prep/main-b4
Copy-Item "$HOME\.config\rora-relay\checkpoint.md" "$HOME\rora-relay-b4-android\docs\batch4\checkpoints\android.md"
git -C $HOME\rora-relay-b4-android add docs/batch4/checkpoints/android.md
git -C $HOME\rora-relay-b4-android commit -m "Add the laptop (android) Batch 4 setup checkpoint"
git -C $HOME\rora-relay-b4-android push -u origin prep/main-b4-android
git -C $HOME\rora-relay-b4-android rev-parse HEAD           # record
git -C $HOME\rora-relay worktree remove $HOME\rora-relay-b4-android
```

The board accepts no messages for an unregistered batch, so this publication plus your evidence block is the receipt. **Do not post to the board.**

## 7. Refresh the runner at an idle boundary (loads `worktrees.rora`)

```powershell
node $HOME\rora-relay-b4-context\docs\batch4\tools\role-files.js check   # runner.idle must be true; otherwise stop and report
$r = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? { $_.CommandLine -like '*rora-relay*runner.js*' }); $r | Select ProcessId   # exactly one
Stop-Process -Id $r[0].ProcessId                             # the runner only
Start-Sleep 3; Start-ScheduledTask rora-relay-runner; Start-Sleep 30
Get-Content $HOME\.local\state\rora-relay\runner.log -Tail 5
#   expect "connected to codex app-server 0.162.1 via ws (reused server), full access for managed threads"
& $ws                                                        # AFTER: the same ProcessId and CreationDate as BEFORE
@(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? { $_.CommandLine -like '*rora-relay*runner.js*' }).Count   # 1
node $HOME\rora-relay\src\cli.js doctor                      # expect "worktree rora" ok
```

## 8. Read-only device and build inspection

- `adb devices -l`.
- The installed Rora app: take its `applicationId` from `C:\rw\main-b4\rora-frontend\android\app\build.gradle`, then run `adb shell dumpsys package <applicationId> | Select-String 'versionName|versionCode|lastUpdateTime'`.
- JDK, Android SDK and Gradle availability.
- Whether the signing configuration exists. Check presence only; never print its contents.
- Do not install, launch-and-mutate, change accounts or clear data.

## 9. Finish

- Do not edit `C:\rw\main-b4` after this point. The managed session owns it.
- Confirm that the service checkout's `git status --porcelain` and branch are unchanged from step 1.
- End without starting Batch 4.

## Return this evidence block (no secrets)

- **Context checkout:** path and HEAD. Commit of `prep/main-b4-android`.
- **Batch 4 checkout:**
  - path, and how it was made (fresh clone, or worktree of …)
  - branch, HEAD, the three tree checks, dirty count, autocrlf
- **Config:** mapping (`worktrees`, `role_brief_file`, `checkpoint_file`; no token), backup file name, icacls summary.
- **`role-files.js`:** full `install` and final `check` JSON.
- **Runner:**
  - old and new PID, and the log lines
  - app-server PID and CreationDate, before and after
  - doctor summary
- **Other Rora checkouts:** path, branch, HEAD, dirty count, and anything in use.
- **Device and build inspection:** results, and any concrete blocker.
- **Confirmation:** nothing posted to the board, nothing installed, service checkout unchanged.
