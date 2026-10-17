# MAIN-B5 setup: server (paste into a direct session on rora-Server)

**OWNER SETUP INSTRUCTION, 2026-10-17. Scoped, read-mostly.** This prepares this machine's relay runner for Batch 5 (MAIN-B5). Batch 4 is complete. Do only the steps below, then report.

1. **Context checkout.** Make a read-only checkout of the relay branch `prep/main-b5` at `~/rora-relay-b5-context`:
   - clone with the same remote and auth as the existing `~/rora-relay` checkout (`git -C ~/rora-relay remote get-url origin`; if SSH needs the owner's agent, use `SSH_AUTH_SOCK=~/.ssh/rora-agent.sock`);
   - check out `origin/prep/main-b5`;
   - don't modify the service checkout `~/rora-relay` or the board.
2. **Role brief.** Read `role_brief_file` from `~/.config/rora-relay/config.json` (expand `~`).
   - Copy `~/rora-relay-b5-context/docs/batch5/roles/server.md` over it, byte for byte.
   - Verify `sha256sum` = `40b4ea8c5754513c229b7e4d74bd30857c8cacde88e599beea00b7a2e6bbc9e1`.
   - If it differs, stop and tell me. Line endings must be LF.
3. **Managed worktree.** Read `worktrees.rora` from the same config. Report its path, branch, HEAD and `git status --short`.
   - It must be clean.
   - Don't switch branches: the B5 agent creates `server/main-batch5` itself.
   - If it isn't clean, list what is there and stop; don't clean it.
4. **Runner.** Report the runner's service status (idle, no active task). Don't restart it unless I ask.
5. **Report back:**
   - the context checkout commit;
   - the role brief path and sha256;
   - the worktree path, branch, HEAD and clean state;
   - the runner status.

**Not authorized:**
- any change to the Rora repository or its branches;
- any production action;
- restarting shared daemons;
- posting to the relay board.

This session may later work in the **Verse lane**. If so, it must use its own worktree and `verse/*` branches, never the managed worktree above (see `docs/batch5/coexistence.md`).
