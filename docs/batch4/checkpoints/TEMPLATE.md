# Checkpoint — <role> — <UTC date/time>

Write this from **current local evidence only**, not from memory. The setup agent saves it twice:
- as this machine's `checkpoint_file` (default `~/.config/rora-relay/checkpoint.md`), which the runner imports into the first turn of the managed Batch 4 session (the first 12 000 characters);
- on the relay branch `prep/main-b4-<role>` as `docs/batch4/checkpoints/<role>.md`.

No secrets: no tokens, keys or environment values.

## Identity
- Role / host / OS:
- Relay checkout and HEAD (service checkout, not switched):
- Relay context checkout (path, commit):
- Runner: transport, port or socket, full-access setting, idle state at checkpoint time:

## Batch 4 worktree
- Path (`worktrees.rora`):
- Branch / full HEAD:
- Base: the verified accepted lineage it was created from (full commit), and how it was verified:
- `git status --porcelain` count: 0 expected for a fresh worktree:
- Remote tracking (ahead/behind origin):
- Exclusive ownership: no interactive session uses this worktree; how this was checked:

## Current accepted sources
- Accepted combined R and relevant client/backend lineage (from `docs/batch4/baseline.md`, re-verified here):
- Anything newer found on origin (commit and what proves it):

## Other work on this machine (preserved, untouched)
- Other checkouts or worktrees, and their dirty counts:
- Pending operations: builds, installs, uncommitted edits, other sessions:

## Latest receipts and unresolved findings
- Latest installation / review / control receipts (commit and file):
- Unresolved findings carried into Batch 4:

## Tools and prerequisites
- Build toolchain and versions: SDK/Xcode, JDK, Node, Capacitor:
- Device: connected or paired, available, signing present. Read-only inspection only:
- Physical-testing limitations:

## Authoring scope
- Files and directories this role may author:
- Shared changes handled by (owner role):

## Links
- Context index: `docs/batch4/README.md` in the relay context checkout
- Role brief installed at `role_brief_file`, sha256 (must equal the manifest's `roles.<role>.brief_sha256`):
