# VERSE-B6 setup: server (paste into a direct session on rora-Server)

**OWNER SETUP INSTRUCTION, 2026-10-20. Scoped, read-mostly.** This prepares this machine's relay runner for Rora Verse Batch 6 (VERSE-B6) Stage 1. MAIN-B5 is complete. Do only the steps below, then report.

1. **Stop outside Verse work.** If this session, or any session on this machine, has been doing the Verse lane's Reader contract investigation (`/home/iamnaym0ri/projects/rora-verse-reader-investigation`), stop writing there now. The B6 relay agents take over; that folder becomes read-only import input.
2. **Context checkout.** Make a read-only checkout of the relay branch `prep/verse-b6` at `~/rora-relay-b6-context`:
   - clone with the same remote and auth as the existing `~/rora-relay` checkout (`git -C ~/rora-relay remote get-url origin`; if SSH needs the owner's agent, use `SSH_AUTH_SOCK=~/.ssh/rora-agent.sock`);
   - check out `origin/prep/verse-b6`;
   - don't modify the service checkout `~/rora-relay` or the board.
3. **Role brief.** Read `role_brief_file` from `~/.config/rora-relay/config.json` (expand `~`).
   - Copy `~/rora-relay-b6-context/docs/batch6/roles/server.md` over it, byte for byte.
   - Verify `sha256sum` = `f8b6e3ee6f34d7d5d5c97009d3d98b01ae4f76989839dfd6a665ae6d4f4e154d`.
   - If it differs, stop and tell me. Line endings must be LF.
4. **Managed worktree.** Read `worktrees.rora` from the same config. Report its path, branch, HEAD and `git status --short`.
   - It must be clean.
   - Don't switch branches: the B6 agent creates `server/verse-b6` itself.
   - If it isn't clean, list what is there and stop; don't clean it.
5. **Investigation inventory (read-only).** For `/home/iamnaym0ri/projects/rora-verse-reader-investigation`, report:
   - its branch, HEAD and `git status --short`;
   - any unpushed commits;
   - the path of its coordinator report;
   - a short file list of reports and evidence.

   Don't commit, push or move anything.
6. **The B5 timeout diagnosis.** If the SSH key is loaded, push the local branch `server/b5-timeout-diagnosis` (commit `f418a945`, docs only) and report the remote head. If not, say so.
7. **Runner.** Report the runner's service status (idle, no active task). Don't restart it unless I ask.
8. **Report back:**
   - the context checkout commit;
   - the role brief path and sha256;
   - the worktree path, branch, HEAD and clean state;
   - the investigation inventory;
   - the diagnosis push result;
   - the runner status.

**Not authorized:**
- any other change to the Rora repository or its branches;
- any production action;
- restarting shared daemons;
- posting to the relay board.
