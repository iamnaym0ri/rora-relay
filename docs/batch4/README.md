# Rora Main Refinement Batch 4 on rora-relay: context index

**Batch `MAIN-B4`, manifest revision 1. Status: prepared, NOT registered, NOT started.**

The launch steps are in `launch.md` and are owner-only. They are marked DO NOT RUN UNTIL READY.

## Read first

| File | What it is |
|---|---|
| `requirements.md` | the full Batch 4 requirements (Appendix A, verbatim). **Authoritative** |
| `owner-walkthrough.md` | the owner's original observations and intent (Appendix C, verbatim) |
| `ledger.md` | seed requirement ledger: stable IDs B4-01.1 … B4-15.4, B4-P.1, B4-R.1…9, with acceptance criteria, leads and partner evidence. Android keeps the live copy in the Rora repo at `docs/reports/main-batch4/ledger.md` |
| `baseline.md` | verified R12 pins, source relationships, carried-forward limits, ownership and repository facts |
| `primer.md` | the relay-aware primer shared by all three managed sessions |
| `roles/server.md`, `roles/android.md`, `roles/imac.md` | each managed session's standing instructions (primer + role section). Installed byte-exact as each machine's `role_brief_file`; the manifest pins their sha256 |
| `workflow.md` | the task graph, how each required flow is expressed, budgets and exhaustion, and the verified relay limits L1–L9 |
| `notifications.md` | owner attention: the read-only event feed and the audible alarm on the owner's laptop |
| `checkpoints/` | `TEMPLATE.md` plus each host's setup checkpoint (`server.md` here; android and imac publish theirs on `prep/main-b4-android` and `prep/main-b4-imac`) |
| `decisions.md` | the owner's recorded decisions: fix rollout, dry-run waiver, laptop alarm instead of ntfy, standing phone terms, launch authorization, production stays separate |
| `launch.md` | owner checklist and the launch block (DO NOT RUN UNTIL READY) |
| `injections/laptop.md`, `injections/imac.md` | the local setup injections the owner sends to the laptop and iMac setup sessions |
| `injections/rollout-laptop.md`, `injections/rollout-imac.md` | the relay rollout (fast-forward plus runner refresh), and on the laptop the owner alarm with one audible test |
| `prep-report.md` | the preparation and launch-readiness report |
| `pre-relay-primer.md` | Appendix B, verbatim, kept for reference |
| `tools/role-files.js` | setup helper: installs and checks the role brief and the worktree mapping (read-only check mode) |

## Manifest and checks
- **`manifests/main-b4/MAIN-B4.json`**, built by `manifests/main-b4/build.js` from these files. The brief text is in `manifests/main-b4/brief.md`.
- **`test/main-b4-flow.test.js`** checks the dependency and revision predicates with the relay's real gate evaluator.

## Rora branches during the batch (none exist yet)

| Branch | Holds |
|---|---|
| `server/main-batch4` | backend and contracts |
| `android/main-batch4` | shared client and ledger |
| `ios/main-batch4` | native iOS and reproductions |
| `server/main-batch4-r` | combined R |

The living Rora-side index is `docs/reports/main-batch4/index.md`, written by each role in its own section.

## Batch 4 worktrees (managed sessions only; no interactive editing while the batch runs)

| Role | Worktree |
|---|---|
| server | `/home/iamnaym0ri/projects/rora-main-b4` |
| android | set by the laptop setup agent (see its checkpoint) |
| imac | set by the iMac setup agent (see its checkpoint) |
