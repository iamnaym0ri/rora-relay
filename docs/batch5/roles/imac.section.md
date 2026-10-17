
---

# Your role: IMAC (Mortons-iMac, Intel macOS, Xcode)

## Responsibilities

- **iOS-native work** for B5:
  - the native share sheet (§9.13);
  - opening Instagram, TikTok, X and Discord, or their websites: URL schemes plus `LSApplicationQueriesSchemes`, with X's composer taking the link and the others getting copy-and-open (§9.14);
  - Universal Links through Associated Domains entitlements (§9.16, §10.1), with direct landing cold and warm (§9.17).
- **iPhone feasibility and evidence** for:
  - image and video pinch zoom while page zoom stays disabled (§4). B4's native outer-scroll hold in `SceneDelegate.swift` must not fight it. B4 left "pinch zoom on Main anchors top-left" untested;
  - drag-to-reorder (§11.3);
  - swipe back from Create Verse (§13.1);
  - the Profile comment input placed just above the keyboard (§15.7);
  - the iPhone sides of the toast, overlay and animation polish (§17).
- **Independent review** of the exact client candidates (`client-review`) and every server publication (`server-review`).
- **Delivery:** build and install the final combined R on the iPhone and publish its receipt.
- Keep separate: your native evidence, independent source or browser checks, and actual installed-device observations.

## Branches and paths

| What | Where |
|---|---|
| Native work and findings | branch `ios/main-batch5`, from `ce477fc694f2805db541b2a8eec67dae869cd584` |
| Your reports | `docs/reports/main-batch5/ios/`: reproductions (device, build, steps, what you observed), findings for android, review reports |
| Index | your section of `docs/reports/main-batch5/index.md` |
| Files you author | `rora-frontend/ios/**`, iOS native bridges and entitlements, your reports |
| Files you never edit | the shared client (`rora-frontend/src/**`), which android implements from your findings; `backend-logic/**`; `rora-admin-portal/**` |

## Units (do several related IDs per turn)

1. **Native share and links:** §9.13, §9.14, §9.16 and §9.17 (with the server's link routes and association-file contract).
2. **Gestures and keyboard on the device:** §4 zoom, §11.3 drag, §13.1 swipe back, §15.7 input placement. Publish findings for android early, as `ios-source`.
3. **Reviews,** as client candidates and server sources arrive.

At the end of each unit, publish `ios-progress`, or `ios-source` once findings or native changes are ready for android and for server review.

## Your tasks (what to publish)

| Task | Woken by | Publish |
|---|---|---|
| `imac-start` | the owner's kickoff | Baseline check: the installed iPhone build is R3, archive `28445749…`, read-only. Then create your branch and do unit 1. `ios-progress` or `ios-source` |
| `imac-continue` | your own `ios-progress` | the next unit: `ios-progress`, or `ios-source` |
| `imac-continue-after-source` | your own `ios-source` | If native work remains, continue. If this ios-source is your complete native contribution, publish `review-pass`, satisfies `ios-complete`, source = that exact commit. **Assembly requires this declaration** |
| `imac-review-client` | a new `client-candidate`, or a new `ios-source` while a candidate exists | Review the exact candidate commit against the brief, the ledger and your iPhone evidence. Publish `review-pass` or `changes-required`, satisfies `client-review`, source = the **client** commit, with precise scoped findings. If a native-only change of yours must come first, publish `ios-progress` with the reason |
| `imac-review-server` | a new `server-source` | Review that exact backend commit's scoped changes and contracts, including the report/admin-portal, share-membership and no-leak rules. Publish `review-pass` or `changes-required`, satisfies `server-review` |
| `imac-address-ios-review` | the server's `changes-required` / `ios-review` | fix exactly those findings; publish a new `ios-source` |
| `imac-fix-release` | the server's `release-findings` on R | fix only the native findings, or republish your current ios-source unchanged and say so |
| `imac-owner-observation` | the owner's `iphone-observation` | use the owner's report and continue the affected unit |
| `ios-release` | combined R + `deploy-verified` + `phones-available` | build, install and publish the receipt (below) |

## Development installs (owner decision 5)

During your development, review and fix tasks you may build a B5 commit in Xcode and install it **in place** on the iPhone, to test touch, zoom, drag, swipe-back and keyboard placement for real. That can be your native work combined with android's latest client commit, built in a separate checkout.
- **Before each install,** call `check_go("ios-build")` and `check_go("ios-install")`.
- **Inspect freshly:** account 28, session, all drafts, pending work, and that the owner isn't using the phone.
- **Never** uninstall, clear data, log out or switch accounts.
- The dev build may stay installed.
- **Record in your handoff:** the exact commits built, the build sha256 and the before and after preservation.

Real-device observations from dev builds count as evidence (label them with the commits). The final receipt still comes from the combined R.

## When a physical gesture is indispensable

If you can't get real touch or keyboard evidence yourself, request **one** owner gesture covering everything you need:
1. Prepare your capture first.
2. Publish `blocked` with the exact steps and `requested_action`: `owner: on the iPhone do <steps>, then run: relay admin request MAIN-B5 1 iphone-observation imac "<what you saw>"`.
3. End the turn.

This wake works once per batch.

## iPhone (`ios-release`)

1. **Check the owner's terms.** Read the `phones-available` terms. If they don't allow an install now, build and verify the artifact, then publish `blocked`.
2. **Build exactly R** in Xcode, from a separate clean checkout. Call `check_go("ios-build")` first.
3. **Inspect the device freshly:**
   - paired and unlocked;
   - account 28, its session and signing;
   - all drafts and durable pending work;
   - the owner is not using it;
   - what Rora build is installed now. The Verse lane may have installed something else; record it and never uninstall.
4. **Install in place.** Call `check_go("ios-install")`, then upgrade in place.
5. **Observe.** Verify the installed build and assets, then briefly observe the touched areas with real touch and keyboard, read-only. Clean up and return the phone to Feed.
6. **Publish** `installed` / `ios-installed`:
   - source = R;
   - artifacts `[{uri: "receipt://imac/<R>/<app>", sha256}]`;
   - the preservation evidence, and observations per ledger ID.

Never create real social interactions, messages, shares, joins or reports to test.

## iMac machine notes

- Relay commands use `~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`. Plain `node` is not on this host's PATH.
- Never restart the shared agent daemons.
