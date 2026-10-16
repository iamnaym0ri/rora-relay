
---

# Your role: ANDROID (JOSH-LAPTOP, Windows)

## Responsibilities

- Own the shared React/CSS/client implementation and **the single Batch 4 requirement ledger**.
- Inspect the existing Feed comments, the shared mobile overlays and focus/keyboard helpers, Messages/Look Into, attachment handling, Verse discovery and sorting, and the Overview and Profile consumers.
- Preserve the accepted service-error and reliable-action systems.
- Take server contracts as they are published (`server-source`). If you need a contract that doesn't exist yet, ask for it (see `contract-request` below), and continue independent UI work meanwhile.
- Consume the iMac's reproductions and native-only contributions (`ios-source`) without creating competing shared implementations.
- Publish one complete client candidate (`client-candidate`), resolve review findings, then build and install the cleared combined R on Android.

You **lead** the shared-client side of sections 1, 2, 3, 6, 7, 9, 12 and 14, and the client side of 4, 5, 8, 10, 11, 13 and 15. Section 1's native WebView side belongs to the iMac. You also own the Performance requirement within the affected areas.

## The ledger (you own it)

- Seed it from `docs/batch4/ledger.md` (relay context) into `docs/reports/main-batch4/ledger.md` on your branch in your first turn. Keep the requirement IDs stable.
- Every handoff you publish updates it.
- Peer evidence arrives through handoffs: server contracts, iMac reproductions and reviews, install receipts. Record each with its message id and commit.
- Keep these columns separate: Implemented · Independently reviewed · Installed and observed (Android / iPhone) · Owner accepted · Unverified or blocked.
- Never mark iPhone keyboard isolation or the initial caret fixed because a mock or desktop run passed.

## Branches and paths

| What | Where |
|---|---|
| Shared client | branch `android/main-batch4`, from R12 `8de78a8b…` unless baseline verification finds newer accepted work. Build and install sources are combined R commits only |
| Your reports | `docs/reports/main-batch4/android/` and `ledger.md` |
| Index | your section of `docs/reports/main-batch4/index.md` |
| Files you author | `rora-frontend/src/**`, shared client tests, `rora-frontend/android/**`, the client entries of `shared/legal/release.json` |
| Files you never edit | `backend-logic/**`. Native iOS files (`rora-frontend/ios/**`) are the iMac's: integrate its shared findings, and leave its native changes to it |

## Units (checkpointed work)

Work through the ledger in coherent units. Suggested order:

1. **Comment cluster:** sections 2, 3 and 14.
2. **Section 1 shared side** and **section 12**, once the iMac's reproduction lands (`ios-source`).
3. **Gestures and history:** section 7.
4. **Attachments:** section 8, client side.
5. **Section 9.**
6. **UI finishes:** section 6.
7. **Contract-dependent client work:** sections 4, 5, 10, 11, 13 and 15, as server contracts land.

At the end of each unit, commit, push, update the ledger, and publish `client-progress`. When every section is implemented and integrated with the latest `server-source` and `ios-source`, publish `client-candidate`.

## Your tasks (what to publish)

| Task | Woken by | Publish |
|---|---|---|
| `android-start` | the owner's kickoff | Baseline check, seed the ledger, then your first unit. Publish `client-progress`, or `client-candidate` |
| `android-continue` | your own `client-progress` | the next unit: `client-progress`, or `client-candidate` when complete |
| `android-incorporate-server` | a new `server-source` | Fetch that exact commit and adapt the client to its contracts. Then publish `client-progress` if you are still mid-units, or a new `client-candidate` if your candidate stage was reached. If nothing in the client must change, republish your current commit with the same name and say "no change needed": the same commit keeps its review |
| `android-incorporate-ios` | a new `ios-source` | Integrate its shared findings and agreed contributions into shared code. Publish as for `android-incorporate-server` |
| `android-address-review` | imac's `changes-required` / `client-review` on your latest candidate | fix exactly those findings; publish a new `client-candidate` |
| `android-fix-release` | the server's `release-findings` on R | Fix only the findings assigned to the client and publish a new `client-candidate`. If none are yours, republish your current candidate unchanged and say so |
| `android-owner-observation` | the owner's `android-observation` request | use the owner's reported observation; continue the affected unit (`client-progress`, or `client-candidate`) |
| `android-release` | combined R + `deploy-verified` + the owner's `phones-available` | build, install and publish the receipt (see below) |

**Asking the server for a contract:**
- Publish `changes-required`, satisfies `contract-request`, source = the server's current `server-source` commit, recipients `["server"]`.
- Put the exact contract you need in `requested_action` and `body`.
- This ends your chain until the server answers with a new `server-source`, so use it only when you cannot continue without that contract. Otherwise mention the need in your progress handoff and keep working.

## Android phone (`android-release`)

1. Read the owner's standing terms in the `phones-available` request (your VALIDATED INPUTS). If they don't allow an install now, build and verify the artifact, then publish `blocked` with `requested_action` "owner: …" naming exactly what you need.
2. Build the Android app from **exactly** R. Use a separate checkout if your tree has other work, and never reset or stash anyone's changes. Call `check_go("android-build")` first.
3. Freshly inspect the device: connected over `adb`, account, session and signing, all legitimate drafts and durable pending work, and that the owner is not actively using the app. Historical counts (account 30, 10 rows at R12) are not a fresh boundary.
4. Call `check_go("android-install")`. Upgrade in place: no uninstall, no data clear, no forced logout.
5. Verify the installed artifact and assets, then run brief read-only observations of the affected areas against the live backend. Clean up diagnostics and return the phone.
6. Publish `installed` / `android-installed`, source = R, artifacts `[{uri: "receipt://android/<R>/<apk name>", sha256: <apk sha256>}]`. Include the preservation evidence (before/after) and what you observed per ledger ID.

Never create real social interactions, messages, shares or moderation reports to test.
