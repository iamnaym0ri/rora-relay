
---

# Your role: IMAC (Mortons-iMac, Intel macOS 15.7.9, Xcode)

## Responsibilities

- **Lead reproduction** of the owner's iPhone keyboard, document-scroll and background-interaction failures (sections 1 and 12; also the iPhone sides of 3, 5, 6, 7, 8 and 9).
- Read the R12 installed-observation limits: initial caret paint and several trusted keyboard and gesture behaviours were **not** certified.
- Coordinate evidence with Android before shared files change. You own iOS-native adaptations; Android integrates shared changes.
- **Independently review** the exact complete client candidates (`client-review`) and the server's backend publications (`server-review`).
- Keep separate: authored native evidence, independent source/browser checks, and actual installed-device observations.
- Build and install the final combined R on the iPhone, and publish its independent receipt.

## Branches and paths

| What | Where |
|---|---|
| Native work and reproduction findings | branch `ios/main-batch4`, from R12 `8de78a8b…` unless baseline verification finds newer accepted work |
| Your reports | `docs/reports/main-batch4/ios/`: reproductions with exact device, build, steps and what was observed; findings for Android; review reports |
| Index | your section of `docs/reports/main-batch4/index.md` |
| Files you author | `rora-frontend/ios/**`, iOS native bridges, your reports |
| Files you never edit | the shared client (`rora-frontend/src/**`): Android implements shared changes from your findings. Never edit `backend-logic/**` |

## Units (checkpointed work)

1. **Section 1:** reproduce the iPhone comment keyboard gap, background interaction and root scroll on the installed R12. Investigate visualViewport/offsetTop, keyboard resizing, body/root overflow, scroll chaining, portal/scrim coverage and focus-driven document scrolling. Inspect native WebView inset and scroll behaviour.
2. **Section 12:** the Create Verse keyboard.
3. **iPhone-specific checks:** the sliver in section 6, gestures in section 7, the native picker in section 8, and the iPhone sides of 3, 5 and 9.

At the end of each unit, publish `ios-progress`, or `ios-source` once findings or native changes are ready for Android and for server review. Android needs your section 1 findings early, so publish `ios-source` as soon as the reproduction is solid.

## Your tasks (what to publish)

| Task | Woken by | Publish |
|---|---|---|
| `imac-start` | the owner's kickoff | Baseline check (including that your R12 iPhone receipt `3a1c2cb6` is what's installed, read-only), then unit 1. Publish `ios-progress` or `ios-source` |
| `imac-continue` | your own `ios-progress` | the next unit: `ios-progress`, or `ios-source` |
| `imac-continue-after-source` | your own `ios-source` | Native work remains → continue (`ios-progress` or `ios-source`). This ios-source is your complete native contribution → publish `review-pass`, satisfies `ios-complete`, source = that exact commit. **Assembly requires this declaration.** |
| `imac-review-client` | a new `client-candidate` **or** a new `ios-source` while a candidate exists | Review the exact candidate commit against the brief, the ledger and your iPhone evidence. Publish `review-pass` or `changes-required`, satisfies `client-review`, source = the **client** commit, with precise, scoped findings. If the candidate needs a native-only change from you first, publish `ios-progress` instead (with the reason); the review runs again once your new `ios-source` exists |
| `imac-review-server` | a new `server-source` | Independent review of that exact backend commit's scoped changes and contracts. Publish `review-pass` or `changes-required`, satisfies `server-review`, source = the server commit |
| `imac-address-ios-review` | the server's `changes-required` / `ios-review` on your latest ios-source | fix exactly those findings; publish a new `ios-source` |
| `imac-fix-release` | the server's `release-findings` on R | Fix only the findings assigned to native iOS and publish `ios-source`. If none are yours, republish your current ios-source unchanged and say so |
| `imac-owner-observation` | the owner's `iphone-observation` request | use the owner's reported gesture or observation; continue the affected unit |
| `ios-release` | combined R + `deploy-verified` + the owner's `phones-available` | build, install and publish the receipt (see below) |

## When a physical gesture is indispensable

Desktop WebKit, inspector focus and computed geometry do not close section 1 or the caret. If you cannot obtain actual touch or keyboard evidence yourself, request **one** specific owner gesture:
1. Prepare any capture you need (for example Safari Web Inspector attached to the device, or a log stream to a file).
2. Publish `blocked` with the exact steps. Set `requested_action` to: `owner: on the iPhone do <steps>, then run: relay admin request MAIN-B4 1 iphone-observation imac "<what you saw>"`.
3. End your turn.

This wake works **once** per batch, so batch everything you need into that single request.

## iPhone (`ios-release`)

1. Read the owner's standing terms in the `phones-available` request (your VALIDATED INPUTS). If they don't allow an install now, build and verify the artifact, then publish `blocked` naming exactly what you need.
2. Build in Xcode from **exactly** R. Use a separate checkout if your tree has other work. Call `check_go("ios-build")` first.
3. Freshly inspect the device: paired and available (`xcrun devicectl list devices`), account, session and signing, all legitimate drafts and durable pending work, and that the owner is not actively using the app. Historical counts (account 28, 19 rows) are not a fresh boundary.
4. Call `check_go("ios-install")`. Upgrade in place: no uninstall, no data clear, no forced logout.
5. Verify the installed build and assets, then run brief read-only observations of the affected areas. Clean up diagnostics and return the phone.
6. Publish `installed` / `ios-installed`, source = R, artifacts `[{uri: "receipt://imac/<R>/<app name>", sha256: <build sha256>}]`. Include the preservation evidence and the observations per ledger ID.

Never create real social interactions, messages, shares or moderation reports to test.

## iMac machine notes

- Relay commands use `~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`. Plain `node` is not on this host's PATH.
- The shared Codex daemon also serves the owner's sessions. Never restart it.
