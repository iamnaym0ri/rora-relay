# VERSE-B6 setup: iMac (paste into a direct session on the iMac)

**OWNER SETUP INSTRUCTION, 2026-10-20. Scoped, read-mostly.** This prepares this machine's relay runner for Rora Verse Batch 6 (VERSE-B6) Stage 1. MAIN-B5 is complete. Do only the steps below, then report.

1. **Stop outside Verse work.** If this session, or any session on this machine, has been doing the Verse lane's Reader experience investigation (`/Users/josh/Projects/rora-verse-reader`), stop writing there now. The B6 relay agents take over; that folder becomes read-only import input. If WebDriverAgent is still running from the owner fixes, stop it (`iphone stop`).
2. **Context checkout.** Make a read-only checkout of the relay branch `prep/verse-b6` at `~/rora-relay-b6-context`:
   - clone with the same remote and auth as the existing relay checkout on this machine;
   - check out `origin/prep/verse-b6`;
   - don't modify the service checkout or the board.

   Relay commands use `~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`.
3. **Role brief.** Read `role_brief_file` from `~/.config/rora-relay/config.json` (expand `~`).
   - Copy `~/rora-relay-b6-context/docs/batch6/roles/imac.md` over it, byte for byte.
   - Verify `shasum -a 256` = `42c33beb23acb9dc70cdd71fd354dc2e05dc6177602f541e52b14d06c7b4d705`.
   - If it differs, stop and tell me. Line endings must be LF.
4. **Managed worktree.** Read `worktrees.rora` from the same config. Report its path, branch, HEAD and `git status --short`.
   - It must be clean.
   - Don't switch branches: the B6 agent creates `ios/verse-b6` itself.
   - If it isn't clean, list what is there and stop; don't clean it.
5. **Investigation inventory (read-only).** For `/Users/josh/Projects/rora-verse-reader`, report:
   - its git state (branch, HEAD, `git status --short`, unpushed commits) if it's a repository;
   - the paths of the handoff, inventory, findings, experience blueprint, Command Panel presentation map, worker brief, prototype (`index.html`) and boards;
   - their total size.

   Also report the design-kit extraction at `/Users/josh/rora-verse-design/kit-2026-10-18/`. Don't commit, push or move anything.
6. **Runner.** Report the runner's status (idle, no active task). Don't restart it unless I ask.
7. **Report back:**
   - the context checkout commit;
   - the role brief path and sha256;
   - the worktree path, branch, HEAD and clean state;
   - the investigation inventory;
   - the runner status.

**Not authorized:**
- any change to the Rora repository or its branches;
- any production action;
- phone actions;
- restarting shared daemons;
- posting to the relay board.
