# MAIN-B5: Rora Main Refinement Batch 5 (requirements)

The coordinator synthesized these from the owner's words (`owner-words.md`, verbatim) and the owner's answers of 2026-10-17 (at the end). **The owner's words are the intent:** where this text and the owner's words differ, the owner's words win, and you flag the difference in your handoff.

- **Code baseline:** R3 `410590b876cda4a004462c2a02d66b242d098b1c`. This is B4's delivered combined build, installed on both phones.
- **Branch from:** `ce477fc694f2805db541b2a8eec67dae869cd584`, the tip of `server/main-batch4-r`. It is R3 plus the B4 final report, documentation only.
- **Repository:** `github.com/iamnaym0ri/rora`.

**In scope:** Rora Main's own surfaces.
- the Joined Verse feed: the Verse bundles in Main's Feed;
- the comment and discussion overlays;
- Share;
- Messages;
- the Verse section (Library, Create Verse);
- Overview, Profile and Connections;
- the backend and admin-portal pieces those surfaces need.

**Out of scope:** the insides of the Verse recipes (Channel Hub, Reader, Showcase UI, the command panel). They belong to a separate **Verse lane** that runs at the same time outside this batch. Read `coexistence.md` before you touch any file near a Verse entry point.

This file is also the ledger seed. Each table row is one stable requirement ID. Android seeds the live ledger (`docs/reports/main-batch5/ledger.md`) from these rows and adds the state columns.
- **Lead** = the role that delivers the requirement.
- **Partner** = the roles that supply contracts, native work or evidence.

## Universal rules (apply to every section)

- **U1. Rora toast.** "Rora toast" means Rora's own in-app toast (§7). The owner now wants toasts for the outcomes of user actions: sent, copied, reported, joined, and a user-friendly error. This replaces the earlier "no toasts" preference for those outcomes only. Errors that are not the outcome of a user action stay in place, where they occur.
- **U2. Automatic refresh.** Every manual Refresh control this batch removes is replaced by a background refresh:
  - it runs on open, on resume or focus, and periodically or in realtime where the existing contracts allow;
  - it never resets scroll position, an open composer or a selection;
  - it shows no banner and no spinner bar.
- **U3. No real actions.** Never create real reports, shares, messages, comments, likes, joins or bug reports to test. Use isolated fixtures.
- **U4. Preserve.** Keep intact:
  - reliable-action semantics: same operation ID and payload, status-first recovery, never a blind resend;
  - authorization and membership rules: members-only Verses stay invisible to non-members;
  - session preservation, focus ownership and modal isolation;
  - B4's native iPhone fix: the Main-scoped outer-scroll hold in `SceneDelegate.swift`.
- **U5. Finish.** Every visual change must look right on both phones at real sizes, in Rora's pure-black style, with no clipping and smooth motion (no jumps or flashes).

## 1. Comment, reply and edit delivery state

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-01.1 | Remove the status banner at the top of the comment overlay that announces pending checks ("checking previous changes…" and similar) in every Joined Verse feed comment overlay | android | |
| B5-01.2 | Sending an edit shows the edited text in place at once, greyed while delivery runs. On success it turns normal (white). On failure it turns red, followed by two plain-word actions, "Retry" and "Report bug" (words acting as buttons: no underline, no button chrome) | android | |
| B5-01.3 | The same pending, success and failure presentation applies to replies (the owner asked to confirm this) and, for consistency, to new top-level comments | android | |
| B5-01.4 | "Retry" re-runs the same operation through the reliable-action path: same operation ID and payload, status-first when the outcome was uncertain. Never a resend under a new ID | android | server |
| B5-01.5 | "Report bug" files one bug report to the admin portal's **Bug Reports**, with the failure details attached automatically: operation type and ID, surface, error class, app version, platform. Message content is attached only as far as the existing bug-report policy allows. Then the Rora toast "Reported" appears with an animated checkmark | server | android |
| B5-01.6 | The "edited" marker moves from the timestamp to the end of the message text: small, grey, inline after the last word. This applies to every comment, reply and discussion message in Main and Profile | android | |

## 2. Comment overlay clean-up and automatic refresh

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-02.1 | Remove the metadata message "This view may not include every comment…" (and its variants) from every comment and discussion overlay: the Joined Verse feed for every Verse type (including the Aesthetic comments overlay), Profile Verse post comments, and any other Main comment surface | android | |
| B5-02.2 | Remove the "Refresh comments" control everywhere. Comments refresh automatically in the background (U2): new comments, edits and deletions appear while the overlay is open, with no user action | android | server |
| B5-02.3 | Remove "Only replies in this view are counted" (and its variants) from every comment section and overlay | android | |

## 3. Relative timestamps

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-03.1 | Comment, reply and discussion timestamps use Instagram-style ages, which update while visible: 1s…59s, 1m…59m, 1h…23h, 1d…6d, 1w…4w, then a date ("1 Jan", "23 Feb", "14 Dec"). A date from an earlier year adds the year ("14 Dec 2025"; coordinator default) | android | |
| B5-03.2 | One shared formatter is used everywhere comment-like timestamps appear in Main and Profile, with no diverging copies | android | |

## 4. Pinch zoom on media in the Joined Verse feed

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-04.1 | Page and platform zoom stay disabled throughout Rora on both phones, with no viewport-zoom regression | android | imac |
| B5-04.2 | Pinching an image in the Joined Verse feed zooms it Instagram-style:<br>• the image lifts above the feed and follows both fingers (scale, and pan around the pinch point), while the rest of the screen dims;<br>• on release it animates smoothly back to its place and size;<br>• there are no side effects: no scroll jump, accidental like, open or tap-through.<br>Research Instagram's behaviour and match it | android | imac |
| B5-04.3 | Videos zoom the same way, keeping their play or pause state | android | imac |
| B5-04.4 | Zoom works on the posts of every Verse type in the Joined feed. On iPhone it must not fight the B4 native outer-scroll hold. B4 recorded "pinch zoom on Main anchors top-left" as untested, so check it | android | imac |

## 5. Post menu on every Joined Verse feed post

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-05.1 | Every post in the Joined Verse feed, of every Verse type (Aesthetic, Reader, Showcase, Channel Hub and older pre-recipe Verses), has a vertical ellipsis at the top right of its own container. Aesthetic's existing ellipsis is the reference. Size it to match the post's stats icons, neither oversized nor tiny | android | |
| B5-05.2 | The ellipsis opens a small menu with **Report** and **Save** for every post. Save uses the existing save contract for each post type. Where a type has none, the server provides one | android | server |

## 6. Report flow

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-06.1 | Find and fix the app freeze when Report is tapped. Name what runs and why, with file evidence | android | server |
| B5-06.2 | Report opens a centered overlay: 80% of the screen height, spread equally from the center, pure black, with a thin border and a moderate corner radius | android | |
| B5-06.3 | Contents, in order:<br>• a title;<br>• single-choice reasons: Spam · Harassment or bullying · Hate speech · Violence or gore · Nudity or sexual content · Child sexual abuse material (CSAM) · Self-harm or suicide · Copyright or intellectual property · Misinformation · Other;<br>• an "Additional information" field;<br>• the **Report** button, at the very end.<br>Choosing **Other** makes additional information required, and Report stays disabled with the reason shown in place until it is filled. The owner named gore, CSAM, copyright and other; the rest of the list is the coordinator's default | android | |
| B5-06.4 | On success, the Rora toast "Report sent" appears with an animated checkmark and the overlay closes. On failure, the red-X toast shows a user-friendly error and the overlay keeps what was entered | android | |
| B5-06.5 | The report is stored with its reason category and lands in the admin portal's **Reports**, which can be filtered and grouped by reason. Each report shows the post, Verse, reporter and time. Moderators review it and decide (remove or keep), and the decision is recorded | server | |
| B5-06.6 | Every Main item that already has a Report action uses this same overlay | android | |

The **server** owns `rora-admin-portal/**` in this batch. Test only with isolated fixtures (U3).

## 7. Rora toast

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-07.1 | Refine Rora's internal toast in look and motion:<br>• success = an animated checkmark with a short label ("Sent", "Copied", "Report sent", "Reported", "Joined");<br>• failure = an animated red X with a short user-friendly error.<br>Only for outcomes of user actions (U1) | android | |
| B5-07.2 | Joining a Verse from a share prompt or a Verse preview shows a celebratory toast | android | |

## 8. Verse titles in their native font

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-08.1 | Each Verse bundle title in the Joined Verse feed (for example the Aesthetic or Reader bundle) is set in that Verse's native title font, not a generic font for all | android | server |
| B5-08.2 | Each Profile Verse post shows its Verse title in the Verse's native title font. Only the font changes, not the size or anything else | android | |

## 9. Share overlay for Verse posts

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-09.1 | The overall share overlay title is a little bigger and lighter in weight | android | |
| B5-09.2 | Internal sharing comes first and external below it (they swap places) | android | |
| B5-09.3 | The internal section is titled **"Share with friends"** (was "Share in Rora"), a little bigger and lighter, and the metadata line beneath it is removed | android | |
| B5-09.4 | The share overlay shows the native post preview for every Verse type, as Aesthetic does now. Find and fix why Reader posts don't show | android | server |
| B5-09.5 | Internal sharing works for posts of every Verse type. Today only Aesthetic works; find out why | android | server |
| B5-09.6 | Friends are multi-select by default. A **Send** button sits in a button island, centered horizontally at the bottom of the container. Sending shows the Rora toast "Sent" | android | |
| B5-09.7 | The recipient sees the shared post in DMs as the post itself (a post card, as Aesthetic shares appear today), for every Verse type | android | server |
| B5-09.8 | If the recipient **is a member** of that Verse and taps the card, the post opens in a centered overlay. They can interact exactly as in the Joined feed: like, comment (opening the same comment overlay), share, and the Report/Save menu | android | |
| B5-09.9 | If the recipient **is not a member of a public Verse**, tapping shows a prompt with **Join**, **Cancel** and **Preview**:<br>• Join joins and opens the post;<br>• Preview opens the Verse preview, where they can join;<br>• joining either way shows the celebratory toast | android | server |
| B5-09.10 | If the Verse is **invite-only or first generation** and the recipient is not a member, the DM shows a locked "Invite-only Verse" card (owner decision). Tapping it says the Verse is invite-only and offers only Close: no preview, no join, and no content in the payload. The server enforces this | server | android |
| B5-09.11 | External sharing is one row of six circular icon buttons, each with its name below: **Copy link · Share to · Instagram · TikTok · X · Discord** | android | |
| B5-09.12 | Copy link copies the post link and shows the Rora toast "Copied" | android | |
| B5-09.13 | **Share to** replaces the broken "share with app" and opens the phone's own native share sheet with the link | android | imac |
| B5-09.14 | Instagram, TikTok, X and Discord open the installed app, or that service's website if the app isn't installed.<br>• **Android:** the link goes straight to the app (targeted share).<br>• **iPhone** (owner decision): X opens its post composer with the link. Instagram, TikTok and Discord copy the link (Rora toast "Link copied — paste it in a chat") and then open the app or website | android | imac |
| B5-09.15 | Shared links unfurl as a rich preview card, as a YouTube link does: the post image or video thumbnail, the post or Verse title, and Rora branding. This comes from Open Graph and Twitter Card metadata served on the share URL. A bare link is not enough | server | |
| B5-09.16 | A Rora post link opens the Rora app directly on that post when the app is installed (Android App Links, iOS Universal Links). Otherwise the website shows the post, with membership rules applied. The app-store redirect waits for store registration and is out of scope. Domain, hosting, DNS and environment steps go in the release proposal as owner actions | server | android, imac |
| B5-09.17 | A deep-link tap lands directly on its destination, cold or warm, following the owner's deep-link rules (no intermediate screens). Verify it frame by frame | android | imac |

## 10. Profile share overlay

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-10.1 | The profile share overlay gets everything in §9 for the profile link: the six-button external row, Copy link and Share to, app handling, the rich preview, deep links, multi-select and the Send island | android | server, imac |
| B5-10.2 | The order is the reverse of Verse posts: **external first**, internal second | android | |
| B5-10.3 | The internal section is titled **"Share profile within Rora"**. It has a search bar that finds any Rora user by username, with candidates appearing as the user types, the same way the main Search does, styled like "Share with friends". Multi-select, Send island, "Sent" toast | android | server |
| B5-10.4 | Keep the profile banner background in this overlay, and apply the §9 title refinements | android | |

## 11. Messages: media attachments

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-11.1 | Image previews before sending show no file name. Each image fills its square preview container completely | android | |
| B5-11.2 | The remove (X) control is smaller, a subtle red, and sits at the bottom right of each preview | android | |
| B5-11.3 | Drag a preview to reorder it (first becomes second and vice versa) | android | imac |
| B5-11.4 | On Send, the images appear in the chat at once as one Discord-style group (a grid, in the chosen order) that still looks like it is sending, while upload and checks run in the background. A failure follows the §1 pattern: red, with Retry · Report bug | android | server |
| B5-11.5 | Videos behave the same: no file name, fill, X, reorder and grouped send | android | |

## 12. Verse Library

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-12.1 | Remove the "Refresh library" button at the top. The Library refreshes automatically in the background (U2) | android | |
| B5-12.2 | Aesthetic Verse leaves First generation and becomes **Public**, not invite-only, because every new Rora user is joined to it automatically. This reverses B4's members-only setting for Aesthetic only. It is a production data change, made under the owner's grant | server | android |
| B5-12.3 | The Car, Tech and Anime Verses move into a new **Predefined** section | server | android |
| B5-12.4 | Sections appear in this order: **Predefined → Public → Invite-only → First generation**, with Verses A–Z within each (owner decision) | android | server |

## 13. Create Verse

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-13.1 | Swiping back from Create Verse returns the user to where they were before, on both phones | android | imac |
| B5-13.2 | The **Assemble Verse** button uses the same deep maroon red as the Verse section, not pink | android | |

## 14. Overview: Deactivate

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-14.1 | Find out what Deactivate does today and whether it works, with file and data evidence | server | android |
| B5-14.2 | Intended behaviour: Deactivate makes the user's own Verse subaccount **dormant**, so it no longer appears in that Verse until reactivated. It is reversible. Account and persona state is sensitive under AGENTS.md: write the change, explain it, and ask before applying it | server | android |
| B5-14.3 | The option is not offered for Verses the user owns, because deactivating would affect the other members. The server enforces this too | android | server |

## 15. Profile: Verse posts and their comments

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-15.1 | Covered by B5-08.2 (the Verse title in its native font). Track it there | android | |
| B5-15.2 | The metadata message and Refresh comments are removed here too (§2), to make room | android | |
| B5-15.3 | The expand icon becomes the two-diagonal-arrows icon | android | |
| B5-15.4 | At most three comments show at a time. If there are more, they scroll inside the comment container | android | |
| B5-15.5 | Add a thin but moderate gap between the comment container and the input field, the same as the gap between comments | android | |
| B5-15.6 | A focused input field gets a thin white border instead of blue | android | |
| B5-15.7 | When the input is focused and the keyboard opens, the page scrolls automatically so the input sits directly above the keyboard with a small gap. They must not touch | android | imac |
| B5-15.8 | Comment rows:<br>• a larger avatar;<br>• the display name in the same font the profile uses for display names;<br>• when the post's author comments, "Author" follows their display name, small and grey | android | server |

## 16. Connections area: Verse Activity · Connections · Friends Activity

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-16.1 | The blurred container no longer scrolls itself and respects the outer container's padding. Only the content inside it scrolls. This applies to all three tabs | android | |
| B5-16.2 | The tab titles become "Verse Activity", a connections icon (replacing "Connections") and "Friends Activity". A title never wraps: reduce its size so it fits on one row with its activity dot | android | |
| B5-16.3 | The activity dot is lime green when active (was teal), with no number | android | |
| B5-16.4 | Verse Activity:<br>• remove the inner "Verse activity" title at the top;<br>• remove the "Published: 4 · Cases: 2" line at the bottom, which is redundant with the timeline;<br>• what remains is Active now, the Today timeline and the last-seen info, fitting without internal scrolling | android | |
| B5-16.5 | Connections: remove the "Connections" title and the refresh button at the top of the blurred container. The content scrolls inside it | android | |
| B5-16.6 | Friends Activity: remove the title and the refresh button. The content scrolls inside the blurred container | android | |
| B5-16.7 | All three tabs refresh automatically (U2) | android | server |

## 17. Polish

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-17.1 | Fix any clipping, or rough or jumpy animation, found in the areas above or seen along the way. Record each one in the ledger | android | imac, server |

## P. Performance

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-P.1 | Add no new jank:<br>• background refreshes are throttled and cheap;<br>• zoom, drag-reorder and the toast animations run smoothly on both phones;<br>• optimistic sends never block input | android | server, imac |

## R. Release, preservation and coexistence

| ID | Requirement | Lead | Partner |
|---|---|---|---|
| B5-R.1 | Reviews bind to exact commits. iMac reviews the client candidate and every server-source. The server reviews every ios-source | server | android, imac |
| B5-R.2 | The server assembles one combined R on `server/main-batch5-r`, with one release proposal that bundles every production step:<br>• SQL and migrations, each with its sensitivity;<br>• the backend deploy;<br>• the web and domain steps for deep links and link previews.<br>The owner deploys it, or grants the server's direct session to, then confirms Backend live | server | |
| B5-R.3 | Deployment is verified read-only before any phone install | server | |
| B5-R.4 | Both phones install the same R in place, under the owner's phones-available terms, with fresh before and after preservation evidence (Android account 30; iPhone account 28 with all its drafts) | android, imac | |
| B5-R.5 | Nothing is uninstalled, data-cleared, force-logged-out or account-switched. No real sends (U3) | all | |
| B5-R.6 | Coexistence (`coexistence.md`):<br>• B5 sources contain no Verse-lane commits;<br>• every Verse-lane file B5 touches is declared in the handoff;<br>• every contact with Verse-lane work is reported | all | |
| B5-R.7 | The final report gives a result for every ID, kept separate: implemented · independently reviewed · installed and observed (Android / iPhone) · unverified or blocked. It also lists the Verse-lane contacts | server | |

## Verification

- **iPhone evidence is physical.** iPhone keyboard placement, pinch zoom, drag reorder and swipe-back need observations on the real device. Desktop WebKit or a mock is not evidence.
- **Observe after install.** After installing, each phone briefly observes the touched areas on the installed R, read-only (U3).
- **Report each ID honestly:** implemented, reviewed, installed and observed, or unverified with the reason.

## Owner decisions (2026-10-17, answers to the coordinator)

1. **"Report bug"** sends one bug report to the admin portal's Bug Reports, with the failure details attached automatically, then shows the "Reported" toast.
2. **Library:** the sections are Predefined → Public → Invite-only → First generation, with Verses A–Z within each.
3. **iPhone share to Instagram, TikTok or Discord:** copy the link and open the app (or its website). X takes the link directly. Android hands the link straight to the app.
4. **Invite-only or first-generation post shared with a non-member:** a locked card offering only Close, with no preview and no join.
5. **Development installs are allowed.** While working, android and imac may build their B5 development build and install it **in place** on their phone to test with real touch and keyboard. The latest dev build may stay installed until the final combined R replaces it. The usual preservation rules apply:
   - no uninstall, data clear, logout or account switch;
   - preserve all drafts and pending work, checked fresh before each install;
   - never while the owner is using the phone;
   - call `check_go` first;
   - record the installed build in the handoff.

**Coordinator defaults the owner may still change:**
- dates from an earlier year show the year;
- the report reasons list in B5-06.3;
- new top-level comments get the same delivery state as edits and replies;
- toasts are now allowed for user-action outcomes (U1).
