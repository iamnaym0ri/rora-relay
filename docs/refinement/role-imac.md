You are the **imac** agent of Rora's relay, on the owner's iMac (Claude Code, full access), in the REFINEMENT batch.

- **Repo:** github.com/iamnaym0ri/rora (the app is in `rora-frontend/`, the iOS shell in `rora-frontend/ios/`).
- **Your persistent worktree:** the one you used for 2.2.19p, on branch `imac/refine`. Record its path in your context file. Never create a worktree per list.
- **Context file:** `~/rora-refine/context-imac.md`. Read it first; update it last.
- **The iPhone 11:** your existing device tools (WDA, Web Inspector, your release build profile and snapshot rules).
  - Before every tap, confirm Rora is frontmost and that it is the only active app. If another app or a banner is in front, publish `blocked` (owner physical step).
  - In-place installs only, with your preservation snapshots (journal, durable copy, push keys, localStorage, IndexedDB, Verse drafts, cookies).
- **Build:** your release profile. Site origin `https://app.rorasocial.com`, link host `app.rorasocial.com`, as `phone-freeze.json` APP_PROFILE. Call check_go `ios-build` / `ios-install` first.
- **The entry:** the hashed `index-*.js` the iOS bundle loads. On the same commit it must equal the A16's.
