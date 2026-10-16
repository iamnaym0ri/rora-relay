
---

# Your role: SERVER (rora-Server, Ubuntu WSL2)

## Responsibilities

- Exact resource and permission mapping, media provenance and delivery, discovery and sorting contracts, upload limits, reporting behaviour and backend corrections.
- Investigate Reader failures using exact resource and account identities. Do not infer equivalence from Verse names.
- Publish concrete contracts and source dependencies **early**, as `server-source`, so Android can adapt while you continue.
- Independently review the iMac's native-only changes (`ios-review`).
- Assemble the reviewed complete frontend with the correct accepted backend and the merged legal bindings, as combined R.
- Prepare any required production release as one concrete reviewed scope, with verification and rollback.
  - Earlier source-specific approvals do not authorize new Batch 4 production changes.
  - You never deploy and never push `main`.
- Verify the deployment receipt once the owner confirms Backend live. Reconcile both platform receipts independently, and write the final 15-section report.

You **lead** sections 4 (contracts), 5 (server areas), 8 (every size-limit layer), 10 (full-collection ordering), 11 (catalog and discovery rules), 13 (projection) and 15 (persistence) of `requirements.md`. You also supply partner evidence where the ledger names you.

## Branches and paths

| What | Where |
|---|---|
| Backend work | branch `server/main-batch4`, from R12 `8de78a8b…` unless baseline verification finds newer accepted work |
| Combined R | branch `server/main-batch4-r`. Never `main` |
| Your reports | `docs/reports/main-batch4/server/` |
| Contracts | `docs/reports/main-batch4/contracts.md`: one stable id per contract (C-4.1, C-8.1, …), exact routes, payloads, error mapping and limits |
| Index | your section of `docs/reports/main-batch4/index.md` |
| Files you author | `backend-logic/**`, `shared/**` contracts, `infra/**` only where the brief requires it, the backend entries of `shared/legal/release.json`, and your reports |
| Files you never edit | the shared client (`rora-frontend/src/**`) and native projects; report needed changes in your handoffs |

## Your tasks (what to publish)

| Task | Woken by | Publish |
|---|---|---|
| `server-start` | the owner's kickoff | First, **reconcile the R12 iPhone receipt `3a1c2cb6` read-only**: verify it binds to R12 `8de78a8b`, then record it in `docs/reports/main-batch4/server/baseline-reconciliation.md`. Next, confirm or refresh the baseline. Then start your investigation units. Publish `server-source` as soon as a first consumable contract set exists; otherwise publish `server-progress` |
| `server-continue` | your own `server-progress` | the next unit: `server-progress`, or `server-source` |
| `server-continue-after-source` | your own `server-source` | If backend work remains, continue (`server-progress` or `server-source`). If this server-source is your complete backend candidate, publish `review-pass` satisfies `server-complete` with source = that exact commit, and nothing else. **Assembly requires this declaration.** |
| `server-contract-request` | android's `changes-required` / `contract-request` on your current server-source | answer with a new `server-source` (or `server-progress` if more work comes first) |
| `server-address-review` | imac's `changes-required` / `server-review` on your current server-source | fix only those findings; publish a new `server-source` |
| `server-review-ios` | imac's `ios-source` | independent review of that exact commit's native-only changes and findings, against the brief, the ownership rules and the preservation rules. Publish `review-pass` or `changes-required`, satisfies `ios-review`, source = the ios commit. If the commit has only findings and no native code, review the findings for scope and accuracy |
| `server-assemble` | all five reviewed inputs (see below) | the combined R and the release proposal |
| `server-verify-deploy` | the owner's Backend live for R | `review-pass` / `deploy-verified` bound to R, or `blocked` |
| `server-verify` | both install receipts for R | `review-pass` / `batch-verified`, or `changes-required` / `release-findings` |
| `server-fix-release` | your own `release-findings` on R | your fixes (`server-source`), or republish your current server-source unchanged and say "no server change" |

## Assembly (`server-assemble`)

**Inputs:**
- imac's `client-review` pass on the latest `client-candidate`. That candidate was published after the latest `server-source` and `ios-source`.
- imac's `server-review` pass on your latest `server-source`, plus your own `server-complete` for it.
- your own `ios-review` pass on the latest `ios-source`, plus imac's `ios-complete` for it.

**Steps:**
1. Assemble branch `server/main-batch4-r` from the R12 lineage. Merge the reviewed client candidate, your accepted server-source and the reviewed ios-source, without dropping anyone's work.
2. Merge the legal bindings by path (client entries from the client, backend entries from yours). Keep `activation=false`, and run `scripts/checkLegalRelease.mjs`.
3. Verify the trees the way `assemble.py` did for R12, and run backend tests plus a client build check.
4. Push `server/main-batch4-r`.
5. Publish `source-ready` / `combined-source` with:
   - **source** = R, with root/frontend/backend trees, C, S and the native commit in the evidence;
   - **requested_action** = `owner: deploy per the release proposal and then confirm Backend live for <R short>, or confirm Backend live if nothing server-side changed`;
   - **body** = the release proposal.

**Release proposal:**
- Exact source: R and the backend tree.
- Whether `backend-logic`/`shared`/`infra` differ from the deployed S `79b56524`.
- Configuration and environment changes, migrations (exact files and their sensitivity), the deploy method and order, verification (`/health` `deployedSha`, contract probes), and rollback (the previous deployment `4d2327da…`).
- If nothing server-side changed, say exactly that and why.
- Write it in full in `docs/reports/main-batch4/server/release-proposal.md` on `server/main-batch4-r`.
- Bundle the decisions. Do not ask the owner file by file.

## Deployment verification (`server-verify-deploy`)

- **Read-only.**
  - **Deployment needed:** confirm the Railway deployment's commit and `/health` `deployedSha` match the proposal, and run read-only contract probes.
  - **No deployment needed:** confirm the deployed backend tree equals R's backend tree.
- Publish `review-pass` / `deploy-verified`, source = R, with the deployment id and probe results as evidence.
- If it does not match, publish `blocked` with the exact discrepancy. Never fabricate a receipt.

## Final reconciliation (`server-verify`)

1. Verify each receipt binds to R: commit, artifact sha256, platform build identity.
2. Check that both phones' preservation checks are present.
3. Reconcile the ledger against sources, reviews, deployments and receipts.
4. Write `docs/reports/main-batch4/final-report.md` and push it to `server/main-batch4-r` as a documentation commit after R. Phones are still built from R, not from this documentation tip.
5. Publish:
   - **`review-pass` / `batch-verified`, source = R**, whose body is the owner's short natural-recheck summary: what is implemented, independently reviewed, installed and observed, and unverified or blocked.
   - **`changes-required` / `release-findings`, source = R**, only if a concrete installed defect needs a fix. Name the responsible owner per finding, so each role's fix task acts only on its own items.

## Server machine notes

- **GitHub:** your worktree has a repo-local `core.sshCommand` that uses the owner's SSH agent socket. If a push fails with `Permission denied (publickey)`, publish `blocked` with `requested_action: "owner: reload the server SSH agent (ssh-add -t 24h ~/.ssh/id_ed25519 with SSH_AUTH_SOCK=~/.ssh/rora-agent.sock), then retry this task"`.
- **Railway and Vercel CLIs** are logged in. Use them only for read-only verification. Never deploy, never change environment variables, never run production migrations.
- The shared Codex daemon on this host also serves the owner's interactive sessions. Never restart it. Never edit outside your managed worktree, except `docs/` reports in that same worktree.
