# VERSE-B6 Stage 1: bulk restructure (requirements, manifest revision 1)

**Source:** the Verse coordinator's deep report (`verse-deep-report.md`, its §3, §6–§11). This file is the ledger seed and the short form; the report holds the reasoning, the evidence status of every older finding, and the acceptance detail. **Precedence:**
1. the owner's words (`owner-words.md`);
2. the exact current source and contracts;
3. the latest release receipts;
4. the deep report;
5. older investigations and prototypes.

Record a conflict; don't blend it.

**Stage boundary:**
- Stage 1 delivers a **usable, coherent product on both phones**. Stage 2 (`stage2-outline.md`) deepens it.
- A broken primary journey, an insecure projection, a misleading success, a dead essential control or a data-loss risk is **not** refinement, and can't be deferred to call Stage 1 done.

## Universal rules (with MAIN-B5's U1–U13, all still in force)

- **V1. Phones are the reference.** Every phone-behaviour claim needs **physical evidence on both phones**, with the exact build and fixture limits. Desktop WebKit, a prototype or a successful web build is not proof.
- **V2. Each Verse feels like its own app inside Rora.** That means:
  - a clear arrival and identity;
  - an evident first useful action;
  - phone-native navigation, keyboard, safe areas, scrolling and overlays;
  - an obvious route back to Rora.
  - Recipes and layouts stay **distinct**: no generic dashboard, and Aesthetic is a reference for immersion, not a skin.
- **V3. Truthful operations.** A Save saves; a loading state means work in progress; a partial failure is shown as partial. Permissions stay enforced. Never show a single "Saved" over partly failed writes.
- **V4. Preserve creator combinations.**
  - Every registered layout, the Design Studio contracts (legacy/unbound, V1, V2), locked fields and existing Verse data survive.
  - Don't rewrite existing Verses to fit a prototype.
  - Don't delete working customization.
- **V5. Identities stay distinct:**
  - the official Verse name;
  - the archive display name;
  - the curator;
  - the work author;
  - the member persona;
  - the Main profile.

  Body text never inherits a decorative identity font by accident. `aesthetic_club` never makes a created Verse "Aesthetic Verse".
- **V6. Main must not regress** (`territory.md`, deep report §8), including the seven owner fixes. Trace both directions.
- **V7. Repair before adding.** Fix supported functionality. Ask before any product expansion: mutable layouts, a new chat or notification system, work-cover authoring, unlocking a creation-time lock, or activating Tech/Anime/Car.
- **V8. Migrations only on evidence.** Write and prove them on a disposable Postgres. Give each its sha256, sensitivity, compatibility, lock and backfill effects and rollback, plus the D-066 runtime-identity read for a new table. They go into one release proposal and are applied only under the owner's grant.
- **V9. Phone safety (incident #531):**
  - Re-read the screen and locate each target before every tap; never reuse coordinates.
  - No real call, video, send, join, request, follow, like, favourite, share-send, report or block.
  - No network-setting changes.
  - Use isolated fixtures for writes and faults. Fixture hooks never enter a release artifact.
  - Preserve every draft and failed action; return the phone to a safe surface.
- **V10. One writer per territory** (`territory.md`). android is the only shared React/CSS writer.
- **V11. Skill-use record.** When a design-kit skill informs a decision, record the skill and version, the task, the decision and the evidence of the outcome. Skills never override owner choices, contracts, accessibility, privacy, phone evidence or production permissions.
- **V12. Exact sources.** A handoff names the immutable commit and the requirement IDs it changes. A moving tip or a docs commit is not a build identity. Carry unchanged evidence by source equality; don't rerun suites because only docs changed.
- **V13. Each Verse is its own galaxy** (owner, 2026-10-20). A Verse has its own design, colour scheme, configs, style, layouts, controls and permissions.
  - Its default colour scheme stays and is refined.
  - Never impose Main's pure black, or one shared look, on Verses.
  - The shared phone frame is behavioural (safe areas, navigation, keyboard, scroll ownership, isolation); it is styled by each Verse's own identity.
- **V14. Rora Main's UI is frozen** (owner, 2026-10-20). No unapproved change to Main's UI while working on the Verses. The look, layout, copy, motion and controls of Main surfaces stay as they are, including the seven owner fixes.
  - **Allowed:** integration work at the seams: moving data between Main and the Verses in both directions, and the entry and exit points (`territory.md`), done only where necessary and without changing how Main looks or behaves to the user.
  - **A Verse-side change that would alter what Main shows is a Main UI change too.** One example is a recipe renderer that Main's Joined Feed, Saved, Profile or Look Into reuses. Keep Main's presentation as it is.
  - **If a Main UI change seems necessary,** don't ship it. Put a `MAIN UI CHANGE PROPOSED:` entry in your handoff: the surface and files, what would change, **why it's needed**, and the alternatives you considered. Carry on with the rest. The coordinator takes it to the owner, and it goes into a source only after the owner approves.
  - **Every handoff** carries `MAIN UI TOUCHED: none`, or each change with its approval reference. Reviewers flag any unapproved Main UI difference as `changes-required`.

**Evidence codes:**
- **P2:** physical observations on both phones (never real mutations);
- **I:** isolated fixtures and regressions;
- **C:** source, contract or tree evidence;
- **D:** migration or API release evidence (only if that change exists);
- **O:** owner visual or journey acceptance.

## Work units (the order of play)

| Unit | IDs | Outcome | Phone checkpoint |
|---|---|---|---|
| **A: transition and evidence** | 1.01–1.03 | Pin the base, import the investigations, run the bounded phone checks on both phones, publish the contract/consumer matrix | iMac `ios-source` with the reconciled findings; server `server-source` with the contracts |
| **B: first Reader vertical slice** | 1.04–1.07, initial 1.08 and 1.16 | One end-to-end journey: Ink Archive → work → discussion/command → Back → Main | android `client-slice`, then **iMac physical review on both phones** before expanding |
| **C: complete Reader and the command foundation** | 1.08–1.11, 1.16–1.19, 1.23 | All three Reader layouts, the secondary journeys, the Command Panel pages, core wiring and creator round-trips | `client-slice` review |
| **D: Channel Hub** | 1.12–1.13, applicable 1.17–1.23 | Inventory and design first (iMac and server), then every registered layout | `client-slice` review |
| **E: Showcase** | 1.14–1.15, applicable 1.17–1.23 | Inventory and design first, then every registered layout, media-led | `client-slice` review |
| **F: integration and delivery** | 1.20–1.26 | The Main regression proof (maintained throughout), the final reviews, assembly, both installs | `client-candidate` → reviews → combined R → release → installs |

- **Integration doesn't wait for F:** server and android trace Main consumers while each recipe changes.
- **Inventories run ahead:** while one recipe is under review, the next recipe's read-only inventory may proceed.
- **Owner design checkpoints:** one Reader direction review after the current-phone reconciliation (unit A/B), then brief checkpoints for Channel Hub and Showcase. The coordinator brings real identity or navigation trade-offs to the owner with concrete boards, never every padding change.

## Stage 1 rows

| ID | Requirement | Lead | Partner | Acceptance checks | Evidence |
|---|---|---|---|---|---|
| B6-1.01 | Establish the exact post-B5 baseline and import the investigations | server | android | Full hashes and trees resolve from the `dec33f21` lineage; the owner fixes and the current backend are retained; the old reports are imported with provenance and without overwriting the old runtime; the deep report is committed at `docs/batch6/verse-deep-report.md` | C; iMac local-material confirmation |
| B6-1.02 | Close the foundational phone gaps and apply the design kit | imac | android | The current-phone Reader findings are reconciled with the prototype; shell, keyboard and Back gaps are classified; the skills used and the resulting decisions are recorded | P2, C; annotated findings |
| B6-1.03 | Publish the current recipe and integration contracts | server | android | Layouts, capabilities, identity/media, commands, operations and Main consumers are mapped; any conditional schema need is identified explicitly | C, I |
| B6-1.04 | Build the phone Verse frame | android | imac | Safe areas; a visible identity and exit; a command slot; deliberate scroll ownership; no root clipping and no floating control intercepting touches | P2, I |
| B6-1.05 | Preserve navigation and reading/list position | android | imac | A work opens at its intended start; Back restores the correct live list; the root exits to the Main origin; no re-entry loop and no overwrite of the user's scroll | P2, I |
| B6-1.06 | Unify keyboard, sheets and focus isolation | android | imac | No outer page pan, no keyboard gap and no background interaction; focused fields stay visible; Back, dismiss, dirty state and focus restoration are correct | P2, I; native review |
| B6-1.07 | Transform the Reader work view and Focus | android | imac | Continuous phone reading; an optional fitted Focus with paging; compact actions; contextual owner tools; fonts and reading position preserved | P2, I, O |
| B6-1.08 | Recompose Ink Archive | android | imac | The first useful work appears promptly; a coherent archive hierarchy; compact rows; all supported role views | P2, I, O |
| B6-1.09 | Recompose Reading Room | android | imac | The index/topic navigation forms a useful home; work and shelf returns preserve context | P2, I, O |
| B6-1.10 | Recompose Broadsheet | android | imac | The lead work and a dense edition catalogue fit the phone, with the same reliable reading and return behaviour | P2, I, O |
| B6-1.11 | Complete Reader secondary journeys and operation truthfulness | android | server | Discussion, profiles, resources, compose/work lifecycle and saves use the current authority; recovered, partial or conflicting states can't become a false success | I, C, safe P2; D if needed |
| B6-1.12 | Inventory and design the Channel Hub layouts | imac | server | An exact layout and capability inventory; current physical observations; a per-layout navigation and primary-task design | C, P2; design comparison |
| B6-1.13 | Implement the Channel Hub phone experiences | android | imac | Every registered layout completes its supported core journeys; keyboard, navigation, media and Main conversation identity are coherent | P2, I, O; server contracts |
| B6-1.14 | Inventory and design the Showcase layouts | imac | server | An exact layout, media and capability inventory; work-first designs grounded in the current source and physical observations | C, P2; design comparison |
| B6-1.15 | Implement the Showcase phone experiences | android | imac | Every registered layout supports gallery → work → discussion → return; media and authorship stay authorized and correctly attributed | P2, I, O |
| B6-1.16 | Replace the phone Command Panel overlay with pages | android | imac | An understandable index; role and recipe filtering; nested Back; no forced search keyboard; desktop and tablet preserved | P2, I, O |
| B6-1.17 | Repair the exposed core Command Panel wiring | server | android | Every essential visible task reaches the correct authorized operation; setup progress and save outcomes match the persisted state; dead actions are removed or repaired | C, I; safe P2 readback, D if needed |
| B6-1.18 | Preserve the creator and the versioned Design Studio combinations | android | server | Every supported layout and configuration round-trips; locked fields stay locked; the V1, V2 and unbound contracts and capability checks survive | C, I, P2; D only if justified |
| B6-1.19 | Correct identity, fonts and media across recipe surfaces | server | android | The official title, display name, author, curator and persona stay distinct; authorized avatars, covers and banners render; no Main fallback and no stand-in hero | C, I, P2 authorized bytes |
| B6-1.20 | Integrate Overview with the Verse changes | server | android | Membership, identity, activity and permitted media updates project correctly; access-loss and cache transitions never show stale restricted content | C, I, safe P2 |
| B6-1.21 | Integrate Look Into with the native recipe resources | android | server | The same canonical work, conversation and discussion, permissions and supported delivery states; no duplicate store; navigation restores context | C, I, P2 |
| B6-1.22 | Preserve the remaining Main entry and projection paths | android | server | Feed, Saved, Profile, Library, Creator, previews and sharing/deep links keep the B5 behaviour and canonical identity | targeted I, C, safe P2 |
| B6-1.23 | Make loading, updates and failures coherent | android | server | Cold load is distinguished from warm refresh; one useful failure surface; a definitive access denial replaces retained content; a retry never blindly replays a write | I, P2; operation contract map |
| B6-1.24 | Meet core readability, interaction and responsiveness needs | imac | android | No clipped primary task at the tested text sizes; meaningful labels and targets; reduced motion; no major interaction stalls | P2, I; measured baseline/delta |
| B6-1.25 | Review and assemble the exact Stage 1 source | server | imac | Matching client, backend and native reviews; full source and legal integrity; a deployment receipt where needed, or an explicit unchanged-backend disposition | C, D where applicable |
| B6-1.26 | Deliver Stage 1 on both phones | android | imac | An independent in-place installation on each phone, fresh preservation and the affected observations; the server reconciles both; the owner's recheck can begin | two installed receipts, P2, O |

## Owner decisions and dispositions (deep report §10)

**Settled (carry them; don't re-ask):**
- **Scope and order:** Stage 1 restructure, then Stage 2 refinement; Reader → Channel Hub → Showcase; every supported layout.
- **Reading and Back:** continuous phone reading, a paged Focus, root Back to the stored Main origin; all three Reader layouts.
- **Base and territory:** start from `dec33f21`; the relay agents take over and the outside investigation writers stop. Ask only if conflicting active work or unpublished product changes turn up.
- **Reader hero/background controls:** hide the misleading Reader-internal controls. Keep the data, and a clearly named "Appearance in Rora" route for the assets Main consumes, where needed.
- **New capabilities found during the audit:** repair the existing ones, and keep the locked layout and discussion contracts. Ask before any expansion (V7).
- **Production:** one exact proposal when needed; the owner's direct grant; the store-policy stage stays separate.

**Answered by the owner before launch (2026-10-20):**
- **Colour and design: each Verse keeps its own.**
  - **Do not use black everywhere.** Each Verse's default colour scheme remains and gets **refined**.
  - A Verse is a completely separate space from Rora Main, with its own design and colour scheme. Its configs, style, layouts, controls and permissions are its own.
  - Rora's pure black belongs to **Main**. Inside a Verse, the Verse's own scheme, Reader's Ink/Paper modes included, governs both chrome and content.
  - Owner's words: *"do NOT use black everywhere that would defeat the purpose, each verses default cholor scheme remains and gets refiend. A verse is a completely separate space from rora main so it has its own design and color scheme. If rora main is a universe then verses are galaxies each with their own configs and style and layouts and controls and permissions."*
  - This **supersedes** the deep report §10 default "use current black defaults for app chrome".

**Not owner questions:** live layout counts, missing non-critical fixtures, tool or model choice, and small routine implementation decisions. Agents resolve them through source, authorized evidence and the relay.

## Carried items (visible; not B6 Stage 1 scope unless a row names them)

- H1 (an Android draft went missing before a round-2 install); O1 (friends-only DMs limit profile share); incident #531 (effects unknown).
- **The iPhone "Can't reach Rora" timeouts:** WebKit preflights stalling on a second network path; the backend isn't the cause (server diagnosis `f418a945`, unpushed). Store stage; never remove CSRF or security headers to work around it.
- **M1:** Android's site origin is `app.rorasocial.com`, the iPhone's `rorasocial.com`.
- **The stale Playwright spec** `tests/visual/mobile-verses-phase4.spec.ts` ("Aesthetics Verse"): update the obsolete expectation without weakening real assertions.
- **Created Verses show their slug on the loading screen**, against U11. It falls naturally under B6-1.04/1.19.
- **The four legal readiness issues;** `activationAllowed=false` throughout B6.
- **The owner's own Main checks** still due from B5; B6 doesn't mark them complete.
