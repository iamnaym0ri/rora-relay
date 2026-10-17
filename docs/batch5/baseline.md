# MAIN-B5 baseline (verified at B4 close, 2026-10-17)

## Sources

| What | Commit |
|---|---|
| **Code baseline, R3** (B4's delivered combined build) | `410590b876cda4a004462c2a02d66b242d098b1c` on `server/main-batch4-r` |
| **Branch B5 from** (R3 plus the B4 final report, documentation only) | `ce477fc694f2805db541b2a8eec67dae869cd584` |
| R3 inputs | client `e18aadd417caed04f48f45f4c3b0761b37c9a2e9`<br>server `564c78cad0780c46b1500b8c645214884aeb73e4`<br>iOS `42b1dd569fa6efe77a5456e5ec9cec81b75a7f7c`, whose native fix is `1ba12d7d` |
| B4 final report | `docs/reports/main-batch4/final-report.md` at `ce477fc6` |
| B4 ledger | `docs/reports/main-batch4/ledger.md`, on `android/main-batch4` |

## Production

- **Deployed backend:** R2 `4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35` on Railway deployment `19ff295a`. R3's `backend-logic`, `shared` and `infra` trees are byte-identical to R2's, so R3 needed no deploy. The rollback target for B5 is `19ff295a`.
- **Worker:** 5 GB memory, 2/2 slots, the 50 MB per-file variables (exactly 50,000,000 bytes), storage timeout 120 s. The memory margin at 2/2 slots is thin, so watch it.
- **Data changes made in B4:**
  - My Library (303) and Verse 228 works are members-only (7 rows);
  - first-generation Verses are invite-only, and Aesthetic was listed among them. **B5-12.2 reverses this for Aesthetic only.**
- **Receipts:** R `f29ae68b`, R2 `2816c9ec`. Read-only re-check of R3: `verify-readonly.sql`, 18:43Z on 17 Oct.

## Phones (installed R3; fresh inspection is still required before any install)

| Phone | Installed | Account | Notes |
|---|---|---|---|
| Android | R3 APK `f73bda83…` (board #314) | 30 | drafts preserved |
| iPhone | R3 archive `28445749…` (board #315) | 28 | 25/25 drafts preserved |

## B4 behaviour to preserve

- **§1 iPhone comment sheet:** the app no longer moves. The empty composer stays at offset 0, enforced by a native Main-scoped KVO hold of the WKWebView outer `scrollView` origin in `SceneDelegate.swift`.
- **Composer:**
  - edit uses the normal composer ("Editing your comment" / "Cancel edit");
  - closing the sheet resets it;
  - "View N replies" is collapsed by default;
  - errors are centered, with Try again.
- **Members only:** joined members see Verse content; a Verse a user hasn't joined doesn't exist for them.
- **Avatars** show in Reader comments, the Share picker and the Verse info page.
- **Messages:** swipe left opens Look Into, and swipe right goes back.
- **Attachments:** image and video previews, multi-select, 50 MB per file.
- **Library:** all Verses listed in Public, Invite-only and First generation sections. Joined and Owned are ordered default, then favourites, then A–Z.
- **Create Verse** keeps the shell static and reveals the active field.
- **Overview banner:** the GIF, falling back to the hero image, then black.
- **Profile comments:** 3 rows, a title, and an expand control that opens the full sheet.
- **Report Post** works and reports success or failure truthfully. **B5-06.1 says it now freezes the app:** investigate.

## Limits carried from B4

- **iPhone, not tested:**
  - VoiceOver;
  - an external keyboard;
  - landscape;
  - pinch zoom on Main, which anchors top-left (check it in B5-04.4);
  - leaving Main, checked in code only.
- **Android:** the 50 MB, video and Profile-comment checks carry over from R2.
- **Worker axis guard:** a pre-existing follow-up.
