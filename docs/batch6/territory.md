# VERSE-B6: who writes what (one writer per code territory)

In MAIN-B5 the Verse files belonged to an outside "Verse lane", and B5 agents only touched them minimally. **In VERSE-B6 the relay agents own the Verses.** The outside investigation agents stop writing when B6 starts; their material is imported (B6-1.01), not merged.

## Ownership

| Role | Writes | Never writes |
|---|---|---|
| **android** (the laptop, Codex) | **The single writer of the shared React/CSS client**, all of `rora-frontend/src/**`:<br>- Main (`main/**`, `components/**`, `pages/**`, `platform/**`);<br>- the Verse territory: `blocks/features/**` (recipes: Reader, Channel Hub, Showcase and other blocks), `commands/**` (Command Panel), `designStudio/**`, `verses/**`, `verseNav.jsx`, `Verse.jsx`, the Verse CSS.<br>Also `rora-frontend/android/**`, frontend tests and scripts, and the frontend entries of `shared/legal/release.json` for files it changes | `backend-logic/**`, `rora-frontend/ios/**`, the admin portal |
| **imac** (the iMac, Codex) | `rora-frontend/ios/**` (native iOS: keyboard, safe area, outer scroll, gestures); design direction, boards and phone findings (as docs under `docs/reports/verse-batch6/imac/`); independent reviews | `rora-frontend/src/**`: shared-client changes go to android as findings in `ios-source`. **There are no competing shared-client implementations** |
| **server** (rora-Server, Claude Code) | `backend-logic/**`, including `verseArch/**`; `rora-admin-portal/**`; `shared/**` contracts and the backend entries of `shared/legal/release.json`; `infra/**` only where a requirement needs it; contracts, assembly, release proposals, deploy verification and final reports | `rora-frontend/src/**` and the native projects |

**The design-direction flow:**
1. The iMac proposes the phone composition, with boards grounded in physical observations.
2. android implements it.
3. The iMac reviews it physically.

The coordinator escalates only real identity or navigation trade-offs to the owner (one Reader direction review, brief checkpoints for Channel Hub and Showcase).

## Branches (from the base `dec33f2181d378b97cae4d62e7281a672d27692d`)

| Role | Branch |
|---|---|
| server | `server/verse-b6`; combined releases on `server/verse-b6-r` |
| android | `android/verse-b6` |
| imac | `ios/verse-b6` |

No `verse/*` branch, no outside investigation worktree, and never `main`.

## Reports

- **Index:** `docs/reports/verse-batch6/index.md`, one section per role, current enough that a fresh session can resume from it.
- **Contracts:** `docs/reports/verse-batch6/contracts.md`, stable ids `C6-…`.
- **The live requirement ledger** (android keeps it): `docs/reports/verse-batch6/ledger.md`. Keep "implemented", "reviewed", "installed", "physically observed" and "owner accepted" separate.
- **Imported investigations:** `docs/reports/verse-batch6/investigations/{android,imac,server}/`, each with a provenance note: source path, base commit `ce477fc6` and the date.
- **The deep report:** commit it as `docs/batch6/verse-deep-report.md` (B6-1.01).

## Rora Main's UI is frozen (owner, V14)

android writes Main's files, but **Main's UI is not B6 scope.**
- **What changes there:** only integration at the seams below (data passing between Main and the Verses, entry and exit), and only where it's necessary.
- **What doesn't:** Main's look, layout, copy, motion and controls.
- **Proposals:** any Main UI change goes into a handoff as `MAIN UI CHANGE PROPOSED:` (why it's needed, and the alternatives) and waits for the owner. It doesn't go into a source until then.
- **Every handoff:** `MAIN UI TOUCHED: none`, or each change with its approval reference.
- **Reviews:** the iMac flags any unapproved Main UI difference.

## Main must not regress (deep report §8)

B6 changes Verse interiors and their boundaries. It must keep the delivered Main experience, including the seven owner fixes. The deep report's §8 matrix is the minimum integration audit, in both directions: a Verse change projects correctly into Main, and a Main action or access change reaches the Verse state. The boundaries:
- **Entering and exiting Verses:** `verseNav.jsx` entry and exit (Enter/Preview, return to the Main origin, the native title);
- **Verse content in Main:**
  - the Joined Feed (`FeedSection.jsx`, `RecipePacketCards.jsx`, the real renderer path);
  - shared discussions (`MainCommentsSheet.jsx`, `components/discussion/**`, `ReaderView.jsx` and `ShowcaseDiscussion.jsx` props);
  - Look Into (`main/messages/**`);
- **Overview, Saved, Profile and Library:**
  - Overview (`OverviewVerseBackground.jsx`: authorized banner, then own hero, then black; never a stand-in);
  - Saved and Profile;
  - Library, Joined and Owned (`VersesSection.jsx`, `verseCatalog.js`);
- **Creating, previewing and sharing:** the Creator (`VerseCreatorFlow.jsx`); the preview (`VersePreviewPage.jsx`); sharing, deep links and Messages cards;
- **Shared settings, helpers and backend:**
  - the owner-only members-only setting in `commandPanelBlock.jsx`;
  - identity and media helpers (`useVersePresentation.js`, `verseDisplay.js`, `src/verses/**`);
  - the shared backend (`verseService.js`, `verseModel.js`, `roraArch` consumers).
