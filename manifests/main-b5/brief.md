# MAIN-B5: Rora Main Refinement Batch 5 (batch brief)

Relay context: github.com/iamnaym0ri/rora-relay branch prep/main-b5, docs/batch5/ (read-only checkout on your machine; path in your role brief).
Baseline: R3 410590b876cda4a004462c2a02d66b242d098b1c (B4's delivered combined build). Branch from ce477fc694f2805db541b2a8eec67dae869cd584. Rora repository: github.com/iamnaym0ri/rora.
Your standing rules are your role brief (this thread's developer instructions). Phone terms come only from the owner's "phones-available" request. The coordinator's directives and notes carry the owner's current guidance.
Below: the requirements (also the ledger seed), the Verse-lane coexistence rules, the baseline pins, and the owner's own words (verbatim; they win where the requirements differ).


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


# MAIN-B5 coexistence with the Verse lane

While MAIN-B5 runs, the owner is running a separate **Verse lane**:
- up to three Claude agents: one on the laptop (Android), one on the server and one on the iMac (iPhone);
- each working from the owner's own Verse UI brief;
- coordinated by an **external coordinator**, outside this relay and outside this batch.

They inspect and correct the three Verse recipes, **Channel Hub, Reader and Showcase** (their UI), and the **command panel** logic. The owner wants each Verse to feel like its own app inside Rora.

You will never receive their messages, and they are not in your task graph. The two lanes stay out of each other's way by keeping to the rules below.

## Territory

| Lane | Owns |
|---|---|
| **Verse lane** | `rora-frontend/src/blocks/features/**` (channel-hub, reader, showcase and the other recipe blocks)<br>`rora-frontend/src/commands/**` (command panel providers, adapters, harness)<br>`rora-frontend/src/designStudio/**`<br>`backend-logic/verseArch/**`<br>`rora-frontend/src/pages/ShowcasePublicPage.jsx` |
| **MAIN-B5** | `rora-frontend/src/main/**` and `rora-frontend/src/components/**`, except for the entry points below<br>`rora-admin-portal/**`<br>`backend-logic/**` outside `verseArch/`<br>`shared/**` and `infra/**` where the brief requires<br>the native projects |

**Entry points, where the lanes meet.** Collisions are most likely here. Touch these files only as much as a B5 requirement needs:
- `rora-frontend/src/main/components/renderers/RecipePacketCards.jsx` (how recipe posts render in Main);
- `rora-frontend/src/main/feed/useVersePresentation.js`, `MainCommentsSheet.jsx`, `commentReadFailure.js` and `joinedVerseBundles.js`;
- `rora-frontend/src/main/sections/FeedSection.jsx` and `VersesSection.jsx`;
- `rora-frontend/src/main/utils/verseCatalog.js`;
- `rora-frontend/src/main/messages/**`, the Look Into files that import recipe code;
- `rora-frontend/src/main/components/OverviewVerseBackground.jsx`;
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`;
- `rora-frontend/src/verses/**` (Verse configs, identity fonts, the Aesthetic phone experience);
- the route or handler that opens a Verse from Main.

## Rules for B5 agents

1. **B5 branches only.** Work only on your B5 branch: `server/main-batch5`, `android/main-batch5`, `ios/main-batch5` or `server/main-batch5-r`, in your managed worktree. Never check out, merge, rebase onto, cherry-pick from or build from a Verse-lane branch (expected names: `verse/*`). Never touch a Verse-lane worktree or session.
2. **Stay small in Verse-lane territory.** Change a file there only when a B5 requirement can't be met otherwise, and keep the change minimal: prefer an adapter or prop in Main over editing the recipe's internals. For example, Main's Joined-feed wrapper can add the post ellipsis (§5) and pinch zoom (§4) around a recipe's post without rewriting the recipe's renderer.
3. **Declare it.** Every handoff has a line `VERSE-LANE FILES TOUCHED:`. List each path with the requirement ID and a one-line reason, or write `none`.
4. **Report contact.** If you see Verse-lane work that affects you, put it under `VERSE-LANE CONTACT:` in your handoff and carry on from the B5 baseline. Don't merge it, and don't adapt to it unless the coordinator's note tells you to. Examples:
   - a `verse/*` branch, or commits changing an entry-point file you need;
   - a production schema change on a table you use;
   - a different build installed on a phone.
5. **Production.** Before writing a migration, read the live catalog. If the Verse lane has an open or recent migration on the same table, stop and ask (AGENTS.md). The server is the only B5 deployer. Expect the Verse lane not to deploy the shared backend while B5's release is in progress; if the deployed `/health` `deployedSha` is not what the release proposal expects, publish `blocked` with the exact discrepancy.
6. **Phones.** Before every install, check the device afresh. If the installed Rora build is not the R3 or B5 build the receipts expect, record what is there in the preservation evidence. Never uninstall or clear data to fix it. Ask the owner through `blocked`.

## The coordinator's part

- The coordinator reads each handoff's `VERSE-LANE FILES TOUCHED` and `VERSE-LANE CONTACT` lines.
- It tells the owner about every contact, and the owner tells the external coordinator.
- When the owner reports Verse-lane changes that affect B5, the coordinator passes them on to the affected B5 agent in a dispatch note or a directive.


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


# MAIN-B5: the owner's words (verbatim)

Copied unchanged from the owner's note of 2026-10-17 (`docs/parking.md` on the owner's laptop). This is the intent. `requirements.md` turns it into numbered requirements; where the two differ, these words win, so flag the difference in your handoff.

The owner's answers to the coordinator's questions, given the same day, are at the end of `requirements.md` ("Owner decisions").

---

Next edits to be implemented into B4:

JOINED VERSE SECTION:
When making an edit in the joined verse section, it works just fine which is good but the problem is with the loading state after user presses send to report their edit, the loading state is akwaard with it appearing at the top of the comment overlay saying checking previous changes etc, its bad UI and i want the state to change. Whena user posts an edit it posts immediately on the comment overlay like its already been sent but it greys out and whatevr proccesses run do run and when its finished it turns white if everything pass and if not red with retry or report bug next to it, not actual buttons just the actual words acting as buttons ofcourse , no underline. THats a much cleaner loading state that whatever we have now, confirm that this is the same for replies. Also move the "edited" tag from the time stamp to the actual message appended at the end, small but there, grey . 

Also , every comment overlay(or most) has this wierd metadata message saying "the view may not include every comment ..." and a refresh comments word button, i want those two removed. THat meta data message is taking up uneccessary space and it should be removed, ive seen in in the aesthetic comments overlay and profile section verse post comments, it needs to go away , both it and the refresh comments button. For the refresh comment i want it to be an automatic backgroun proccess , not something the user has to do, this should apply to all comment overlays or discussion overlays in joined verse feed.

Next i want to add a feature, which is the zoom on images on the joined verse feed. Zoom will remain diabled permanently on the actual rora platform but if a user tries to zoom on an image itself it zooms in just like how instagram does it, research to see exactly what im talking about, same thing with videos  but as for zoom on the platform that remains completly disabled, only images can be zoomed in or out by pinching and spreading fingers but if they let go the image returns to normal ina smooth manner , clean UX and animations. 

Another change/addition i want to make is that all posts in the joined verse post will be able to be reported  because i see some that can be reported and some cant like in a reader verse but not in others. So i want all posts in the joined verse feed in the top right of each posts individual container there will be an elipsis(vertical) and when clicked it will revela the report button but also i want the saved button to be included in there as well for all posts. a small well sized elipsis button, not akwardly big or small, actually it should match the size of the stats of their posts. Right now the aesthetic verse has this elipsis on each post , use it as a refrence. Now as for what happens when u click report? right now when report is clicked the whole app freezes which means something is trying to run so lets investigate that and stop it. Instead when the report button is clicked it shoudl open a central overlay in the middle of the screen, 80% in height spread equally from the center and this overlay should be pure black , nice thin border and nice border radius not too much but enough. This is the report overlay and it will include genral reasons of why a user might to report a post  such as gore , CSAM, copyright etc  or other and below is also additional information input feild and then report at the very end. If other is selected then they have to include addiotinal information (required). When report is clicked the report sent internal rora toast appears with a clean animated checkmark before disapearing. Also plesase refine the internal rora toast UI/UX wise like if i share a pic it shoudl say sent, animated checkmark too before disapearing and if an error occurs it shows red x animation and the user friendly error(only for user actions).Now when the report is sent it shoudl land in the rora admin panel categorized fromm the porvided options then the mods can begin working on them and investigating and deciding if they should be removed or not

I also want each bundle title (like the aesthetic or reader bundle) to be displayed in its verse native font not generic font for all of them.

Next is the share logic, it needs some improvements. When i click share the overlay opens up cleanly which is good. Now there is the external share and the internal. the external shows first which is the copy link, share with app , reddit, twitter etc and th einternal is below, lets have them switch places where the internal shows first then as for the external we doe some remodeling, all of them will be circular buttons in a row container below the internal section, first is the coppy link then the share to app button but lets change this button since its kind of broken right now, we will change it to the share too button(by the way the buttons will have icons and circular and then below them is the name of the button i.e copy link) Now the share button should trigger the devices own native share modal and the deep link logic should be perfect. then there will be 4 more buttons making a total of 6 circular buttons and the 4 of them are instagram, tiktok , X and lastly discord. when any of these buttons are clicked they shoudl navigate to the app already in the users phone and if they dont have it installed on the web instead . i want whats sent to look clean and have a post preview instead of just a bare link because users are less likely to click bare links so when a user click instagram in navs to the app, the select whoever they want to share too and then it posts , then the link and then a preview, kind of what its like to share a youtube video , its not jsut a bare link its a box showing the video itself and the user can click it to navigate. Now the deep link shoudl be perfect where if the user clicks the link it take them to rora if they have it on their phone, if not then the website ofcourse but the download app will kick in but thats after we register ofcourse. Whena  user clicks copy link a toast should appear saying coppied, roras internal toast animatied. Now for the internal share, i can only share aesthetic verse posts, i cant do it for other posts, please look into that as well , if i send a post it should appear on the users dms the same way aethetic does with the post itself in there and when clicked , the post should open a central overlay for the user to view it and interact with it the same exact way it does in the joined verse feed(they can like, comment where it opens up the comment overlay same way , share it etc) IF and ONLY IF the user is already a member of that verse. If they arent then if clicked then it prompts them if they would like to join the verse with three options, Joine , cancel and preview where preview take them to the verse preview and they can join from there (celebratory toast launches if they do join ) And this should apply to all verse posts , the proccess i just described. Also in internal sharing, user can select more then one by default and when done , there should be a send button ,a  button island centered on the x axis at the bottom of the container and also change the title of the internal from :share in rora " to share with friends. and also that meta data message below it should be completly removed . THe title shoudl be a bit bigger as well and reduce weight , same thing for the overal share overlay title. Now for some resson reader verse posts dont seem to show themselves in the share overlay like how the others do, the actual native post itself should be show in the share overlay like how aesthetic verse does it, inpeact and find the issue please and same as the other verses. Use aesthetic verse as refrence . Now every change ive listed here for the new share overlay, the external and internal logic and UI changes, apply it for the share profile share overlay which works the same way , it needs to work the same exact way in the profile section from the deep link to the 6 buttons to the mulitple shares but the only diffrence is two , one the share with friends will instead become share proifle within rora and then there will be a search bar where the user can search up any user in rora given they know their username and as it searches it brings up search candidates exactly thes ame way the search bar work but same UI as "share with friends" And the second change is tha tthe external share will come first instead of the internal as it does now comapred to the verse posts where i jsut said it should be the other way round. but everything esle stays the same or even refined(dont remove the banner background for the share profile overlay). 

Next is in the message section, the preview image when i select images to send in chat, when they render in preview before sending, i still see file name for the images, remove that completely and have the images occupy that preview square container fully, and then the X button should be reduced , subtle color red and then sit at the bottom right of each image. Also allow dragging to switch image postions (first becoems second and vice versa) And when sent in chat they should be grouped the same way discord groups their images in chat immediately while the checks run in the background but the user it should look like they are sending still . Same thing with videos 

Next is the verse section , the verse liblary, a few changes, the refresh liblary button at the very top remove it completely, its taking up uneccesary space . liblary refresh should be a background automatic proccess not something the user has to think about. Then i see that aesthetic verse has been listed as a first generation verse, please remove it from that category and make it public again not invite, all user who join rora are automatically joined into aesthetic verse so it cant be invite only, also remove the car verse, the tech verse and the anime verse then make a predefiend verse section and put those three in there and make that section the very first one in the liblary folowed by public verses then the rest in alplabetical order. Then when a user enters the create verse section, simple change is that they should be able to swipe back to where they were previously and also the assemble verse button, make it the same deep red color liek the one found in verse section, that maroonish color intead of the pink it is. 

Then in the overview section, investigate the deactivate button and what it does and if it works, its suppose to deactivate ones subaccount and make it go dormant meaning it wont appear in said verse but ONLY if u arent the owner of the verse other wise its a diffrent story since deactivating will mean others in the verse will get affected soo no such option for verses u own. 

THen in the profile section, the verse post. Each verse post should render the versr title in the verse native title font. Dont change size just the font , nothing else. Then when the comments are open, make sure that the metadata message "this view may not include every comment..." is removed to make room , same as the refresh comments. Then the expand icon, intead of that one change it to the oen with the two diagonal arrows intead, much cleaner and then below only three comment can be viewd at a time and if there is more that three then it internally scrolls  in the comment container and put a gap between the comment container AND the input feild for the comment since they are touching each other and it looks bad , nice thin but moderate gap like the one beteeen each comment. When i select the input feild its border turns blue, remove that pleas eand replace it with a thin white line border intead and when i select the input feild and the keyboard opens the input feild should reposiotn itself or rather the whole scrollable page (to scroll up or down automatically) to place the input feild directly above the keyboard with very little space for neatness reason since they shouldnt really be touching. THen the comment rows themselves, increase the pfp size  and then have the display names font match the ones used by the profile and if the owner comments on their own post then the word "Author" should be appended at the end of their displayName , small and grey .

Then a universal change, intead of a long timestamp on comments it should instead be like instagram 1s 2s..59s ,1m 2m..59m, 1h 2h..23h, 1d 2d..6d, 1w 2w..4w, 1 Jan 23 Feb 14 Dec Format and also the metadata message when u reply, the "only replies in this view are counted" remove it completely from all comment sections or overlays and when someone edits a comment the edited tag should be appended after the actual comment or discussion message small and grey as to not stand out but still there to show the message has been edited.

Then next is the Connections aread. In all three sections there is a blurred containe that scrolls, from now i want that container to not scroll anymore itself an for it to respec the outer containers paddding, instead the content inside the blurred conteiner will scroll themselves. THe buttons have a dot to indicate activity and the the section title: Verse, connections and then friends. Now i want verse to be Verse Activity and for connections to be a connection icon instead and for Friends to be Friends Activity. Refine the dot to be a lime green instead of teal when active and remove the number when active , the activity dot will suffice. For the verse  section i would like all the content to fit in that blurred container without having to scroll so remove the verse activity title inside the blurred container at the very top and at the very bottom the : published: 4 Caser: 2 format metadata should also be removed since we have a timline instead , its redundnt to have it there So it will be the Active now and the Today timeline plus the last seen info at the bottom, make it fit without triggering internal scroll for the verse Activity section. Then for the Connection section remove the connections and the refresh button from the top of the blurred container to make room then everything inside the blurred container will scroll. the blurred container itself wont be scrolling, only its content within it, the blurred container will respect the padding of the overall outer container same thing for the frineds activity , remove the friends activity title and the refresh button and have the content inside scroll inside the blurred container and the container to respect the padding. and make sure the section titles (Verse Activity, Connections(which will be an icon now) and Friends Activity) Shoudl NOT wrap inside its container , reduce size if needed to make the whole title fit in one row along side its activity dot. 

Lastly, any clipping or bad or rough UI animations should be dealt with accordingly. 

As u proccess this brief claude dode, feel free to prompt me on unclear parts so that once u fully understand u can make good breif. that the agents will know exactly to target!


