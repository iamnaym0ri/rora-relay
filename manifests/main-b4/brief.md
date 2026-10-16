# MAIN-B4 — Rora Main Refinement Batch 4 (batch brief)

RORA_RELAY_CONTEXT_COMMIT: 3ec3a784751ceb72739cfed574edf12a6d53dfbd
Relay repository: github.com/iamnaym0ri/rora-relay. Read-only context checkout on your machine (path in your role brief): docs/batch4/README.md is the index.
Baseline: accepted combined R12 8de78a8b100e91055ed02401c9864bdb53af21c2 (docs/batch4/baseline.md). Rora repository: github.com/iamnaym0ri/rora.
Your standing rules are your role brief (this thread's developer instructions). Phone terms come only from the owner's "phones-available" request.
Below are the source requirements (Appendix A, verbatim) and the owner's original walkthrough (Appendix C, verbatim). Their pre-relay coordination wording ("begin execution", pasted injections, coordinator relays) is carried out through the relay workflow instead: publish handoffs with rora_relay.post_message and end your turn.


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


# Owner walkthrough (Appendix C, verbatim)

The owner's original observations and intent, embedded in `rora/docs/parking.md`. Original attachment: "Pasted text(20261016-034224).txt", recorded sha256 `f0a91843eef7d746196c97e1da283c9a1bc77e78dabbab4477304dd68842a2a3`; embedded body sha256 `b68915b7703e867632325e89a05b9f6ed63fa351a07ed75eace748c16aa14023`.

---

Recheck has been done, and now time to procced, i would say feed batch 4 but noo i want to include fixes from other sections as well in rora main because fixes are becoming less and less so we should a big batch  and then aother big batch and so on.  Now most of these problems if not all come from the iphone inspection, the Ui issues that is, the stuff that im about to request a change on applies to both phones though 
First of all is the the glitch where a comment overlay can be pushed up byt they keyboard to leave an unatural gap between the bottom of the opened comment overlay panel and the keyboard and the user can interact with the background while the overlay is open and this happens when i open the comment overlay(which it opens normaly to the half opened position when i click comment icon on a post) and i simply click edit then this gitch happens 100% of the time regardless of which post. When i press cancel it disappears, now this ONLY happens for the iphone strangely enough, on the androdi it doesnt. Evern when the comment overlay panel is open in full mode and i press edit it this glitch happens. There is another way this glitch is triggered and thats when i press reply on a comment but not the same way as edit. When i press reply on a comment it works just fine, the message appears and i can begin typing out the reply message, no UI glitches everything works fine but when im in this reply mode and i swipe down arount he bottom left area above the keyboard(near the start of the input field in a certain way) it interacts with the background an casues it to scroll globaly like a webpage while the overlay is open an i know this because the nav bar with the title and everything scrolls out of view which is suppsoed to be immposible , such global scrolling (i bet its the same thing when edit happens) should be completley and utterly disabled , when i do that the glitch activats and i can interact with the background while the comment overlay is opened, and this glitch seems more pronounced when its the aessthetic comment compared to liblary but nevertheless its still an bug that needs to be removed. Again this has only been seen for the iphone, the android no matter how hard i tried to trigger it did not show it , it worked normally although the reactivness of the UI on the android is very sluggish in some parts which im just suspecting might be the hardware of the phone being weak because its not sluggish with the iphone but the UI is extremly clean with no UI defects compared to the iphone so the imac needs to double down and match it to the androids in respect to the diffrent binaries ofcourse. What i want is that when a comment overlay is opened, interaction with background activity should be 100% impossible until the comment overly is closed, simple. And even if somehow by a miracle the user manages to interact with the background while a comment overlay is opened then global scrolling should be disabled at the deepest layer possible where the whole app behaves like a webpage and scrolls up and down. Those two rules should deal with most of it but also find out why this glitch is even triggering and deal with it, there shouldn be any space between the overlays bottom when the keyboard is opened , a space where the user can view the backfround activitny like a post etc, only happens in iphonei havent seen it in android at all.  And with that i would like to add a few changes now, this applies to both phones. When i click reply to a comment it loads the message nicely above the input field and says who im even replying too, i liek that UI so i want it to be utilized when editing a message. Right now when i click edit it opens a spearate input feild in the comments overlay which looks ugly and causes that glitch and the save anc cancel buttons are also too large which makes postioning all akward so instead of correcting all that i want the reply UI to be utilized for edit function. When i click edit it should not spawn a separate input feild , it should load the message or the comment to be edited onto the existing input field where the user can move the cursor and edit the part they want to edit and above where it says cancel reply for the reply function it should say cancel edit instead and where the message is supposed to be loaded for the reply function should simply say "editing your comment" and when the user is done editing the simply hit send and it posts the edited comment again with the edited tag .This is much better in my opinion and i want it to be implemented for the edit function , all comment section with a edit function. 
Next is the missing pfps problem, it was finxed for the aesthetic verse comments which is good and ive been mostly testing out with the my liblary reader verse the most so everytime i open the comment i also see the pfp so i thought that it was fully resolved but when i opened the comments or discussion board of another reader verse in the joined verse feed the pfps were missing,  any reader verse that isint my liblary doesnt show pfp and the quiet machine verse with the three works instead of the one with 4 cant even pull content , it says  work not found(center that error message state in the overlay pleaase and the refresh button shoudld actually be a buttion below the error message)  And this is in the iphone, on the android i tried joining one verse, the my liblary verse but i couldnt pull any work from it, it said the same thing soo i think that is a separate problem because i cant pull work or see comment or anything, not even liking on the my liblary verse on android but on the iphone it works just fine for the same verse but not with quiet machines. Might be a data hndling issue on the andorid and iphones side, i couldnt join any other reader verse on the android because in the verse liblary it only showed one reader type verse available to join which means it musve been hiding the invite ones and that is bad , the verse liblary is suppse to show every sinngle verse that has ever been made in the platfrom regardless of its permissions, so that reader row should show all reader type verse not just the public ones, that why there is many rows such as one for just public verse and such. Pfps also dont show in the share overlay when a user wants to share with a friend, infact the pfps arent even circular so that should be fixed as well for both phones because it doesnt show on both android and iphone  and on the iphone when i scroll up i can still see a very thin line above the bezel where the content that has been scrolled up too peaks through, my guess is that the agent didnt close that gap when i asked too last time and left a little sliver , the android is fine, the UI glitches are all iphone right now. Also small not but when i preview a verse and i open its info by clicking the book icon the pfp of the author doesnt show as well, resolve that too and that should be all the pfp issues
Next is in the search overlay, when swiping right on a recent search history row it shows an x button but its not circular , make it small and circular , right now its oval and it looks bad. and make sure the x icon is centered in the circle button.
And then after that another small problem..not really a problem, change "view N loaded replies or reply to just view N replies..basically remove the "loaded " keyword is all when a comment has a reply
i also want all opeations to close whenever the comment overlay is closed meaing if im mid reply and i close the comment overlay and i repopen it everything should be reset if the user didn hit send, same thing for edits. 
Next is in the message section, when im in there and i swipe right it switches to look into and when i swipe left it switches back to the main dms, reverse that order so that when i swipe left it switches to look into and when i swipe right from look into it switches back to main dms and when i swipe right again from main dms it takes me back to the previous page i was in (the swipe right gesture acts like a back button to go back to previous place) be it feed or verse section but it only works for actual pages not overlays  such as from settings  or from verse previews or from view profiles etc. THis change naturally applies to both phones. THen I want it that when a user selects an image from their phone and its in preview, the image should actually show instead of just a file name, it should render but not actual size, a miniture size of it . THen i want u to increase data limit to 50MB and allow users to select multiple images too not everytime they have to reopen and select another one. Same thing with video, just a miniture version of it with the play version. Same thing for look into messages if a user is able to upload image or videos, the only thing that can remain a file is an actual file like pdf or so and the file name should display instead of a randomized verion. In the look into section, when i tap on a verse look into it opens up a dropdown but when i tap it again it closes then quickly repopens, fix that , it should act as a switch, tap it then it opens and when tapped again it closes the drop down , simple. Now for verse look into such as showcase verse that are discussion boards for a particular work, at the very top it should show the actual work image for example the caser verse which is a showcase verse and it only has one work which is makimaa and when clicked it opens up its discussion board, above it shows like basic info of the work , i instead want it to show the actual miniture version of the work with basic info about it liek it is now then below is the actual discussion board
Next is the verse section and here its mostly just logic work where in the joiend section, all verses should be orderd in alphabetical order by default but  the verse with the default tag always comes first in the array then followed by verse that have been favourited then lastly alphabetical order kicks in and as for the order of favourtied verse if there is quite a few , its chronological order. And this applies to owned verse as well the alphabetical order and favourited verse coming first in the array and among favourited its chronological order.  and lastly is the verse liblary, it seems its missing verses which should be impossible. I want u to make sure that the verse liblary displays every single verse that exists in rora regardless of anything and everything, every verse and they should be in their respective sections so that means the invite only verses should also have their own section too  like public verses and verse with no recipies,  the early generation verses should also have their won section called first generation verse , the ones that were pre recipe . Then in the create verse section, there is also a UI glitch where if i open a verse keyboard it pushes the whole page up , that needs to be evaluated, the page itself should be static and the contents themselves should scroll in the static page so when the keyboard opens nothing should get pushed up at all. Also when i select an input field it should show the input field above the keyboard by default, not have to scroll up or down to see it and reduce the text for the "describe your verse" input field just a bit for the phone UI. 
THen in the overview section i have but one problem, the verse banner gifs are not showing , might be a data issue or something but they are suppose to show on the subaccounts carousel, they are suppsoed to show there if the verse has a verse banner gif if not then the hero  and if no hero then it defaults to the black background so find out why the data isint reaching. 
Then lastly in the profile section the verse post comments , when i click it it expands and show the comments which is good but i want it to expand to a maximum of three comments, anything more and it internally scrolls, also reduce the comment height by just a bit. And in that same comment container , i want u to add a title saying {verseName } comments centered at the x axis  and on the right side of the title add a expand icon and when clicked it it opens up a full comments overlay showing all the comments, same as the joined verse feed with all the replies and such(all replies need to be in a closed state by default, this should apply to all replies so the user can click them to expand and view them to reduce clutter) 
Then check why the report post logic doesnt function as well. That the next big batch, synthesize the brief
