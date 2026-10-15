# Moving real work (Batch 4) onto the board

Only after the real smoke test passes (`docs/SMOKE-TEST.md`). Until then the system stays paused with one open item: *Batch 4 brief not posted — owner*.

Batch 4's requirements come from **your current approved brief**. Nothing here invents them. The board supplies the workflow around them (`workflows/standard.json`): parallel start → incorporate peer work → iMac review → server assembly on `release/<batch>` → your **Backend live** confirmation → both phone builds of that exact commit → server verification → stop.

## 1. Each agent: checkpoint its current session (one bounded injection, sent manually one last time)

> **Injection — session handover (each machine).** In your current Codex session, write `~/.config/rora-relay/checkpoint.md` from current local evidence only (do not reconstruct from memory). Do not reset, clean, stash, or commit anything to tidy the tree. Save your current role brief as `~/.config/rora-relay/role-brief.md`. In `~/.config/rora-relay/config.json`, set `worktrees.rora` to the absolute path of the Rora worktree you are using now. Return the evidence block, then end your turn. Do not continue Rora work in this session afterwards — the runner will start a fresh managed session from your checkpoint.

```markdown
# Checkpoint — <role> — <date/time>
- Worktree: <absolute path>    Branch: <branch>    HEAD: <full sha>
- Dirty state: <`git status --porcelain` summary; what the uncommitted files are>
- Remote tracking: <ahead/behind origin>
- Completed with evidence: <handoffs published, commits, test results, installs>
- Pending in this tree: <what uncommitted edits are for>
- Waiting on: <which agent, which exact commit/result>
- Limits: <things not to touch, device preservation>
```

Evidence block: role · worktree path · branch · HEAD · dirty file count · checkpoint written yes/no · role brief saved yes/no.

The runner reads `role-brief.md` as the managed session's standing instructions and imports `checkpoint.md` in its first turn. It never adopts the interactive session; one managed thread per batch, and it refuses to compete if that thread is found busy without it.

## 2. You: stop interactive Rora work in the three chats

Keep using VS Code / Xcode / the terminals to look at things, but don't send Rora instructions into Codex chats while a batch runs; that is now the runner's job. Use the dashboard for anything you'd have pasted.

## 3. You: post the approved brief

Dashboard → *Start a batch from a brief* (or `relay admin start-batch B4 brief.md`).

## Decisions already made in the workflow (change `workflows/standard.json` if you want different)

- **No agent pushes `main`.** It auto-deploys to Railway. Agents use `batch/<id>/server|client|ios` and `release/<id>`. You deploy, then confirm *Backend live*.
- **Phone builds** use exactly the combined commit; `check_go` is called before build and before install; upgrade in place, no uninstall or data clear unless the brief says so.
- **Install receipts** use `receipt://<machine>/<commit>/<file>` + sha256: builds are installed on the machine that built them, so the server verifies receipts by commit and hash rather than downloading binaries. If you'd rather have downloadable builds, publish them as private GitHub release assets and use those URLs instead.
- **Budgets**: 25 turns per agent per batch, 120-minute turn budget (reported, never killed), 2 attempts for safe retries, 4 cycles per task (e.g. review ↔ fix rounds). Hitting any of these becomes a blocker for you.
