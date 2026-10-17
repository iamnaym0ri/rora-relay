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
