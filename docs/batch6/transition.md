# VERSE-B6: from Main to the Verses (read this first; you start from a fresh session)

You are a managed agent in **VERSE-B6**, the Verse batch. Its Stage 1 (bulk restructure) is manifest revision 1. The coordinator, a Claude Code session on the laptop, wrote this catch-up from MAIN-B5's records and the Verse coordinator's deep report. You have no memory of earlier batches; this file, the brief, your role brief and the repository are your context. **Verify against the working tree and the board before relying on any line.**

## 1. Where Rora stands

- **MAIN-B5 is finished.** Rora Main was refined around the Verses in four rounds and deployed:
  - the Verse cards, Library, previews, join requests, native-font names, sharing, deep links, comments, Look Into, Profile and Connections;
  - then seven owner fixes, installed on both phones and not yet on the website.

  The B5 final reports are on `server/main-batch5-r` (`docs/reports/main-batch5/final-report*.md`); the owner fixes are on `android/b5-owner-fixes` (`docs/reports/main-batch5/android/owner-fixes-2026-10-20.md`).
- **The pins** are in `baseline.md`:
  - **base** `dec33f21`, with code `7e5e51fa`;
  - **API** `9df352ba` on R `1805fe28`, whose backend equals the base's;
  - **website** R4;
  - **phones:** Android account 30 with 12 drafts; iPhone account 28 with 30 drafts plus 3 failed actions.
- **The Verses themselves:**
  - Aesthetic is Rora's one complete Verse, and the immersion reference.
  - Tech, Anime and Car stay "in development".
  - Users create Verses from recipes: **Reader** (three layouts: Ink Archive, Reading Room, Broadsheet), **Channel Hub** and **Showcase**. Each has a Command Panel, a creator and Design Studio contracts.
  - On phones they feel cramped and webpage-like, and the Command Panel is a desktop overlay. **VERSE-B6 makes each Verse feel like its own app inside Rora** (`owner-words.md`, deep report §1).

## 2. What was learned before this batch

Three investigations examined Reader at the old base `ce477fc6` (deep report §2):
- the iMac's experience investigation, with boards and a prototype;
- Android's technical investigation;
- the server's contract and integration investigation.

They are valuable causal evidence, but their product references are historical. **Import them (B6-1.01); never merge their old trees.** Channel Hub and Showcase haven't been audited: inventory them before designing (B6-1.12, B6-1.14).

## 3. Your first turn (every role)

1. **Read:** `AGENTS.md`, your role brief, this file, `requirements-stage1.md`, `territory.md`, and the deep report sections your units need.
2. **Inspect the worktree:** `git status`, branches and worktrees. Preserve unrelated work; never reset or clean another checkout.
3. **Create your branch:** `git fetch origin`, then create your B6 branch **from `dec33f2181d378b97cae4d62e7281a672d27692d`** (`territory.md`). Check that your code trees equal `7e5e51fa`'s. Push.
4. **Import your machine's investigation material** (B6-1.01) into `docs/reports/verse-batch6/investigations/<role>/`, with a provenance note (source path, base `ce477fc6`, date). Use the report and selected evidence only, never product code. The paths are in `baseline.md`.
5. **Start your index section** in `docs/reports/verse-batch6/index.md`.
6. **Do your unit A work** (below), then publish one handoff.

**Unit A by role:**
- **server** (B6-1.01, 1.03):
  - confirm production read-only;
  - commit the deep report as `docs/batch6/verse-deep-report.md` (the text is in the brief);
  - publish the **current contract/consumer matrix** for all three recipes as `server-source`, documented in `docs/reports/verse-batch6/contracts.md` with ids `C6-…`. It covers the layout registry and creation, navigation and identity projection, Command Panel action mapping, split saves and the upload lifecycle, work-create and native-edit recovery, Main integration and authorization.
- **imac** (B6-1.02, with 1.12/1.14 inventories when there's room):
  - the bounded evidence round on **both phones** (deep report §3.1): arrival, root exit, deep Back, collection/detail return, command navigation, discussion focus, keyboard dismissal, modal isolation, safe areas and large text; on the iPhone, whether focusing an editor pans the outer WebView; on Android (through android's findings), hardware Back and re-entry;
  - reconcile the prototype with the current Main rules;
  - publish `ios-source` with the reconciled findings and the Reader design direction.
- **android** (B6-1.01, partner on 1.03):
  - map source ownership (which files implement each recipe, layout, command and Main consumer at the base);
  - record Android-phone observations (hardware Back, insets, Main re-entry);
  - begin the unit B frame (B6-1.04) when the contracts and findings allow;
  - publish `client-progress`.

## 4. How Stage 1 moves (the slice checkpoints)

- **android publishes `client-slice`** at each recipe checkpoint:
  1. the first Reader vertical slice (unit B);
  2. complete Reader and the Command Panel (C);
  3. Channel Hub (D);
  4. Showcase (E).
- **The iMac reviews every slice physically on both phones** (`slice-review`). android then continues to the next unit, or addresses the findings.
- **The final `client-candidate`** (all of Stage 1) gets the full `client-review` that assembly needs.
- **The server's `server-source` publications** are reviewed by the iMac (`server-review`). The server declares `server-complete` only for its complete Stage 1 backend.
- **The iMac's `ios-source`** (findings, design boards, native changes) is reviewed by the server (`ios-review`). The iMac declares `ios-complete` for its complete native contribution.
- **Release:**
  1. the server assembles one combined R on `server/verse-b6-r` and writes one release proposal;
  2. the owner grants it;
  3. the owner confirms Backend live (or that nothing server-side changed);
  4. the server verifies read-only (`deploy-verified`);
  5. both phones install R in place;
  6. the server writes `docs/reports/verse-batch6/final-report-stage1.md`.

## 5. Rules carried from MAIN-B5 that cost or saved turns

- **One handoff per turn:** do several related requirement IDs per turn. Every moved pinboard item gets an evidence pointer. No sub-agents.
- **Publish early what others need:** contracts as `server-source`, phone findings as `ios-source`.
- **Reviews bind to the exact latest commit.** A review of an older commit doesn't clear a newer delta. Scope re-reviews to the delta and carry unchanged evidence.
- **Retries after a capacity stop** continue from the worktree; they don't redo work.
- **Dev builds** may be installed in place on both phones under `check_go`, fresh readiness checks and preservation (owner decision 5, B5).
- **Legal bindings:** refresh `shared/legal/release.json` for exactly the bound files you change (`scripts/checkLegalRelease.mjs` shows any mismatch). `activationAllowed=false`.
- **AGENTS.md applies in full:** migrations are written, proven and receipted; environment variables and deploys are the operator's; every completion message ends with full absolute report paths.
