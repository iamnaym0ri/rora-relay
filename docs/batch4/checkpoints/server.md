# Checkpoint — server — 2026-10-16 UTC (Batch 4 preparation)

Written from local evidence on rora-Server by the server setup session. No secrets.

## Identity
- **Role / host / OS:** server / rora-Server / Ubuntu 24.04 under WSL2 (Tailscale node `rora-dev`, 100.101.215.2).
- **Relay service checkout:** `~/projects/rora-relay` (`~/rora-relay` symlink) on `main` `8a9a735`; not switched. The board and runner run from it as systemd user units with linger on.
- **Relay context checkout:** `/home/iamnaym0ri/rora-relay-b4-context`, detached at the preparation commit (see `launch.md`).
- **Runner:**
  - transport: shared Codex daemon (app-server 0.163.0, CLI 0.162.1)
  - access: `codex_full_access: true` (no bubblewrap on this host)
  - state: idle at checkpoint time (no active execution, queue 0)

## Batch 4 worktree
- **Path:** `/home/iamnaym0ri/projects/rora-main-b4` (`worktrees.rora`).
  - It is a fresh, separate clone of `git@github.com:iamnaym0ri/rora.git`, made 2026-10-16 04:41Z.
  - It is deliberately not a worktree of `~/projects/rora`: that shared object store is missing C's parent `234118611aa5…`, so fetches there fail.
- **Branch:** `server/main-batch4`, local, **not pushed**, at **R12** `8de78a8b100e91055ed02401c9864bdb53af21c2`.
- **Base verification, in the clone:**
  - C `5d8e78da` and S `79b56524` are ancestors of R.
  - `R^{tree}` = `617da20b…`, `R:rora-frontend` = `21ff1fa2…`, `R:backend-logic` = `42a5b36b…`.
  - Both receipts exist: `69b976ad`, `3a1c2cb6`.
- **Dirty count:** 0. Remote tracking: the branch has no upstream yet; the managed session pushes it.
- **GitHub access:** repo-local `core.sshCommand` set to the owner's agent socket (`~/.ssh/rora-agent.sock`), because the shared Codex daemon has no `SSH_AUTH_SOCK`.
- **Exclusive ownership:** a new directory. No process has its cwd in it. The owner's interactive Codex sessions (TUI, VS Code extension) work from `~/projects`, not this clone.

## Current accepted sources (re-verified)

| Pin | Value |
|---|---|
| Combined | R12 `8de78a8b…` (revision 12) on `origin/server/feed-batch3`, whose tip `a85ec0ef` is the server's reconciliation of Android R12 |
| Client | C `5d8e78da…` |
| Server source | S `79b56524…`, deployed as Railway deployment `4d2327da-13f7-48a8-9759-23fa5f62a704` (`/health` `deployedSha` = S) |
| `origin/main` | `b4642c05` (2026-10-08); R12 is not on `main` |

Nothing newer exists on origin: no batch4, refinement, `release/` or `batch/` branches.

## Other work on this machine (preserved, untouched)

- **`~/projects/rora`** (`main` `3bec2537`): 11 uncommitted or untracked owner files (`docs/parking*.md`, a light-theme report, two light-theme frontend files, phase 8a/8b docs). Untouched.
  - Two temporary packs (`.git/objects/pack/tmp_pack_*`) are left from failed fetches.
- **Dirty, apparently stale worktrees (Oct 9–12), untouched:**

  | Worktree | Uncommitted files |
  |---|---|
  | rora-c7-closure | 2 |
  | rora-c7-r3 | 6 |
  | rora-c7-r3-successor | 26 (staged Android repair work, detached `8c0ea897`) |
  | rora-c7-r4-inbox | 5 |
  | rora-c7-r7 | 5 |
  | rora-c7-website | 2 |

- **`~/projects/rora-relay-ui`**: owned by the relay UI session. Untouched.
- **`~/rora-relay-smoke`**: relay smoke fixture clone. Untouched.

## Latest receipts and unresolved findings

| Receipt | Record |
|---|---|
| Android R12 | `69b976ad` (account 30, 10 draft/reply rows, installed and preflight passed); server reconciliation `a85ec0ef` |
| iPhone R12 | `3a1c2cb6` (account 28, 19 rows preserved; installed and preflight passed; initial caret unverified). **Not yet reconciled by the server: the first Batch 4 step** |
| Operative R12 handoff | `d6ead156`. Controls at `a85ec0ef:docs/mobile/product-readiness/c7-2026-10-08/` show status `R12_ANDROID_INSTALLED_PREFLIGHT_PASS_IPHONE_PENDING`, owner acceptance PENDING |

Unresolved and carried forward: see `baseline.md` → "Carried-forward limits".

## Tools and prerequisites
- **Node:** v24.14.1 (nvm).
- **Railway CLI:** logged in. Read-only verification only; the token refreshes with `railway whoami`.
- **Vercel CLI:** under `~/.npm/_npx/…`.
- **Legal guard:** `scripts/checkLegalRelease.mjs`. R12 assembly tooling: `docs/reports/feed-batch3-release-evidence/assemble.py`.
- **Android toolchain:** `~/.cache/rora-b2-toolchain`, not used by the server role.
- **GitHub:** pushes depend on the owner's SSH agent, loaded at 12:02 PDT with a 12 h lifetime (expires about 00:02 PDT). See `launch.md` O2.

## Authoring scope
- **May author:**
  - `backend-logic/**`, `shared/**` contracts, `infra/**` where the brief requires it
  - the backend entries of `shared/legal/release.json`
  - `docs/reports/main-batch4/server/**`, `docs/reports/main-batch4/contracts.md`, `docs/reports/main-batch4/final-report.md`
  - the server section of `docs/reports/main-batch4/index.md`
  - the combined assembly on `server/main-batch4-r`
- **Shared changes:** shared client → android; iOS native → imac.

## Links
- Context index: `docs/batch4/README.md`.
- Role brief: installed at `~/.config/rora-relay/role-brief.md`. Its sha256 must equal the manifest's `roles.server.brief_sha256` (see `launch.md`).
