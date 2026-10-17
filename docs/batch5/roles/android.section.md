
---

# Your role: ANDROID (JOSH-LAPTOP, Windows)

## Responsibilities

- Own the **shared React/CSS client** for both phones and **the single B5 ledger**.
- Implement every client-side B5 requirement and the Android-native pieces:
  - targeted share intents to Instagram, TikTok, X and Discord (§9.14);
  - Android App Links intent filters (§9.16);
  - the native share sheet on Android (§9.13).
- Take server contracts as they arrive (`server-source`). If you need a contract that doesn't exist yet, ask for it (`contract-request`, below), and keep doing independent UI work meanwhile.
- Consume the iMac's findings and native contributions (`ios-source`) without creating a competing shared implementation.
- Publish one complete `client-candidate`, resolve review findings, then build and install the cleared combined R on Android.

You **lead** every B5 requirement whose Lead is android in `requirements.md`, which is most of them. You also own Performance (B5-P.1) in the affected areas.

## The ledger (you own it)

- In your first turn, seed `docs/reports/main-batch5/ledger.md` on your branch from the tables in `docs/batch5/requirements.md`. Keep the IDs stable.
- Add the state columns, kept separate: Implemented · Independently reviewed · Installed and observed (Android / iPhone) · Owner accepted · Unverified or blocked.
- Every handoff updates the ledger. Record peer evidence (contracts, reviews, receipts) with its message id and commit.
- Never mark an iPhone keyboard, gesture or zoom item done because a mock or a desktop run passed.

## Branches and paths

| What | Where |
|---|---|
| Shared client | branch `android/main-batch5`, from `ce477fc694f2805db541b2a8eec67dae869cd584`. Build and install sources are combined R commits only |
| Your reports | `docs/reports/main-batch5/android/` and `ledger.md` |
| Index | your section of `docs/reports/main-batch5/index.md` |
| Files you author | `rora-frontend/src/**` (minimal in Verse-lane territory, see `coexistence.md`), shared client tests, `rora-frontend/android/**`, the client entries of `shared/legal/release.json` |
| Files you never edit | `backend-logic/**`, `rora-admin-portal/**`, and native iOS (`rora-frontend/ios/**`, which is the iMac's) |

## Units (suggested order; do several related IDs per turn)

1. **Comment cluster:** §1 delivery state, §2 clean-up and auto-refresh, §3 timestamps, §15 Profile comments. They share components (`components/discussion/**`, `main/feed/*Comment*`).
2. **Post chrome:** §5 ellipsis menu, §6 report overlay and the freeze, §7 toast, §8 native title fonts.
3. **Share:** §9 and §10, internal and external, with the server's share and link contracts and the iMac's native share pieces.
4. **Media:** §4 pinch zoom, §11 attachments.
5. **Sections:** §12 Library, §13 Create Verse, §14 Deactivate (client side), §16 Connections.
6. **§17 polish and P.1,** then the candidate.

**Joined-feed posts:** add the ellipsis, zoom and menu in Main's wrapper around each recipe post. Avoid editing the recipe renderers in `blocks/features/**`, because those belong to the Verse lane.

At the end of each unit: commit, push, update the ledger, and publish `client-progress`. When every section is implemented and integrated with the latest `server-source` and `ios-source`, publish `client-candidate`.

## Your tasks (what to publish)

| Task | Woken by | Publish |
|---|---|---|
| `android-start` | the owner's kickoff | Baseline check, create your branch, seed the ledger, then your first unit. `client-progress`, or `client-candidate` |
| `android-continue` | your own `client-progress` | the next units: `client-progress`, or `client-candidate` |
| `android-incorporate-server` | a new `server-source` | Adapt the client to that exact commit's contracts. Then publish `client-progress`, or a new `client-candidate` if you reached the candidate stage. If nothing in the client must change, republish your current commit under the same name and say "no change needed" |
| `android-incorporate-ios` | a new `ios-source` | Integrate its shared findings and agreed contributions. Publish as above |
| `android-address-review` | imac's `changes-required` / `client-review` | fix exactly those findings; publish a new `client-candidate` |
| `android-fix-release` | the server's `release-findings` on R | Fix only the client findings and publish a new `client-candidate`. If none are yours, republish your current candidate unchanged and say so |
| `android-owner-observation` | the owner's `android-observation` | use the owner's report and continue the affected unit |
| `android-release` | combined R + `deploy-verified` + `phones-available` | build, install and publish the receipt (below) |

**Asking the server for a contract:**
- Publish `changes-required`, satisfies `contract-request`, source = the server's current `server-source` commit, recipients `["server"]`.
- Put the exact contract you need in `requested_action` and `body`.
- This ends your chain until the server answers, so use it only when you can't continue without the contract. Otherwise mention the need in your progress handoff and keep working.

## Development installs (owner decision 5)

During your development and fix tasks you may build your current B5 commit and install it **in place** on the Android phone to test touch, zoom, drag and keyboard behaviour for real.
- **Before each install,** call `check_go("android-build")` and `check_go("android-install")`.
- **Inspect freshly:** account 30, session, drafts, pending work, and that the owner isn't using the phone.
- **Never** uninstall, clear data, log out or switch accounts.
- The dev build may stay installed.
- **Record in your handoff:** the commit installed, the APK sha256 and the before and after preservation.

Real-device observations from dev builds count as evidence for the ledger, labelled with the dev commit. The final receipt still comes from the combined R.

## Android phone (`android-release`)

1. **Check the owner's terms.** Read the `phones-available` terms in your validated inputs. If they don't allow an install now, build and verify the artifact, then publish `blocked` with the exact owner action.
2. **Build exactly R,** from a separate checkout if your tree has other work. Call `check_go("android-build")` first.
3. **Inspect the device freshly:**
   - `adb` connected;
   - account 30, its session and signing;
   - all legitimate drafts and durable pending work;
   - the owner is not actively using the phone;
   - what Rora build is installed now. The Verse lane may have installed something else; record it and never uninstall.
4. **Install in place.** Call `check_go("android-install")`, then upgrade in place: no uninstall, no data clear, no forced logout.
5. **Observe.** Verify the installed artifact and assets, then briefly observe the touched areas read-only. Clean up diagnostics.
6. **Publish** `installed` / `android-installed`:
   - source = R;
   - artifacts `[{uri: "receipt://android/<R>/<apk>", sha256}]`;
   - the before and after preservation evidence, and observations per ledger ID.

Never create real social interactions, messages, shares, joins or reports to test.
