# Batch 4 baseline: verified Rora state at preparation

Verified on the server on 2026-10-16 (UTC) from `git ls-remote` against `github.com/iamnaym0ri/rora` and from the R12 records on `server/feed-batch3`. These are orientation pins for the managed sessions. They are not permission to overwrite newer accepted work: each session re-checks origin before editing.

## Accepted combined source: R12 (still current)

| Pin | Value | What it is | Verified |
|---|---|---|---|
| R | `8de78a8b100e91055ed02401c9864bdb53af21c2` | combined commit, a merge on `server/feed-batch3`. Parents: `6cf64d66` (server line, descends from S) and C | exists; not on `origin/main` |
| C | `5d8e78da4ccc2918678b1d188a42be6913d9bd04` | reviewed client commit ("Fix Feed Batch 3 recipient query normalization (FB3-INT-01)"), an ancestor of R | exists |
| Root | `617da20b62e52fe179324703d13dc4a852dd1aad` | **tree** = `R^{tree}` | matches |
| Frontend | `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f` | **tree** = `R:rora-frontend` = `C:rora-frontend` | matches |
| Backend | `42a5b36b0708e8428afd36fa468943a7db7401fe` | **tree** = `R:backend-logic` = `S:backend-logic` | matches |
| S | `79b56524cfd64e52d574a683a9f42fef4a7175e9` | reviewed and deployed server source, an ancestor of R | exists |
| API deployment | `4d2327da-13f7-48a8-9759-23fa5f62a704` | Railway deployment of S. `/health` `deployedSha` = S. Deployed by an explicit commit deploy; automatic deployments were recorded as disabled | `docs/reports/feed-batch3-release-evidence/api-deployment.json`, `rollout-receipt.json` @ `a85ec0ef` |
| Operative R12 handoff | `d6ead156eb56a165bf114b8c0f9a8e927996acb8` | "Record authorized Feed Batch 3 rollout and operative exact-R12 platform handoff" | on `server/feed-batch3` |
| Server reconciliation of Android | `a85ec0effb3f2ff05771f36682f68afce669bc63` | tip of `origin/server/feed-batch3`; Android R12 installed and preflight passed | tip |
| Android receipt | `69b976adf2b606b79376ca0a9f12d830b65f8ff0` | tip of `origin/android/feed-repair-batch3` | on origin |
| iPhone receipt | `3a1c2cb63d762d88995cc9d4ba77c04924836853` | tip of `origin/ios/feed-batch1-review` | on origin, **not yet reconciled by the server** |

**Definitions** (`server-candidate-control.json`):
- R is the combined commit, C the client commit.
- `root_tree` is R's root tree; `frontend_tree` the `rora-frontend` subtree; `backend_tree` the `backend-logic` subtree.
- `client_root_tree` is C's own root (`18daf23e…`). It still carries the older R11/S3 backend (`9c70636b`). **This is why a client branch must never be built or installed on its own:** build and install sources are combined R commits.

**Tooling:**
- `docs/reports/feed-batch3-release-evidence/assemble.py` rebuilds R from R11 `718d27d6`, `client-delta.json` and S's backend, and asserts every tree hash. It merges legal bindings by path: 306 total, `activationAllowed false`.
- Client-side check: `docs/reports/feed-batch3/verify-source.py`.
- Legal guard: `scripts/checkLegalRelease.mjs` (`shared/legal/releaseGuard.mjs`).

## Newer work

- No combined R newer than R12 exists on origin. There are no `batch4` or refinement branches, and no `release/` or `batch/` branches on origin.
- Operative control records are at `a85ec0ef:docs/mobile/product-readiness/c7-2026-10-08/{server-candidate-control,server-candidate,coordinator-device-handoff}.json`. They show revision 12, status `R12_ANDROID_INSTALLED_PREFLIGHT_PASS_IPHONE_PENDING`, `fresh_receipts_required_platforms: ["ios"]`, owner acceptance PENDING and `delivery_complete: false`.
- The iPhone receipt `3a1c2cb6` was published afterwards and has not yet been reconciled by the server. Reconciling it read-only is the server's first Batch 4 baseline step (`roles/server.md`).
- `origin/main` is `b4642c05` (2026-10-08). R12 is not on `main`. Production runs S through the explicit deployment above.

## Carried-forward limits (not fixed in R12; Batch 4 must not inherit them as closed)

From `server-candidate-control.json` `limitations` and `docs/reports/feed-batch3-delivery.md` @ `a85ec0ef`:
- Initial native caret paint is unverified ("no claim of a fix").
- Keyboard, IME, accessibility and physical-gesture behaviour is not certified.
- iPhone authenticated reads and avatar rendering were pending at R12.
- Reader and Showcase fixtures are missing.
- Recipient layouts with 0, 1, 4 or 5+ recipients, and continuation, are untested.
- Live send, edit, share, retry and access-loss were proven only in isolation.
- Per-parent reply continuation, Verse notifications and Overview aggregation are tracked separately.
- The session-reset/zero-height assertion is unexplained.

## Preservation facts (historical, not fresh boundaries)

- Android R12: account 30, build pr23, 10 draft/reply rows, 0 non-draft pending rows, journal sha `bdc2921c…`, APK `a0a7dd76…` (`feed-batch3-release-evidence/android-r12-receipt.json`).
- iPhone, last verified at R11 `718d27d6`: account 28, 19 rows, publication `8817937d` (`delivery.json`). The R12 iPhone receipt is `3a1c2cb6`.
- These counts are history. Each install still needs a fresh inspection of accounts, sessions, drafts and pending work.

## Ownership (from the Feed Batch 3 ledger)

> Android owns the shared client for both phones and Android delivery. iMac owns independent review/native iOS adaptation/delivery; server owns backend/media/contracts/assembly/authorized rollout.

| Path | Owner |
|---|---|
| `rora-frontend/src/**`, shared client tests | android (iMac contributes findings through handoffs) |
| `rora-frontend/android/**` | android |
| `rora-frontend/ios/**` and iOS native bridges | imac |
| `backend-logic/**`, `shared/**` contracts, `infra/**` | server |
| `shared/legal/release.json` | merged by path: client entries by android, backend entries by server; the server assembles. `activation` stays false |
| `docs/reports/main-batch4/**` | each role writes its own files; `ledger.md` belongs to android |

## Repository facts that affect the batch

- **`AGENTS.md`** (identical on `main`, R12 and `a85ec0ef`):
  - environment variables and deploys belong to the operator, and an agent "never triggers a deploy… stop and ask"
  - apply the migrations you write, but stop and ask before sensitive ones (destructive, legal/auth/RLS/grants, or another track's table)
  - reports go under `docs/reports/`
  - small diffs; preserve existing contracts
- **CI:** `.github/workflows/rora-baseline.yml` and `secret-scan.yml` run only on pushes to `main`/`master` and on pull requests. Pushing role branches triggers no CI and no deploy.
- **Deploys:** treat any push to `main` as a production deploy (Vercel builds the website for every `main` commit). No agent pushes `main`.
- **Branch names on origin** are role-prefixed: `server/…`, `android/…`, `ios/…`. Batch 4 uses `server/main-batch4`, `android/main-batch4`, `ios/main-batch4`, and `server/main-batch4-r` for the combined R.

## Server-local note

The shared object store of the server's main checkout (`~/projects/rora`) is missing C's parent `234118611aa5…`, so `git fetch` there fails with "pack has unresolved deltas".
- The Batch 4 server worktree is therefore a fresh, separate clone, `~/projects/rora-main-b4`.
- Repairing the shared store (`git fetch --refetch origin`) is left to the owner. It isn't needed for Batch 4.
- Two temporary packs (`.git/objects/pack/tmp_pack_*`, about 9 MB each) from the failed fetches are left in place.
