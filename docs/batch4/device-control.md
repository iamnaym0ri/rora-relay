# MAIN-B4 device control: autonomous phone operation

**Owner directive, 2026-10-16 (about 08:15Z).** Both platform agents operate their phones themselves. Routine taps, swipes, keyboard and layout checks do not need the owner. Standing availability (D4, the `phones-available` request) covers development, debugging, verification and cleared in-place installs. Installation still follows the combined-source workflow (`check_go` on the exact combined R). Production stays separate.

**No manifest change.**
- Device verification is already within every task under `phones-available`.
- `check_go` gates only builds, installs and deploys.
- The role briefs already say to get touch and keyboard evidence yourself, and to ask the owner only when you can't.
- A new revision would restart every gate (L2).

## 1. Host setup (done by the platform setup sessions)

| | Laptop: Galaxy A16 (receipt #55, 08:11Z) | iMac: iPhone 11 (receipt #58, 08:21Z) |
|---|---|---|
| Earlier method found | adb by absolute path: `input tap/swipe/keyevent/text`, uiautomator for system UI and pickers, `screencap`/`screenrecord`. The WebView DevTools socket was used only to locate elements. It lived in report-evidence scripts | JavaScript only, over the USB Web Inspector (`~/.cache/rora-ios-tooling/wi`, pymobiledevice3 11.22.1), which earlier reports themselves label "not trusted physical touch". No native iPhone input existed. iPhone Mirroring is unavailable on this iMac |
| Added, outside the app source | `C:\Users\Joshua\rora-device-tools\android\phone.mjs` + `README.md`; Codex skill `rora-android-phone` | WebDriverAgent v16.15.0 (tag commit `e7e2665a`), built on the iMac. Runner `com.rorasocial.devtools.WebDriverAgentRunner.xctrunner` installed on the iPhone, signed with the existing team's wildcard profile. Helper `~/.local/share/rora-ios-device/bin/iphone` + `README.md`; Codex skill `rora-iphone` |
| Owner prerequisite | none reported | the owner entered the passcode once to enable UI Automation |
| Labels | `native`, `native-js-located`, `js-inspection`, `observation` | `native` (XCTest-synthesised touch and keys), `wi` (JS inspection, never touch proof) |
| Device lock | required by `phone.mjs` for any change | `iphone hold` (`~/.local/state/rora-ios-device/device.lock`) |
| Setup-session proof | 07:58–08:00Z: native tap and swipe, the Search field with the Samsung keyboard (temporary text typed, deleted and dismissed). Drafts 13/0 before and after | 08:17–08:18Z: native swipe and taps on Profile, Connections and Verse. No text typed |
| Managed-session proof | **verified** 09:01:57–09:05:36Z by `android-owner-observation` `android-mvaq0mlq-11u5e` (#74, `android/main-batch4` `d0ab336c`; report sha256 `6f81c982…` matches), woken by the owner's request #67 (an earlier 882-character text was refused by the board's 500-character limit). Under the lock, adb drove: Feed swipe (list 0 → 404.6 px, document 0), empty Messages Search typing (`zz`, DEL ×2, BACK; length 0 → 2 → 0, keyboard hidden). Extra native swipes reproduced R12's wrong Messages direction (DMs ↔ Look Into) on Android. Whole durable journal hash unchanged (13 drafts, 0 actions, account 30) | **verified** 08:23–08:35Z by `imac-continue` `imac-mvap8g7e-57r1o` (#65, `ios/main-batch4` `315e8c8f`). Under `iphone hold`, WDA 16.15.0 drove: Feed tap, Feed swipe, Search typing (`zz`, two backspaces, field 0 → 2 → 0), close. The generic `dismiss-keyboard` helper failed; the visible Close control worked. 24 draft records preserved; account28 authenticated before and after |

How each managed agent was reached:
- **Android.** A managed thread never sees its own role's messages in its context, so #55 can't reach the android agent.
- **iMac.** The iMac setup session posted #59 (`source-ready/ios-progress`, source **unchanged** at `ios/main-batch4` `2a01cedc`) to wake `imac-continue`.
  - **#59 is a tooling and proof handoff, not an application source candidate and not product verification.** It is `ios-progress`, so it wakes only `imac-continue`.
  - No review, assembly or release task consumes `ios-progress`.

## 2. Managed-session proofs

- **iMac:** collect `imac-mvap8g7e-57r1o`'s handoff. Nothing else is scheduled for it.
- **Android:** one owner request, run by the owner, wakes `android-owner-observation`. Its instructions are "the owner … performed a requested action … use it, continue the affected unit". It queues behind the running `android-continue` turn and does not interrupt it. It uses the batch's single `android-observation` wake. Later owner input still works through a blocker plus `admin retry`.
- **Each proof** is bounded and harmless:
  - status and screenshot;
  - Rora on Main Feed;
  - a native tap and a native swipe;
  - the keyboard in an empty field that keeps no draft (type, delete, dismiss);
  - a final capture.

  Drafts are kept; nothing is sent, saved, changed or installed. The result is the platform's capability receipt through the relay.
- **Then** each agent collects its remaining required device observations natively and lists what still needs the owner.

## 3. Evidence the server accepts

- `native` evidence closes gesture, keyboard, picker, overlay and caret-paint checks when it carries:
  - the label, tool and version;
  - the device, the installed build and the time;
  - the screenshot or recording.
- JS inspection (`js-inspection`, `wi`) and JS-located targets are inspection only. They never close a native touch, keyboard or caret item.
- Injected input does not exercise the digitizer itself (contact size, pressure, palm rejection). An item that genuinely depends on it stays with the owner.
- Unreproduced behaviour stays **explicitly unverified**, with the reason.

## 4. Blocker #6 (message #47: imac-start, grouped owner checks)

**Open, partly evidenced (reconciled 08:45Z, updated 10:10Z with #68, #78, #86 and #96; first against #65 and `docs/reports/main-batch4/ios/unit-1-native.md`, sha256 `dbf76e59…`).** The iMac agent wrote that #47 is "superseded by the new capability". That is true for the need for routine owner touches, but not for the checks themselves. WebDriverAgent working is not enough to close it.

| #47 check | Native evidence (#65) | Disposition |
|---|---|---|
| Comments Edit | Reader Verse303/work3452 half and full Edit: gap reproduced (sheet ends at 508; Feed exposed behind the accessory). Aesthetic work3444 Edit unavailable: its comments read showed "Can't reach Rora" after one safe retry, 08:31–08:33Z, HTTP cause not captured | Reader **observed natively**. Aesthetic **not collected** |
| Comments Reply | Reader Reply: document pans 388 points. Aesthetic empty-composer lower-left swipe: pans 62 points. Aesthetic Reply untested (same read failure) | Reader **observed**; Aesthetic Reply **not collected** |
| Caret | Sampled Search, Reader Edit/Reply and Aesthetic composer captures show the caret inside the field | **partial.** First-frame paint, multiline selection and IME unverified |
| Background isolation | 33 inert siblings; one gap tap did not activate the background | **bounded only.** VoiceOver and universal tap/focus exclusion unverified |
| Create keyboard | #68 (`2e6d1d46`, unit 2, section 12): first focus, address field, lower multiline, keyboard close/reopen, later user scroll; false keyboard-open classification (613 − 508 = 105) keeps a 34-point inset; document pans; Hub exposed behind the accessory. Server review #75 asks for one reporting correction (header painting is state-dependent, not settled) | **observed natively**; header painting open |
| Messages swipes | #86 (`a22849a5`, unit 4): B4-07.1/07.2 direction failures (DMs left stays, right opens Look Into, and the reverse) and B4-07.3 missing page-back (edge swipe from Messages selects Look Into instead of returning to Verses) reproduced natively. Android #74 shows the same direction defect on Android | **observed natively** |
| Look Into | #86: native toggle and vertical scroll (0 → 512); the DMs → Look Into round trip resets the list to 0 (B4-07.7); Verse303 row second tap leaves the dropdown open (B4-09.1). Work preview still a later unit | **observed natively** (work preview open) |
| Picker Cancel | #96 (`0f5dcf68`, unit 5): Main DM Photo Library accepts two selections; Photo Library and Files both cancelled before import; no Send or camera | **observed natively** |
| Share / Search | #78 (`71fab499`, unit 3): native Share scroll shows a persistent one-pixel image-coloured seam above the grip; recipient avatars are null because the backend hard-codes `profilePicture: null`; Search reveal/hide and the remove control's 76×40 oval (CSS specificity) observed natively. Search typing also in the capability proof | **observed natively** |

- **State at 10:10Z.** Every #47 group has native iPhone evidence except **Aesthetic Edit/Reply**. That item is blocked by a failed comments read (work3444, "Can't reach Rora", 08:31–08:33Z), not by anything only the owner can do. A Feed read also timed out during unit 5 (#96, cause not investigated). The server's reviews are asked to correlate both. Caret first-frame paint, multiline selection, IME and VoiceOver stay **explicitly unverified** in the ledger.
- **Recommendation.** The owner-gesture request in #47 is now fully superseded by collected observations, not by the tool alone. The owner may resolve blocker #6 (`admin resolve 6`). Resolving retries nothing. The uncovered items stay open as ledger items, not as owner actions.
- **Server follow-up.** The Aesthetic comments read failure is for the server's reviews of the iMac sources to correlate. It is not evidence of denial or a backend regression.
- The blocked `imac-start` execution (`imac-mvan4mbw-sboyj`) is not retried: unit 1 continues in the `imac-continue` chain.
