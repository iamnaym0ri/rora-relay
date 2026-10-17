# MAIN-B5 setup: iMac (paste into a direct session on Mortons-iMac)

**OWNER SETUP INSTRUCTION, 2026-10-17. Scoped, read-mostly.** This prepares this machine's relay runner for Batch 5 (MAIN-B5). Batch 4 is complete. Do only the steps below, then report.

1. **Context checkout.** Make a read-only checkout of the relay branch `prep/main-b5` at `~/rora-relay-b5-context`:
   - clone with the same remote and auth as the existing `~/rora-relay` checkout (`git -C ~/rora-relay remote get-url origin`);
   - check out `origin/prep/main-b5`;
   - don't modify `~/rora-relay` or anything the runner uses.
2. **Role brief.** Read `role_brief_file` from `~/.config/rora-relay/config.json` (expand `~`).
   - Copy `~/rora-relay-b5-context/docs/batch5/roles/imac.md` over it, byte for byte.
   - Verify `shasum -a 256` = `6c109e316438b821b79fe61c0bb5ddc45e64b581181bad1f809e5479049f00ae`.
   - If it differs, stop and tell me. Line endings must be LF.
3. **Managed worktree.** Read `worktrees.rora` from the same config. Report its path, branch, HEAD and `git status --short`.
   - It must be clean.
   - Don't switch branches: the B5 agent creates `ios/main-batch5` itself.
   - If it isn't clean, list what is there and stop.
4. **iPhone.** Read-only: is the iPhone paired (`xcrun devicectl list devices`)? Don't install anything.
5. **Runner.** Report the runner's status (idle). Relay commands here use `~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`. Don't restart the runner unless I ask.
6. **Report back:**
   - the context checkout commit;
   - the role brief path and sha256;
   - the worktree path, branch, HEAD and clean state;
   - whether the iPhone is paired;
   - the runner status.

**Not authorized:**
- any change to the Rora repository or its branches;
- any phone install;
- any production action;
- posting to the relay board.

This session may later work in the **Verse lane**. If so, it must use its own worktree and `verse/*` branches, never the managed worktree above (see `docs/batch5/coexistence.md`).
