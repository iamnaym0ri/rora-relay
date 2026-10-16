# Batch 4 requirements (Appendix A, verbatim)

Embedded in the owner's preparation package `rora/docs/parking.md` (sha256 `986286079b4e670fb546c5a2d15920e01730b0f418a1ece9099525d2baa2cf0d`). Original attachment: "Pasted markdown (2)(20261016-034355).md", recorded sha256 `2f87d111ec0f8acb045f64690f5d43fb7646e6b8f730690893f82b06cc377ba4`. The embedded copy below is the text as provided (sha256 of the body `8a913d318c6b26580bf4f1052c1b3bd78f9ddf00e96f7202c430a32b9d422eba`). Its original "begin" and "publish injections" mechanics are carried out through the relay workflow (`workflow.md`).

---

RORA MAIN — REFINEMENT BATCH 4
Shared execution brief: Android, iMac and server
OBJECTIVE
Implement the owner’s latest walkthrough corrections across Rora Main, resolve connected defects, review the complete result and install the same combined version on both phones.
Most reported layout failures were observed on iPhone. Product changes apply to both platforms. Android’s currently correct behavior is regression evidence, not a reason to assume identical browser behavior.
BASELINE AND OWNERSHIP
Start from accepted combined R12:
R: 8de78a8b100e91055ed02401c9864bdb53af21c2
C: 5d8e78da4ccc2918678b1d188a42be6913d9bd04
Frontend: 21ff1fa264ff690d8ca5dbef0718e01e0a9a778f
Backend: 42a5b36b0708e8428afd36fa468943a7db7401fe
Read current operative controls and delivery receipts before work. Preserve subsequent authorized changes if any exist; do not overwrite a newer backend with the client branch’s inherited backend.
- Android: shared client implementation, requirement ledger and Android delivery.
- iMac: reproduce actual iPhone defects, own native-only adaptations, independently review shared changes and deliver iPhone.
- Server: resource identity/access, media delivery, discovery/sorting/upload/reporting contracts, backend corrections and combined assembly.
Publish concise direct injections whenever another agent needs a contract, finding or source. Consume each other’s exact publications without routine coordinator relays. Keep shared-file ownership explicit. Review completed areas while other independent work continues, then clear one coherent final candidate.
1. IPHONE COMMENTS: KEYBOARD GEOMETRY, BACKGROUND ISOLATION AND ROOT SCROLL
Owner reproduction on installed R12:
A. Open any Joined Verse comments/discussion sheet in half or full mode → Edit. On iPhone, the panel shifts upward, exposes an unnatural gap above the keyboard and permits interaction with underlying content. Cancel removes the problem.
B. Reply normally → swipe downward near the lower-left composer area above the keyboard. The underlying application can scroll globally, moving the Main title/navigation out of view. Aesthetic is especially susceptible. Android did not reproduce either issue.
Required behavior:
- While comments are open, underlying content cannot receive taps, focus, accessibility navigation or scrolling.
- The application’s outer page must never scroll like a document. Legitimate content scrolling belongs to designated internal containers.
- The sheet bottom must meet the keyboard boundary without exposing background through a gap.
- Preserve half/full detents, selection, text editing, internal scrolling and normal keyboard dismissal.
- Closing the sheet must restore prior isolation, scroll and focus ownership without leaving the app locked.
Investigate actual iOS visual/layout viewport movement, offsetTop, keyboard resizing, body/root overflow, scroll chaining/rubber-banding, portal/scrim coverage and focus-driven document scrolling. Inspect native WebView inset/scroll behavior if necessary.
Fix the root cause and add robust root-scroll containment. Do not merely cover the gap cosmetically, continuously force scrollTop, disable all touch movement or break native text selection.
Use bounded actual iPhone touch/keyboard evidence where available. Programmatic focus or desktop geometry alone does not close this finding. If one owner gesture is essential to reproduce it, request that specific gesture once.
2. UNIFY COMMENT EDITING WITH THE EXISTING COMPOSER
Apply wherever comment editing is supported: Joined Feed, native recipe adapters and the new expanded Profile comments surface.
Replace the separate inline edit field and large Save/Cancel controls:
- Edit loads the existing comment text into the normal bottom composer.
- Reuse the reply-context area, displaying “Editing your comment.”
- Replace “Cancel reply” with “Cancel edit” while editing.
- The ordinary submit/keyboard-send action updates the same canonical comment through its existing edit endpoint; it must not create a new comment.
- Confirmed updates display the edited tag and retain it after refresh.
- Keep ownership/capability checks, IME handling, duplicate prevention and truthful pending/failure behavior.
- Switching composer modes must not silently overwrite an unrelated ordinary comment draft.
On explicit comments-sheet dismissal:
- Exit reply/edit mode and clear that sheet’s unsent reply/edit working buffer and target.
- Reopening starts in ordinary comment mode with reply groups collapsed.
- Cancel edit restores the original displayed comment.
- Preserve unrelated ordinary drafts and durable evidence for already-dispatched or uncertain operations. Closing a sheet is not server cancellation or permission to forget an unresolved mutation.
- Keyboard dismissal, half/full resizing and a child overlay opening are not comments-sheet dismissal.
3. COMMENT PRESENTATION
   - Change “View N loaded replies” to “View N replies,” with correct singular wording; keep “Hide replies.”
   - Replies are collapsed by default across all comment surfaces.
   - Where only a subset is loaded, retain honest continuation behavior. Do not invent a total or silently imply that a capped subset is complete. Use an authoritative total where available, or pair the displayed count with a separate continuation control.
   - Center unavailable-work/error states horizontally and vertically in the available comments body.
   - Put a real “Try again” button below the error message. It retries the relevant safe read without replaying a mutation or bypassing a definitive access denial.
   - Continue investigating the initial misplaced caret; it was explicitly unverified in R12, not closed.
4. READER WORKS: WRONG/MISSING CONTENT AND CROSS-ACCOUNT DIFFERENCES
Reported fixtures:
- iPhone: My Library Reader content/comments work, but other Reader avatars are missing.
- One Quiet Machine Reader Verse with three works reports “work not found”; distinguish it from the similarly named Verse with four works.
- Android/account30: after joining My Library, works/comments/likes cannot be accessed, although iPhone/account28 can access that Verse.
Treat these as resource-identity/access investigations before assuming a platform binary defect.
Trace exact account, membership, Verse ID, recipe, work ID, Feed packet, preview, discussion and like routes. Compare current authorized server responses and client request construction. Check:
- Duplicate display names and incorrect name-based matching.
- Packet post IDs versus native work IDs.
- Stale membership/capability caches after joining.
- Resource ownership, publication/lifecycle state and join completion.
- Incorrect route parameters or generic/native adapter selection.
- Errors incorrectly mapped to “work not found.”
Use exact IDs in evidence. Preserve legitimate access restrictions; fix erroneous denial/mapping without making resources public. Do not manufacture memberships or mutate the owner’s works to obtain coverage.
5. COMPLETE THE REMAINING AVATAR PATHS
Investigate and correct:
- Reader comment authors beyond the owner’s My Library fixtures.
- Friend avatars in the internal Share picker on both phones.
- Author avatar in Verse preview → book/info view.
Use the appropriate identity for each surface: Verse persona for native Verse authors; the actual friend’s permitted profile identity for the Main friend picker. Do not substitute one identity model for another.
Trace stored descriptors, current projection, canonical resolution, protected fetch and actual image decode. Reuse the R12 media-resolution correction where applicable. Do not patch only named fixtures or blindly rewrite hostnames.
Share-picker avatars must be circular, consistently sized and cropped cleanly. Verify decoded image bytes for permitted viewers, plus unavailable/denied behavior in isolated fixtures.
6. SHARE AND SEARCH UI FINISHES
Share, especially iPhone:
- Close the thin sliver above the downward grip where scrolled content remains visible.
- The entire header, safe-area/edge coverage and clipping must remain opaque throughout scrolling and sheet transitions.
- Preserve Android’s correct appearance, recipient search, ranking, four-row container and send protections.
Search history:
- Make the revealed remove control a small true circle, not an oval.
- Center the X precisely.
- Maintain a comfortable touch target independently of visual size.
- Prevent flex stretching and verify both phone renderers without changing the established reveal gesture unnecessarily.
7. MESSAGES: SWIPE DIRECTION AND PAGE HISTORY
Required order:
- Swipe left from Main DMs → Look Into.
- Swipe right from Look Into → Main DMs.
- Swipe right again from Main DMs → the previous actual Main page, such as Feed or Verses.
Use real page history:
- Closing Settings, a profile, a Verse preview or another overlay must not become the previous-page destination.
- Overlays retain their own dismissal/Back behavior.
- If no previous page exists, use the existing safe Main navigation fallback; do not create a back loop.
Avoid conflicts with horizontal media controls, message-row gestures, text selection and iOS edge navigation. A single gesture must not both switch tabs and navigate back. Preserve each tab’s conversation, draft and reading position.
8. MESSAGE ATTACHMENTS: PREVIEWS, MULTISELECT AND 50 MB
Apply to Main DMs and every Look Into composer that supports attachments.
- Selected images show compact actual thumbnails before sending.
- Selected videos show a compact preview with a play affordance and usable local preview.
- Actual documents remain file cards showing the original user-facing filename, not an internal storage UUID.
- Support selecting multiple images/videos in one picker operation, subject to existing attachment-count rules.
- Set the requested maximum to 50 MB per file. Document the exact byte threshold consistently across client, API and upload/storage layers.
- Retain the existing count limit unless a concrete incompatibility requires an owner decision. Enforce a consistent aggregate request limit and prefer per-file uploads where appropriate.
- Preserve MIME/type validation, access controls, processing limits, durable drafts and uncertain-send recovery.
- Reject oversized files before expensive work where possible, with clear feedback.
Server must trace every actual size limit: picker, client validators, native bridge, API/body/proxy, upload signing, storage and media processing. Raising only the UI limit is incomplete.
Use local files/object URLs or the existing native URI mechanism safely. Release preview resources when removed/unmounted, avoid loading many full-resolution assets into memory, and keep existing selected attachments intact if the picker is cancelled.
Do not send files to real recipients for automated verification. Use isolated contract tests and local preview observations.
9. LOOK INTO: TOGGLE AND WORK PREVIEW
   - Tapping a Verse Look Into row opens its dropdown; tapping it again closes it and leaves it closed.
   - Investigate event bubbling, competing handlers, stale state and default-selection effects causing immediate reopening.
   - Preserve nested child activation and accessibility state.
For work-based discussion destinations, including Showcase:
- Show a compact actual work preview above the discussion with the existing basic information.
- Example: the Caser Showcase Verse’s Makimaa work should display its image, not only generic text.
- Use canonical work identity and authorized media; support appropriate non-image or unavailable-media treatment without fabricating a preview.
- Keep the discussion usable and avoid unnecessarily large headers.
10. JOINED AND OWNED VERSE ORDERING
Joined:
1. The default Verse first.
2. Remaining favourited Verses.
3. All remaining Verses alphabetically.
Owned:
1. Favourited Verses.
2. Remaining Verses alphabetically.
Within favourites, use the time they were favourited, earliest first. Use stable alphabetical/ID tie-breaks when timestamps tie or legacy timestamps are unavailable. A default-and-favourite Verse appears once.
Use case-insensitive locale-aware name ordering with a deterministic identity tie-break. Sorting must apply to the full collection and pagination, not independently within each fetched page. Preserve filters, selection and reading position.
11. VERSE LIBRARY: COMPLETE DISCOVERY AND CORRECT SECTIONS
The owner’s intended discovery policy is that the library lists every existing Verse, regardless of public/invite-only access or recipe generation. Invite-only content access must remain restricted; discoverability does not grant membership or content access.
- Recipe rows must include eligible catalog entries for that recipe regardless of join mode; Reader must not silently mean public Reader only.
- Include dedicated Public and Invite-only sections.
- Include a “First generation verses” section for legitimate pre-recipe Verses. Use actual legacy metadata/mapping, not a missing-field guess.
- Audit pagination, filters, joins, membership exclusions, recipe naming and missing metadata for omitted catalog entries.
- Search/filter across the intended catalog rather than only the loaded subset.
- Use distinct IDs and sufficient identifying information for duplicate names.
Publish the discrepancy inventory and resolved discovery rules. “Every Verse” is a catalog requirement: it does not restore deleted records, expose restricted content/member lists, or bypass moderation/legal restrictions. If existing hidden/unlisted promises conflict with exposing even catalog metadata, identify that concrete policy conflict for the owner rather than silently changing it.
12. CREATE VERSE: STATIC SHELL AND KEYBOARD REVEAL
    - Keep the outer Main/Create shell static; keyboard opening must not move the whole app like a webpage.
    - Scroll only the intended inner form region.
    - Reveal the active input above the keyboard automatically with minimal movement, preserving caret/selection and later user scroll.
    - Slightly reduce the phone text size for “Describe your verse,” maintaining readability.
    - Verify first focus, lower fields, multiline inputs, keyboard close/reopen and navigation cleanup on both platforms.
    - Reuse the corrected viewport/scroll principles from comments where appropriate without forcing unrelated containers into one layout.
13. OVERVIEW: VERSE BANNER MEDIA
Subaccount carousel background precedence:
1. Configured Verse banner GIF.
2. Verse hero.
3. Black background.
Trace configuration → authorized API/membership projection → cache → renderer/media delivery. Preserve animation when a GIF is configured; do not accidentally select a static thumbnail or another Verse’s media. Clear stale account/Verse bindings correctly.
Respect reduced motion and media authorization. Record genuine missing/unavailable media separately from absent configuration.
14. PROFILE: COMPACT COMMENTS AND EXPANDED SHEET
For Verse-post comments expanded inline:
- Show at most three normal comment rows; additional comments scroll internally.
- Fit fewer rows cleanly.
- Reduce row height modestly without clipping text or shrinking usable controls.
- Add a centered title: “{verseName} comments,” with native Verse title typography.
- Add an accessible expand icon at the right.
Expand opens the same full comments experience used by Joined Feed, expanded to full view, with the correct resource, native permissions, replies, editing and sending behavior. Do not create a separate comment store or inconsistent mutation contract.
Replies begin collapsed. Preserve the underlying Profile position and correct focus on close. Carry the unified edit composer and background-isolation rules into this entry path.
15. REPORT POST: TRACE AND REPAIR
Investigate why Report Post does not work:
- Entry control and event handling.
- Dialog/options/validation.
- Canonical target identity across Main and Verse recipes.
- Authentication, endpoint, payload and backend persistence.
- Duplicate handling and truthful success/error feedback.
- Arrival in the intended moderation/admin workflow.
Repair the actual failure while preserving reporting permissions and anti-abuse safeguards. Do not create real moderation reports or notifications as test fixtures; use isolated end-to-end fixtures and read-only production evidence. Never show success when submission failed.
PERFORMANCE
The owner reports sluggishness in parts of Android. Do not assume weak hardware is the cause. During affected checks, inspect obvious repeated renders, heavy image decoding, oversized DOM lists, duplicate requests and gesture handlers. Fix connected regressions within scope; avoid a separate broad optimization project.
VERIFICATION AND COMPLETION
Maintain one ledger mapping every requirement to source implementation, focused review, installed evidence and remaining owner acceptance.
Prioritize:
- Actual iPhone keyboard/root-scroll/background isolation.
- Composer edit versus create semantics and dismissal cleanup.
- Reader identity/access across accounts and duplicate Verse names.
- Avatar delivery across the newly reported surfaces.
- Page/tab gesture arbitration.
- Local attachment previews and all 50 MB enforcement layers.
- Complete catalog/sorting across pagination.
- Share clipping, Overview media and Profile expansion.
- Reporting persistence and truthful feedback.
Use focused fixtures and affected-consumer checks. Preserve historical failures and distinguish browser automation from physical touch/keyboard proof. Initial caret and iPhone isolation must not be marked fixed solely because a mock passed.
Resolve concrete review findings directly between owners. No broad historical-suite restart or repeated coordinator approval for routine implementation.
RELEASE AND DELIVERY
Preserve current backend lineage, source/legal bindings, native settings, signing, website/Aesthetic and deployment guards. New backend/storage/configuration/schema work must be prepared as a concrete reviewed release proposal; previous source-specific production grants do not authorize unrelated changes. Request one scoped approval when needed, with verification and rollback.
After matching source reviews and any required production dependency receipts:
- Server publishes one exact combined R/C/root/frontend/backend handoff.
- Both platform leads build that same R.
- At safe stopping points, freshly inspect accounts, sessions, all legitimate drafts and pending work.
- Install in place, verify artifacts/preflight and perform brief affected observations.
- Clean up diagnostics and return both phones.
No uninstall, storage clearing, forced account switch, production outage, protected replay or agent-generated real social/reporting action. Preserve Photo312/event1917, Video323/event1928 and closed recovery proof; never replay 0947aa67 or 20dcb1ce.
FINAL REPORT
When both phones are delivered, publish one consolidated coordinator report linking exact sources, reviews, deployments, independent installation receipts, requirement outcomes and unresolved limits.
Give the owner a short natural-recheck summary. Routine agent injections happen during execution; the coordinator is brought in for major decisions, genuine blockers and final delivery.
