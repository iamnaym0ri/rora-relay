# Rora Verse Batch 6 (VERSE-B6): preparation package

Stage 1 (bulk restructure) = manifest revision 1. Stage 2 (refinement) is a later revision; the store-policy stage is a later batch.

| File | What |
|---|---|
| `transition.md` | **Read first.** Where Main left off, how B6 starts, each role's first turn, the slice checkpoints |
| `requirements-stage1.md` | The universal rules (V1–V14), the work units A–F, the 26 Stage 1 rows (B6-1.01–1.26), the owner's decisions and dispositions, the carried items |
| `territory.md` | One writer per territory, branches, report paths, the Main must-not-regress boundary |
| `baseline.md` | Pins: base `dec33f21` (code `7e5e51fa`), production, phones, build profiles, investigation material |
| `owner-words.md` | The owner's words, verbatim; they win |
| `main-rules.md` | MAIN-B5's universal rules U1–U13, the owner decisions and the seven owner fixes, all still in force |
| `verse-deep-report.md` | The Verse coordinator's deep report, verbatim (sha256 `58a1fd0f1f6dfacde7a244ff3bd388d9f757a736fac1dcf6c2b797633c5a9850`) |
| `stage2-outline.md` | Stage 2 rows, for later |
| `primer.md`, `roles/*.section.md`, `roles/*.md` | The role briefs (primer plus role section), installed per machine; sha256 pinned in the manifest |
| `injections/{server,imac}.md` | The owner's setup pastes for the direct sessions |
| `launch.md` | The owner's launch steps |
| `../../manifests/verse-b6/` | `build.js` (`roles` / `manifest`), `VERSE-B6.json` (30 tasks, validated), `brief.md`, `pinboard-items.json` (26) |

**Rebuild after editing any doc:** `node manifests/verse-b6/build.js roles` (only if `primer.md` or a role section changed; this changes the role-brief hashes, which must be reinstalled), then `node manifests/verse-b6/build.js manifest`.
