# VERSE-B6: baseline pins (Stage 1, manifest revision 1)

Resolved by the coordinator on 2026-10-20 from `github.com/iamnaym0ri/rora`. **Verify before relying on them**: production and phones can move.

## Source

| What | Value |
|---|---|
| **B6 base commit** (branch every B6 branch from this) | `dec33f2181d378b97cae4d62e7281a672d27692d`, the head of `android/b5-owner-fixes`: R4 plus the owner's seven direct fixes plus docs |
| Executable code commit inside that lineage | `7e5e51fa99dde20e50f9a0d1945720ea3e38c9da`. `dec33f21` adds only docs on top; no code differs outside `docs/` |
| Trees at `7e5e51fa` | `rora-frontend` `51f5c585`, `rora-frontend/src` `1c7c4a59`, `rora-frontend/ios` `0ca57431`, `rora-frontend/android` `406850ec`, `backend-logic` `f294d256`, `shared` `289c7cfd` |
| Last Main release | R4 `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3` on `server/main-batch5-r` (tip `7ef27377b8b9a5b4ebe99c3e30befc0dbbbd2475` with docs) |
| Backend release | R `1805fe28588588fc8b744c73ba0c0ca0f8d701da`. Its `backend-logic` tree `f294d256` **equals the B6 base's**: the deployed API runs exactly the base backend |
| `main` | `b4642c052118e47f296f9373b494e0deb673d1ae`, untouched by B5. **Never branch B6 from `main` and never push it** |

## Production (read-only checks only; production is the owner's)

| Layer | State | Rollback / never |
|---|---|---|
| API | Railway `9df352ba-4d71-475d-8643-c57ab0c10e2e` running R `1805fe28`; `/health` ok, 14/14 workers | Rollback Railway `446995f5`. **Never** redeploy `79b56524` or `4d2327da` |
| Database | B5 migrations D1–D12 applied and verified: D11 accepted-join notice event; D12 `accept_verse_join_request_v1` (service role only) | D1–D12 are existing infrastructure, not migrations to rerun |
| Website | Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` running R4 on `rorasocial.com` and `app.rorasocial.com`. It lacks the seven owner fixes (they're phone-only so far) | Rollback `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`. Git deploys stay disabled (`rora-frontend/vercel.json` `git.deploymentEnabled: false`) |
| Legal | `shared/legal/release.json`: `activationAllowed=false`, four inherited readiness issues | Refresh only the bindings of files you change; keep `activationAllowed=false` |

## Phones (fresh inspection before any install; these are the last observations)

| Phone | Installed | Account and preserved state |
|---|---|---|
| Android (Galaxy A16, `R5GL54K932P`, on the laptop) | dev APK `398947a5…` built from `7e5e51fa` (signer `2883ac87…`, `com.rorasocial.app` 1.0.0 code 2) | account 30: **12 drafts, 0 pending actions** |
| iPhone (on the iMac) | dev ZIP `d9b568b7…` built from `dec33f21` (certificate `f71de1df…`) | account 28: **30 drafts + 3 failed actions** |

Failed actions are legitimate preserved state. Drafts can expire after 7 days; show any drop with evidence.

## Mobile build profiles (unchanged from B5)

- **Android release-channel build:**
  - `RORA_RELEASE_CHANNEL=release`, `RORA_APP_ID=com.rorasocial.app`, `RORA_APP_NAME=Rora`;
  - `RORA_APP_VERSION=1.0.0`, `RORA_APP_BUILD=2`, `RORA_LINK_HOST=rorasocial.com`;
  - `VITE_BACKEND_URL=https://api.rorasocial.com`, `VITE_MOBILE_SITE_ORIGIN=https://app.rorasocial.com`;
  - JDK 21 from `%LOCALAPPDATA%\Programs\rora-toolchain`;
  - Gradle `assembleDebug` is the established signed delivery artifact.
- **iPhone:** the normal configuration used for R4, with site origin `https://rorasocial.com`. The origin difference is carried item M1.

## Investigation material to import (B6-1.01), from local machines

| Machine | Path | What |
|---|---|---|
| Laptop | `C:\rw\verse-reader` (branch `verse/reader-investigation`, local commit `f069746c`, unpushed) | Android's Reader technical investigation |
| iMac | `/Users/josh/Projects/rora-verse-reader` | the Reader handoff, inventory, findings, experience blueprint, Command Panel presentation map, worker brief, prototype `index.html` and boards; untracked and unpushed |
| Server | `/home/iamnaym0ri/projects/rora-verse-reader-investigation` | Reader contract and integration investigation |
| Design kit | laptop `C:\Users\Joshua\Documents\rora docs and prints\rora-verse-claude-design-kit-2026-10-18.zip` (extracted at `C:\Users\Joshua\rora-verse-reader\kit-2026-10-18-extract`); iMac `/Users/josh/rora-verse-design/kit-2026-10-18/` | pinned skills: Impeccable 4.6.0 `08d5b470…`, Vercel agent-skills `063bee94…`, Vercel web-interface-guidelines `434b7f91…`; `SHA256SUMS.txt` (123/123 reported matching) |

All three investigations examined the **old B5 base** `ce477fc694f2805db541b2a8eec67dae869cd584`. Import their reports and selected evidence with provenance. **Never merge or copy their old product trees over the B6 base.**

## Not yet pushed (carried)

- The server's iPhone timeout diagnosis: `server/b5-timeout-diagnosis`, local commit `f418a945` on rora-Server. The push is blocked on the SSH agent key; the owner reloads it.
