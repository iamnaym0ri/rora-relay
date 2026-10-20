#!/usr/bin/env node
'use strict';
// Builds VERSE-B6 (Rora Verse Batch 6) Stage 1 = manifest revision 1 from docs/batch6/ (reproducible).
//   node manifests/verse-b6/build.js roles     -> docs/batch6/roles/<role>.md (primer + role section)
//   node manifests/verse-b6/build.js manifest  -> manifests/verse-b6/VERSE-B6.json (+ brief.md, pinboard-items.json), validated
// Graph: MAIN-B5's proven shape (progress/source chains, independent reviews, five-gate assembly, release chain) plus the
// Stage 1 slice checkpoints: android publishes client-slice per recipe unit, the iMac reviews it physically (slice-review),
// and android continues or addresses it. Registration and kickoff are owner steps (docs/batch6/launch.md); this never contacts the board.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..', '..');
const RELAY = fs.existsSync(path.join(ROOT, 'src', 'lib', 'gates.js')) ? ROOT : (process.env.RELAY_ROOT || 'C:/Users/Joshua/rora-relay-board');
const { validateManifest } = require(path.join(RELAY, 'src', 'lib', 'gates'));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const ROLES = ['server', 'android', 'imac'];
const BATCH = 'VERSE-B6';
const REVISION = 1;
const REPO = 'github.com/iamnaym0ri/rora';
const BASE = 'dec33f2181d378b97cae4d62e7281a672d27692d';   // android/b5-owner-fixes: R4 + seven owner fixes + docs (on both phones)
const CODE = '7e5e51fa99dde20e50f9a0d1945720ea3e38c9da';   // its executable code commit
const RBACK = '1805fe28588588fc8b744c73ba0c0ca0f8d701da';  // deployed backend release (backend tree equals the base's)
const ROLLBACK = 'API Railway 446995f5 (re-read the current target at P0); website Vercel dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN is current (rollback dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs); never 79b56524 or 4d2327da';
const D6 = 'docs/batch6';

// ---- role briefs: primer + role section (LF, byte-stable) ----
function roles() {
  const primer = read(`${D6}/primer.md`);
  for (const r of ROLES) {
    const text = `${primer.trimEnd()}\n${read(`${D6}/roles/${r}.section.md`)}`;
    fs.writeFileSync(path.join(ROOT, D6, 'roles', `${r}.md`), text);
    console.log(`${r}: ${D6}/roles/${r}.md ${Buffer.byteLength(text)} bytes sha256 ${sha(text)}`);
  }
}

// ---- pinboard seed from requirements-stage1.md ("| B6-1.xx | requirement | lead | partner | acceptance | evidence |") ----
function pinboardItems() {
  const items = []; let sec = 'Stage 1';
  for (const line of read(`${D6}/requirements-stage1.md`).split('\n')) {
    const h = /^##\s+(.+)$/.exec(line); if (h) { sec = `Stage 1: ${h[1].trim()}`; continue; }
    if (!/^\|\s*B6-1\./.test(line)) continue;
    const [id, requirement, lead, partner, acceptance] = line.split('|').slice(1, -1).map((c) => c.trim());
    const owners = ROLES.filter((r) => new RegExp(`\\b${r}\\b`, 'i').test(`${lead} ${partner || ''}`));
    const clean = (s) => String(s || '').replace(/[*`]/g, '').replace(/\s+/g, ' ').trim();
    items.push({ id, section: sec, title: clean(requirement).slice(0, 300), owners: owners.length ? owners : ['android'], state: 'open',
      note: `stage 1; lead ${lead}${partner ? `; partner ${partner}` : ''}; accept: ${clean(acceptance).slice(0, 220)}` });
  }
  return items;
}

// ---- task graph helpers ----
const req = (type, from, satisfies, extra) => Object.assign({ type, from, satisfies }, extra || {});
const out = (type, satisfies, recipients) => ({ type, satisfies, recipients });
const owner = (satisfies, extra) => req('request', 'owner', satisfies, extra);
const UNIT = 'Do as many related Stage 1 IDs (B6-1.xx) as fit coherently, commit, push, update the ledger/index and the pinboard, and publish ONE handoff naming the IDs moved, what became available for whom, the evidence (P2/I/C/D/O), remaining limits, and your index section.';
const NOMAIN = 'Never push main and never deploy (production is the owner\'s). Work only in your managed worktree on your B6 branch (territory.md); the outside investigation worktrees are read-only import inputs; never merge their old product trees.';
const task = (id, ownerRole, capability, requires, produces, instructions, opt) => Object.assign({ id, owner: ownerRole, capability, retry_safe: false, allowed_side_effects: [], requires, produces, instructions: `${instructions} ${NOMAIN} Your role brief (developer instructions) has the full rules for this task.` }, opt || {});
const KICK = (branch) => `VERSE-B6 STAGE 1 (manifest revision 1). You start from a fresh session: read "transition.md" at the top of the brief first, then requirements-stage1.md, territory.md and the deep report sections your units need. Create your branch ${branch} from ${BASE} (do NOT start from main or any older B5 branch), check that your code trees equal ${CODE.slice(0, 8)}'s, push, and import your machine's investigation material with provenance (baseline.md, B6-1.01).`;

function graph() {
  const T = [];
  // ---------------- server ----------------
  const sOut = [out('source-ready', 'server-source', ['android', 'imac']), out('source-ready', 'server-progress', ['android', 'imac'])];
  T.push(task('server-start', 'server', 'server-dev', [owner('brief')], sOut,
    `${KICK('server/verse-b6')} Confirm production read-only (/health deployedSha = ${RBACK.slice(0, 8)} on Railway 9df352ba; website Vercel dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN). Commit the deep report as docs/batch6/verse-deep-report.md. Then the B6-1.03 contract/consumer matrix for all three recipes (docs/reports/verse-batch6/contracts.md, ids C6-…): layout registry and creation, navigation and identity projection, Command Panel action mapping, split saves and uploads, work-create and native-edit recovery, Main consumers, authorization. ${UNIT} Publish server-source as soon as a first consumable contract set exists, otherwise server-progress.`, { max_cycles: 1 }));
  T.push(task('server-continue', 'server', 'server-dev', [req('source-ready', 'server', 'server-progress')], sOut,
    `Continue your Stage 1 backend units from your last server-progress commit. ${UNIT} Publish server-source when the result is consumable (contracts and/or implementation), otherwise server-progress.`, { max_cycles: 16 }));
  T.push(task('server-continue-after-source', 'server', 'server-dev', [req('source-ready', 'server', 'server-source')],
    sOut.concat([out('review-pass', 'server-complete', ['android', 'imac'])]),
    'You published server-source (VALIDATED INPUTS). If Stage 1 backend work remains (contracts, wiring/projection repairs for B6-1.17/1.19/1.20, partner rows), continue (server-progress or a new server-source). Only if that exact server-source commit is your complete Stage 1 backend, publish review-pass satisfies "server-complete" with source = that commit and nothing else; do not declare it early.', { max_cycles: 12 }));
  T.push(task('server-contract-request', 'server', 'server-dev', [req('changes-required', 'android', 'contract-request', { bind_to: 'server-source' })], sOut,
    'Android asked for a contract on your current server-source (VALIDATED INPUTS). Provide exactly that contract (contracts.md, stable C6 id) and publish a new server-source, or server-progress if more work must come first.', { max_cycles: 6 }));
  T.push(task('server-address-review', 'server', 'server-dev', [req('changes-required', 'imac', 'server-review', { bind_to: 'server-source' })], sOut,
    'The iMac review asked for changes on your latest server-source. Address exactly those findings and publish a new server-source.', { max_cycles: 6 }));
  T.push(task('server-review-ios', 'server', 'review', [req('source-ready', 'imac', 'ios-source')],
    [out('review-pass', 'ios-review', ['imac']), out('changes-required', 'ios-review', ['imac'])],
    `Independently review the exact ios-source commit in VALIDATED INPUTS (native-only changes, findings and design direction; the delta from the base ${BASE.slice(0, 8)} or the previously reviewed commit) against the Stage 1 requirements, territory, Main-must-not-regress and preservation rules. Publish review-pass or changes-required, satisfies "ios-review", source = that ios commit, with precise scoped findings.`, { retry_safe: true, max_cycles: 10 }));
  T.push(task('server-assemble', 'server', 'assemble', [
    req('review-pass', 'imac', 'client-review', { bind_to: 'client-candidate', newer_than: ['server-source', 'ios-source'] }),
    req('review-pass', 'imac', 'server-review', { bind_to: 'server-source' }),
    req('review-pass', 'server', 'server-complete', { bind_to: 'server-source' }),
    req('review-pass', 'server', 'ios-review', { bind_to: 'ios-source' }),
    req('review-pass', 'imac', 'ios-complete', { bind_to: 'ios-source' }),
  ], [out('source-ready', 'combined-source', ['android', 'imac'])],
    `All Stage 1 inputs are reviewed and declared complete. Assemble the Stage 1 combined R on server/verse-b6-r ON TOP OF the base ${BASE}: merge the reviewed client candidate, your accepted server-source and the reviewed ios-source (no outside investigation tree); merge legal bindings by path (activationAllowed=false). If rora-admin-portal changed, rebuild backend-logic/priv-portal-dist (check_go "admin-portal-build"). Run the client build check (check_go "client-build-check"; commit nothing), the backend tests and checkLegalRelease; verify trees; push. Write docs/reports/verse-batch6/server/release-proposal-stage1.md and publish source-ready combined-source with it in the body: every production step bundled (each migration with sha256, sensitivity, lock/backfill, rollback; the backend deploy only if backend bytes differ from ${RBACK.slice(0, 8)}, otherwise an explicit unchanged-backend disposition; the website deploy only if the owner wants it in this release; verification; rollback ${ROLLBACK}), plainly stating nothing is deployed or applied yet, and requested_action for the owner (a one-time grant for a direct server session, or "confirm Backend live" if nothing server-side changed).`, { allowed_side_effects: ['admin-portal-build', 'client-build-check'], max_cycles: 5 }));
  T.push(task('server-verify-deploy', 'server', 'verify', [req('source-ready', 'server', 'combined-source'),
    owner('backend-live', { bind_to: 'combined-source', owner_prompt: 'The Stage 1 release for this combined R is live as proposed (deployed under your grant), or nothing server-side changed. Confirm to let the server verify and the phones build.' })],
  [out('review-pass', 'deploy-verified', ['android', 'imac'])],
  'The owner confirmed this exact R is live (or that nothing server-side changed). Read-only: verify the Railway deployment commit and /health deployedSha against the proposal, the read-only contract probes, and the website deployment if part of it; or, if nothing server-side changed, that the deployed backend tree equals R\'s. Publish review-pass satisfies "deploy-verified" with source = R and the evidence, or blocked with the exact discrepancy. Never fabricate a receipt.', { retry_safe: true, max_cycles: 5 }));
  T.push(task('server-verify', 'server', 'verify', [req('installed', 'android', 'android-installed', { bind_to: 'combined-source' }), req('installed', 'imac', 'ios-installed', { bind_to: 'combined-source' })],
    [out('review-pass', 'batch-verified', ['android', 'imac']), out('changes-required', 'release-findings', ['android', 'imac'])],
    'Both phones report installs of the Stage 1 R. Independently reconcile both receipts against R (commit, artifact sha256, preservation evidence), the ledger, reviews and deployment; write docs/reports/verse-batch6/final-report-stage1.md (every B6-1 ID with source/isolated/physical coverage kept separate; Main integration results; limits; carried store-stage inputs). Publish review-pass "batch-verified" (source = R; body = the owner\'s natural-recheck summary with implemented / reviewed / installed and observed / unverified-or-blocked kept separate), or changes-required "release-findings" (source = R) naming the responsible owner per concrete installed defect.', { retry_safe: true, max_cycles: 4 }));
  T.push(task('server-fix-release', 'server', 'server-dev', [req('changes-required', 'server', 'release-findings', { bind_to: 'combined-source' })], sOut,
    'Your release findings on R (VALIDATED INPUTS). Fix only the findings assigned to the server and publish a new server-source; if none are yours, republish your current server-source commit unchanged and say "no server change".', { max_cycles: 3 }));

  // ---------------- android ----------------
  const aOut = [out('source-ready', 'client-progress', ['imac']), out('source-ready', 'client-slice', ['imac', 'server']), out('source-ready', 'client-candidate', ['imac', 'server'])];
  const aOutWithReq = aOut.concat([out('changes-required', 'contract-request', ['server'])]);
  const NEXT = 'Publish client-slice when a unit (B: first Reader vertical slice; C: complete Reader + Command Panel; D: Channel Hub; E: Showcase) is implemented and ready for the iMac\'s physical review on both phones, client-candidate when all of Stage 1 is implemented and integrated with the latest server-source and ios-source, otherwise client-progress.';
  T.push(task('android-start', 'android', 'client-dev', [owner('brief')], aOutWithReq,
    `${KICK('android/verse-b6')} Seed docs/reports/verse-batch6/ledger.md from the B6-1 table. Then unit A for you: the source-ownership map (which files implement each recipe, layout, command and Main consumer at the base; partner on B6-1.03) and Android-phone observations (hardware Back, insets, Main re-entry), then begin the unit B phone frame (B6-1.04) as the contracts and iMac findings allow. ${UNIT} ${NEXT}`, { max_cycles: 1 }));
  T.push(task('android-continue', 'android', 'client-dev', [req('source-ready', 'android', 'client-progress')], aOutWithReq,
    `Continue the Stage 1 shared-client units from your last client-progress commit. ${UNIT} ${NEXT}`, { max_cycles: 20 }));
  T.push(task('android-continue-after-slice', 'android', 'client-dev', [req('review-pass', 'imac', 'slice-review', { bind_to: 'client-slice' })], aOutWithReq,
    `The iMac passed your latest client-slice on both phones (VALIDATED INPUTS). Carry its non-blocking notes and continue to the next unit. ${UNIT} ${NEXT}`, { max_cycles: 8 }));
  T.push(task('android-address-slice', 'android', 'client-dev', [req('changes-required', 'imac', 'slice-review', { bind_to: 'client-slice' })], aOutWithReq,
    `The iMac's physical review asked for changes on your latest client-slice. Address exactly those findings and publish a new client-slice (or client-candidate if this was the final unit and everything is integrated). ${UNIT}`, { max_cycles: 8 }));
  T.push(task('android-incorporate-server', 'android', 'client-dev', [req('source-ready', 'server', 'server-source')], aOutWithReq,
    `The server published server-source (VALIDATED INPUTS). Fetch that exact commit and adapt the client to its contracts. ${NEXT} If no client change is needed, republish your current commit under the same name and say "no change needed".`, { max_cycles: 10 }));
  T.push(task('android-incorporate-ios', 'android', 'client-dev', [req('source-ready', 'imac', 'ios-source')], aOutWithReq,
    `The iMac published ios-source (phone findings, design direction, native contributions). Integrate its shared findings and design direction into the shared client (you are its single writer). ${NEXT} If nothing in the client must change, republish your current commit under the same name and say so.`, { max_cycles: 10 }));
  T.push(task('android-address-review', 'android', 'client-dev', [req('changes-required', 'imac', 'client-review', { bind_to: 'client-candidate' })], aOutWithReq,
    'The iMac review asked for changes on your latest client-candidate. Address exactly those findings and publish a new client-candidate.', { max_cycles: 6 }));
  T.push(task('android-fix-release', 'android', 'client-dev', [req('changes-required', 'server', 'release-findings', { bind_to: 'combined-source' })], aOut,
    'Release findings on R (VALIDATED INPUTS). Fix only the findings assigned to the client and publish a new client-candidate; if none are yours, republish your current candidate unchanged and say so.', { max_cycles: 3 }));
  T.push(task('android-owner-observation', 'android', 'client-dev', [owner('android-observation')], aOutWithReq,
    `The owner reported an observation, performed a requested action or gave a design decision (requested action text in VALIDATED INPUTS). Use it, continue the affected unit, and publish accordingly. ${NEXT}`, { max_cycles: 2 }));
  T.push(task('android-release', 'android', 'android-release', [req('source-ready', 'server', 'combined-source'), req('review-pass', 'server', 'deploy-verified', { bind_to: 'combined-source' }), owner('phones-available')],
    [out('installed', 'android-installed', ['server'])],
    'Build the Android app from EXACTLY the Stage 1 combined R (release profile, baseline.md) and install it in place under the owner\'s standing phone terms (phones-available, VALIDATED INPUTS): check_go("android-build") before building and check_go("android-install") before installing; fresh preservation inspection first (account 30, its drafts, pending work, which build is installed now); no uninstall, data clear or network change. Publish installed "android-installed" with source = R and artifacts [{uri: "receipt://android/<R>/<apk>", sha256}], plus preservation evidence and observations per B6-1 ID. If the terms do not allow installing now, publish blocked with the exact owner action.', { allowed_side_effects: ['android-build', 'android-install'], max_cycles: 4 }));

  // ---------------- imac ----------------
  const iOut = [out('source-ready', 'ios-progress', ['android']), out('source-ready', 'ios-source', ['android', 'server'])];
  T.push(task('imac-start', 'imac', 'ios-dev', [owner('brief')], iOut,
    `${KICK('ios/verse-b6')} Then unit A for you (B6-1.02): the bounded evidence round on both phones (deep report §3.1: arrival, root exit, deep Back, collection/detail return, command navigation, discussion focus, keyboard dismissal, modal isolation, safe areas, large text; on the iPhone whether focusing an editor pans the outer WebView), reconcile your earlier investigation and prototype with the current base and Main rules (label simulated geometry), and the Reader design direction with concrete boards. ${UNIT} Publish ios-source as soon as findings are solid (android needs them early), otherwise ios-progress.`, { max_cycles: 1 }));
  T.push(task('imac-continue', 'imac', 'ios-dev', [req('source-ready', 'imac', 'ios-progress')], iOut,
    `Continue your Stage 1 native, evidence and design units from your last ios-progress commit (including the Channel Hub and Showcase inventories and designs, B6-1.12 and 1.14, grounded in the exact registries and physical observations). ${UNIT} Publish ios-source when findings, designs or native changes are ready for android and server review, otherwise ios-progress.`, { max_cycles: 14 }));
  T.push(task('imac-continue-after-source', 'imac', 'ios-dev', [req('source-ready', 'imac', 'ios-source')], iOut.concat([out('review-pass', 'ios-complete', ['server'])]),
    'You published ios-source (VALIDATED INPUTS). If Stage 1 native or design work remains, continue (ios-progress or a new ios-source). Only if that exact ios-source commit is your complete Stage 1 native contribution, publish review-pass satisfies "ios-complete" with source = that commit and nothing else.', { max_cycles: 10 }));
  T.push(task('imac-review-slice', 'imac', 'review', [req('source-ready', 'android', 'client-slice')],
    [out('review-pass', 'slice-review', ['android', 'server']), out('changes-required', 'slice-review', ['android'])],
    'Review the exact client-slice commit in VALIDATED INPUTS physically on BOTH phones (dev builds in place under check_go and preservation; Android observations through android\'s evidence where you cannot drive it): the unit\'s rows, the phone frame, keyboard, Back, scroll ownership, modal isolation, safe areas, text size, Main must-not-regress for what it touched, and no unapproved Main UI change (V14: flag any as changes-required). Publish review-pass or changes-required, satisfies "slice-review", source = the CLIENT commit, with all actionable findings together (ID, phone/build, screen state, expected vs observed, evidence path).', { retry_safe: true, max_cycles: 8 }));
  T.push(task('imac-review-client', 'imac', 'review', [req('source-ready', 'android', 'client-candidate'), req('source-ready', 'imac', 'ios-source')],
    [out('review-pass', 'client-review', ['android', 'server']), out('changes-required', 'client-review', ['android']), out('source-ready', 'ios-progress', ['android'])],
    'Independently review the exact client-candidate commit in VALIDATED INPUTS (all of Stage 1; the delta from the last passed slice, carrying unchanged evidence) against the requirements, the ledger, territory.md\'s Main matrix, V14 (no unapproved Main UI change) and your iPhone evidence. Publish review-pass or changes-required, satisfies "client-review", source = the CLIENT commit. If a native-only change of yours must come first, publish ios-progress instead and say why.', { retry_safe: true, max_cycles: 6 }));
  T.push(task('imac-review-server', 'imac', 'review', [req('source-ready', 'server', 'server-source')],
    [out('review-pass', 'server-review', ['server']), out('changes-required', 'server-review', ['server'])],
    'Independently review the exact server-source commit in VALIDATED INPUTS: the contract matrix and backend changes (authorization never relaxed, identity/persona/media projection, truthful operation outcomes, migrations proven with sensitivity, Main consumers). Publish review-pass or changes-required, satisfies "server-review", source = that server commit, with precise scoped findings.', { retry_safe: true, max_cycles: 10 }));
  T.push(task('imac-address-ios-review', 'imac', 'ios-dev', [req('changes-required', 'server', 'ios-review', { bind_to: 'ios-source' })], iOut,
    'The server review asked for changes on your latest ios-source. Address exactly those findings and publish a new ios-source.', { max_cycles: 6 }));
  T.push(task('imac-fix-release', 'imac', 'ios-dev', [req('changes-required', 'server', 'release-findings', { bind_to: 'combined-source' })], iOut,
    'Release findings on R (VALIDATED INPUTS). Fix only the findings assigned to native iOS and publish a new ios-source; if none are yours, republish your current ios-source unchanged and say so.', { max_cycles: 3 }));
  T.push(task('imac-owner-observation', 'imac', 'ios-dev', [owner('iphone-observation')], iOut,
    'The owner performed the requested iPhone gesture/observation or gave a design decision (requested action text in VALIDATED INPUTS). Use it as owner-performed evidence or decision, continue the affected unit, and publish ios-progress or ios-source.', { max_cycles: 2 }));
  T.push(task('ios-release', 'imac', 'ios-release', [req('source-ready', 'server', 'combined-source'), req('review-pass', 'server', 'deploy-verified', { bind_to: 'combined-source' }), owner('phones-available')],
    [out('installed', 'ios-installed', ['server'])],
    'Build the iOS app in Xcode from EXACTLY the Stage 1 combined R (normal configuration, site origin https://rorasocial.com) and install it in place under the owner\'s standing phone terms (phones-available, VALIDATED INPUTS): check_go("ios-build") before building and check_go("ios-install") before installing; fresh preservation inspection first (account 28, its drafts plus failed actions, pending work, which build is installed now); no uninstall, data clear or network change. Publish installed "ios-installed" with source = R and artifacts [{uri: "receipt://imac/<R>/<app>", sha256}], plus preservation evidence and observations per B6-1 ID. If the terms do not allow installing now, publish blocked with the exact owner action.', { allowed_side_effects: ['ios-build', 'ios-install'], max_cycles: 4 }));
  // Owner decision 5 (MAIN-B5, still in force): development builds may be installed in place during android/imac development, review and fix tasks.
  const DEV = { android: ['android-build', 'android-install'], imac: ['ios-build', 'ios-install'] };
  for (const t of T) if (DEV[t.owner] && !t.allowed_side_effects.length) t.allowed_side_effects = DEV[t.owner].slice();
  return T;
}

function manifest() {
  const roleSha = Object.fromEntries(ROLES.map((r) => [r, sha(read(`${D6}/roles/${r}.md`))]));
  const r5 = JSON.parse(fs.readFileSync('C:/Users/Joshua/rora-coordinator/b5/package/manifests/main-b5/MAIN-B5.r4.json', 'utf8'));
  const header = `# Rora Verse Batch 6 (VERSE-B6), Stage 1: bulk restructure (batch brief, manifest revision ${REVISION})

This brief is self-contained for Stage 1. Rora Main (MAIN-B5) is finished and deployed; the B6 base is ${BASE} (android/b5-owner-fixes: R4 plus the owner's seven fixes, code ${CODE.slice(0, 8)}), installed on both phones; the API runs R ${RBACK.slice(0, 8)} whose backend equals the base's.
Rora repository: ${REPO}. Your standing rules are your role brief (this thread's developer instructions). Phone terms come only from the owner's "phones-available" request for revision ${REVISION}. The coordinator's directives and notes carry the owner's current guidance.
Order below: (1) transition.md, read first; (2) requirements-stage1.md (rules, units, the B6-1 rows, owner dispositions); (3) territory.md (one writer per territory, branches, reports, the Main boundary); (4) baseline.md (pins); (5) owner-words.md (verbatim; they win); (6) main-rules.md (MAIN-B5 rules U1-U13 and the owner fixes, still in force); (7) the Verse coordinator's deep report, verbatim (the reasoning, evidence status and acceptance detail behind every row; Stage 2 and the store stage are for later).

`;
  const parts = ['transition.md', 'requirements-stage1.md', 'territory.md', 'baseline.md', 'owner-words.md', 'main-rules.md'].map((f) => read(`${D6}/${f}`));
  const deep = `# The Verse coordinator's deep report (verbatim, as received 2026-10-20; repository destination docs/batch6/verse-deep-report.md)\n\n${read(`${D6}/verse-deep-report.md`)}`;
  const brief = `${header}${parts.join('\n\n')}\n\n${deep}`;
  fs.writeFileSync(path.join(__dirname, 'brief.md'), brief);
  const roles = JSON.parse(JSON.stringify(r5.roles));
  for (const r of ROLES) roles[r].brief_sha256 = roleSha[r];
  roles.server.responsibility = 'backend-logic including verseArch, admin portal, shared contracts and backend legal bindings; the Stage 1 contract/consumer matrix; backend repairs; ios-review; assembly, release proposal, deploy verification and the final report';
  roles.android.responsibility = 'the single writer of the shared React/CSS client (Main and the Verse territory: recipes, Command Panel, Design Studio, verses, verseNav), Android native and the Android phone; the live ledger';
  roles.imac.responsibility = 'iOS native, the iPhone, phone evidence and design direction (boards), Channel Hub/Showcase inventories, independent physical slice/client reviews and server reviews';
  const m = {
    batch_id: BATCH, revision: REVISION,
    approved_by: 'owner (Rora Verse Batch 6, directed by the owner on 2026-10-20; specified by the Verse coordinator\'s deep report; registered by the owner)',
    objectives: [
      'Transform Reader (Ink Archive, Reading Room, Broadsheet), Channel Hub and Showcase with all their supported layouts, plus the phone Command Panel as pages, so each Verse feels like its own carefully designed phone app inside Rora (Stage 1: bulk restructure, B6-1.01 to B6-1.26)',
      'Keep creator and Design Studio combinations, distinct identities and authorized media, and make VerseArch and Main (Overview, Look Into, Feed, Saved, Profile, Library, Creator, sharing) talk to each other cleanly without regressing Main',
      'One exact Stage 1 combined R assembled by the server on top of the base, released under the owner\'s grant (or with an explicit unchanged-backend disposition), verified, built and installed in place on both phones, with independent receipts and a per-ID Stage 1 report'],
    acceptance_checks: [
      'Every B6-1 ID is implemented with evidence, or reported not done / unverified / blocked with the reason; source, isolated and physical coverage kept separate',
      'The first Reader vertical slice passed a physical review on both phones before expansion; each recipe unit passed its slice review',
      'All three Reader layouts and every registered Channel Hub and Showcase layout complete their supported core journeys on both phones; the phone Command Panel is a page with nested Back and no forced keyboard',
      'Operations are truthful (no false success over partial or failed writes) and permissions are never relaxed; existing Verse configuration and creator combinations round-trip',
      'Main integration (deep report §8) holds in both directions, including the seven owner fixes',
      'Reviews bind to exact commits: client-review on the final candidate, server-review and server-complete on the final server-source, ios-review and ios-complete on the final ios-source',
      'Both phones run the same Stage 1 combined R installed in place, with fresh preservation evidence and independent receipts bound to R; no agent pushed main or deployed through the relay'],
    exclusions: [
      'Pushing main or any branch production deploys from; triggering any production deploy, environment change or production migration through the relay',
      'Uninstalling the app, clearing app data, forced logout or account switch on a phone; installing during active owner use; changing a phone\'s network settings',
      'Creating real messages, comments, shares, likes, favourites, joins, join requests, calls, moderation reports, bug reports or notifications to test',
      'Editing another role\'s territory (territory.md: shared client = android; iOS native = imac; backend, admin portal and shared contracts = server)',
      'Merging, copying or building from the outside investigations\' old product trees or any verse/* branch; product expansion beyond the supported recipes without an owner decision (activating Tech/Anime/Car, mutable layouts, new chat/notification systems)',
      'Relaxing authorization or privacy to obtain data for a design; removing CSRF or security headers',
      'Restarting shared agent daemons/app-servers or touching other checkouts and interactive sessions',
      'Replaying 0947aa67 or 20dcb1ce; disturbing Photo312/event1917, Video323/event1928 or closed recovery evidence; redeploying Railway 79b56524 or 4d2327da'],
    roles,
    sources: Object.assign({}, r5.sources, { 'client-slice': 'android' }),
    devices: {
      'android-phone': { machine: 'JOSH-LAPTOP', owner: 'android', preserve: 'account30 session, all legitimate drafts (12 at the B6 base) and pending work; upgrade in place; fresh inspection at install time' },
      iphone: { machine: 'Mortons-iMac', owner: 'imac', preserve: 'account28 session, all drafts and failed actions (30 + 3 at the B6 base) and pending work; upgrade in place; fresh inspection at install time' },
    },
    production: { allowed: false, note: `Production deployment is the owner's: the server publishes one release proposal with the combined R; the owner grants the server's direct session (outside the relay) to apply it, or confirms nothing server-side changed, and confirms Backend live; the server then verifies read-only. Rollback: ${ROLLBACK}. No agent pushes main.` },
    budgets: Object.assign({}, r5.budgets, { max_turns_per_role: 60 }),
    brief: { title: 'Rora Verse Batch 6, Stage 1: bulk restructure', sha256: sha(brief), text: brief },
    tasks: graph(),
    completion: { requires: [req('review-pass', 'server', 'batch-verified', { bind_to: 'combined-source' })] },
  };
  const errs = validateManifest(m);
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  const json = `${JSON.stringify(m, null, 1)}\n`;
  fs.writeFileSync(path.join(__dirname, `${BATCH}.json`), json);
  const items = pinboardItems();
  fs.writeFileSync(path.join(__dirname, 'pinboard-items.json'), `${JSON.stringify(items, null, 1)}\n`);
  console.log(`manifests/verse-b6/${BATCH}.json ${Buffer.byteLength(json)} bytes sha256 ${sha(json)}; brief sha256 ${m.brief.sha256} (${Buffer.byteLength(brief)} bytes); ${m.tasks.length} tasks; validateManifest: ok`);
  console.log(`pinboard-items.json: ${items.length} items; owners ${JSON.stringify(items.reduce((a, i) => { const k = i.owners.join('+'); a[k] = (a[k] || 0) + 1; return a; }, {}))}`);
  for (const r of ROLES) console.log(`  ${r} role brief sha256 ${roleSha[r]}`);
}

const cmd = process.argv[2];
if (cmd === 'roles') roles();
else if (cmd === 'manifest') manifest();
else { console.error('usage: build.js roles|manifest'); process.exit(2); }
