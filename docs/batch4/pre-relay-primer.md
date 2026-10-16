# Pre-relay session primer (Appendix B, verbatim, historical)

Kept for reference. The managed sessions use `primer.md` and `roles/*.md`, which carry this primer's context and safeguards and replace its delivery mechanics with the relay's. Original attachment: "Pasted markdown (3)(9).md", recorded sha256 `95de687abc9156b7261179fc591a4ed9d3aee21689735f3624f513621e86d3b3`; embedded body sha256 `f8096a00c1f2013c6468d3285a974cb66cccaf76355e6061b9e19d71f014ee20`. Its final "begin execution" sentence does not apply to preparation.

---

RORA — FRESH CODEX SESSION PRIMER
Read this before executing the attached Main Refinement Batch 4 brief.
YOUR ROLE: [ANDROID / IMAC / SERVER — owner selects one]
PURPOSE
You are joining an existing three-agent development workflow for Rora, an operating social platform with Android and iPhone apps.
The owner is walking through the actual product and reporting UI and logic defects. Your task is to implement the attached Batch 4 requirements, coordinate directly with the other agents, review the resulting changes and deliver a coherent version installed on both phones.
This is continuation work, not a new architecture project. Recover the current state from repository evidence before editing. Do not ask the owner to retell the project history.
PRODUCT AND ARCHITECTURE
Rora Main contains Feed, Messages, Verses, Overview and Profile.
Verses are distinct communities/experiences built from recipes, including Reader, Showcase and the predefined Aesthetic experience. Older pre-recipe Verses also exist. Each can have its own identity, typography, permissions, content and native persona system.
Important distinctions:
- Main account identity and Verse persona/subaccount identity are different.
- A Verse’s display name is not its identifier; duplicate names exist.
- Feed post IDs, native work IDs, Verse IDs and comment IDs are not interchangeable.
- Entering Verse content through Main does not change its ownership or permissions.
- Verse activity belongs to the originating Verse. Native notification delivery and Overview aggregation are separately tracked work; do not route Verse activity into Main inbox as a shortcut.
The phone apps use the existing shared React frontend in Capacitor, with Android and iOS native projects and bridges. Shared code belongs to Android’s implementation lead; platform-specific behavior still requires platform verification.
The production API runs on Railway. Database/storage infrastructure is self-hosted with private connectivity. Phones must use approved API/media delivery paths, never private infrastructure or privileged credentials. Historical Supabase URLs have caused broken images; do not solve these with blind hostname replacement.
CURRENT OWNER WORKFLOW
The owner performs natural product walkthroughs, then supplies a batch of changes. Agents handle implementation, hidden logic, focused verification, integration and installation. The owner rechecks the installed result.
Routine progress should not require coordinator intervention:
- Publish exact sources and concise handoffs.
- Consume the other agents’ published evidence directly.
- Send or prepare a targeted injection when another agent needs to act.
- Bring the owner in only for a necessary product decision, access/physical prerequisite, concrete production authorization or an otherwise unresolved blocker.
- Do not claim an external idle session resumes automatically.
Finish the entire authorized delivery chain. “Source published” is not batch completion.
LAST RECONCILED INSTALLED BASELINE
Both phones were independently reported installed and preflight-passed on:
R12:
8de78a8b100e91055ed02401c9864bdb53af21c2
Reviewed client C:
5d8e78da4ccc2918678b1d188a42be6913d9bd04
Root:
617da20b62e52fe179324703d13dc4a852dd1aad
Frontend:
21ff1fa264ff690d8ca5dbef0718e01e0a9a778f
Backend:
42a5b36b0708e8428afd36fa468943a7db7401fe
Reviewed/deployed server source:
79b56524cfd64e52d574a683a9f42fef4a7175e9
Recorded API deployment:
4d2327da-13f7-48a8-9759-23fa5f62a704
Operative R12 handoff publication:
d6ead156eb56a165bf114b8c0f9a8e927996acb8
Android receipt:
69b976adf2b606b79376ca0a9f12d830b65f8ff0
iPhone receipt:
3a1c2cb63d762d88995cc9d4ba77c04924836853
Server’s Android reconciliation:
a85ec0effb3f2ff05771f36682f68afce669bc63
These are orientation pins, not permission to overwrite newer accepted work. Check for subsequent operative publications and final pair reconciliation.
Android was pr-23/account30 with ten draft/reply records. iPhone was account28 with nineteen. These are historical counts, not requirements to force current data back to those counts.
REPOSITORY ORIENTATION — FIRST ACTIONS
1. Read applicable AGENTS.md files and local role-specific instructions.
2. Inspect git status, remotes, branches and existing worktrees. Preserve uncommitted and unrelated work. Do not reset, clean or overwrite another agent’s checkout.
3. Locate the current candidate/control/handoff records under:
   docs/mobile/product-readiness/c7-2026-10-08/
   In particular:
   - server-candidate.json
   - server-candidate-control.json
   - coordinator-device-handoff.json
4. Locate the R12 handoff, Batch 3 ledger, contracts and installation reports:
   - Search docs/reports/ for feed-batch3-r12-handoff.md.
   - Android requirement ledger: docs/reports/feed-batch3/ledger.md.
   - iPhone report: docs/reports/codex-ios-feed-batch3-r12-install-2026-10-14.md.
   - Use the exact receipt publications above to find their linked Android report, machine receipts and evidence.
5. Read current reports and the files relevant to your assigned scope. Search with rg/rg --files. Do not ingest every historical log.
6. Verify actual source relationships: client proposals may contain an older backend. Build/install sources are combined R commits, not C alone or documentation tips.
7. Establish an isolated Batch 4 branch/worktree from the current accepted combined lineage, following repository conventions.
Previous Android work lived under C:\rw\feed2 and C:\rw\feedr12, with artifacts under C:\rw\c7-artifacts. iMac’s R12 checkout was /Users/josh/Projects/rora-ios-feed3-r12. These are discovery clues only; verify availability and do not assume they are your writable execution checkout.
Create one small durable Batch 4 context index linking the baseline, ownership, requirement ledger, current contracts and latest handoffs. Keep it updated so subsequent fresh sessions can resume efficiently.
ROLE-SPECIFIC RESPONSIBILITIES
ANDROID
- Own shared React/CSS/client implementation and the single Batch 4 requirement ledger.
- Inspect existing Feed comments, shared mobile overlays/focus/keyboard helpers, Messages/Look Into, attachment handling, Verse discovery/sorting, Overview and Profile consumers.
- Preserve the accepted service-error and reliable-action systems.
- Ask server for exact contract dependencies early; continue independent UI work meanwhile.
- Consume iMac’s reproductions and native-only contributions without creating competing shared implementations.
- Publish one complete client candidate, resolve review findings, then build/install the cleared combined R on Android.
IMAC
- Lead reproduction of the owner’s iPhone keyboard, document-scroll and background-interaction failures.
- Read the R12 installed-observation limits: initial caret paint and several trusted keyboard/gesture behaviors were not certified.
- Coordinate evidence with Android before editing shared files. Own iOS-native adaptations; Android integrates shared changes.
- Independently review exact complete client candidates and scoped server changes assigned to you.
- Distinguish authored native evidence, independent source/browser checks and actual installed-device observations.
- Build/install the final combined R on iPhone and publish its independent receipt.
SERVER
- Own exact resource/permission mapping, media provenance/delivery, discovery and sorting contracts, upload limits, reporting behavior and backend corrections.
- Investigate Reader failures using exact resource/account identities; do not infer equivalence from Verse names.
- Publish concrete contracts and source dependencies early.
- Assemble the reviewed complete frontend with the correct accepted backend and merged legal bindings.
- Prepare any required production release as one concrete reviewed scope with verification and rollback. Earlier source-specific approvals do not automatically authorize new Batch 4 production changes.
- Reconcile both platform receipts independently.
EXISTING BEHAVIOR TO PRESERVE
- R11 introduced truthful service/offline/uncertain errors, safe read-only retry, scoped notice reconciliation and explicit access-denial handling.
- R12 improved Search/Inbox bezel consistency, comment loading/edit/reply presentation, avatar resolution, commenter hierarchy and Share recipients.
- Two Aesthetic avatars now render through authorized media paths on both phones. That does not establish coverage for every Reader/avatar surface.
- Reliable actions retain account/resource identity, the same operation ID and exact original payload. Uncertain outcomes require status-first bounded recovery; never blindly resend under a new ID.
- Local Cancel or sheet dismissal cannot undo a committed server action.
- Do not erase unresolved operation evidence when implementing the owner’s new “reset unsent edit/reply mode on close” behavior.
- Native comment APIs and generic Main APIs have different authority/projection rules. Reuse the established recipe adapters.
- Keep authorization, legal gates, session preservation, focus ownership and modal isolation intact.
- All 306 legal bindings were valid at R12; update affected source bindings using repository tooling and retain activation=false.
VERIFICATION DISCIPLINE
Reproduce concrete failures, fix the affected paths and test meaningful boundaries. Carry unchanged evidence rather than restarting historical suites.
For this batch, iPhone keyboard/root-scroll behavior requires special attention. Desktop WebKit, inspector focus and computed geometry do not by themselves certify physical touch or caret painting.
Use isolated fixtures for mutations, denied access, failure/retry and reporting tests. Existing read-only phone observations are allowed. Do not manufacture real messages, comments, shares, moderation reports, account switches or production outages.
Do not assume Android sluggishness is hardware; inspect connected performance issues before concluding that.
PRESERVED BOUNDARIES
- No uninstall, storage clear, forced logout or resetting legitimate owner data.
- No installation during active owner use; obtain a fresh safe stopping point.
- No unrelated website/Aesthetic, worker, dispatcher, environment or production changes.
- Preserve automatic-deployment guards and existing signing.
- Preserve Photo312/event1917, Video323/event1928 and closed recovery evidence.
- Never replay 0947aa67 or 20dcb1ce.
- Historical draft counts are not fresh replacement-boundary evidence.
- Broader Verse notification/Overview aggregation, pagination limits and store obligations remain tracked unless explicitly changed by Batch 4.
DELIVERY CONTRACT
Proceed through:
implementation → focused independent review → authorized dependencies if needed → exact combined handoff → both in-place installations → independent preflight/affected observations → consolidated coordinator report.
If a review finds a concrete defect, resolve it within the same batch and recheck the affected delta. Publish clear exact-source injections; do not require a new owner approval for routine correction or installation already authorized.
Before each installation, freshly inspect account/session/signing, all legitimate drafts and durable pending work. Build the exact combined R and verify the platform’s own installed artifact/assets. Clean up diagnostics afterward.
Final reporting must separate:
- Implemented.
- Independently reviewed.
- Installed and observed.
- Owner accepted.
- Unverified or blocked.
Your next instruction is the attached MAIN REFINEMENT BATCH 4 requirements brief. Read it in full, map every requirement to an owner and begin execution.
