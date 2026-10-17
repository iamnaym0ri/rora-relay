# Rora Main Refinement Batch 5 (MAIN-B5): context index

**Batch `MAIN-B5`, manifest revision 1. Prepared by the coordinator on 2026-10-17. The owner registers and starts it (`launch.md`).**

| File | What it is |
|---|---|
| `owner-words.md` | the owner's B5 note, verbatim. **The intent** |
| `requirements.md` | 17 sections plus P and R, as stable IDs `B5-xx.y` with lead and partner roles, the universal rules and the owner's decisions. **Authoritative synthesis, and the ledger and pinboard seed** |
| `coexistence.md` | the Verse lane running alongside B5: territory, entry points and rules |
| `baseline.md` | the R3 pins, production state, phones, B4 behaviour to preserve, carried limits |
| `primer.md` | the shared managed-session primer |
| `roles/<role>.section.md` | each role's part; `roles/<role>.md` = primer + section, installed byte-exact as each machine's `role_brief_file` (the manifest pins its sha256) |
| `injections/server.md`, `injections/imac.md` | the setup the owner pastes into each machine's direct session |
| `launch.md` | the owner's launch steps |
| `../../manifests/main-b5/build.js` | builds `roles/*.md`, `MAIN-B5.json`, `brief.md` and `pinboard-items.json` (`node manifests/main-b5/build.js roles`, then `manifest`) |

## Rora branches during the batch

| Branch | Holds |
|---|---|
| `server/main-batch5` | backend, contracts, admin portal |
| `android/main-batch5` | shared client, Android native, ledger |
| `ios/main-batch5` | native iOS, device findings |
| `server/main-batch5-r` | combined R |

All four branch from `ce477fc6`. The living Rora-side index is `docs/reports/main-batch5/index.md`. The managed worktrees are the same as in B4: each machine's runner config `worktrees.rora`.
