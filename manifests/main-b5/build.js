#!/usr/bin/env node
'use strict';
// Builds the Batch 5 role briefs, the MAIN-B5 manifest and the pinboard seed from docs/batch5/ (reproducible; run from the package or relay repo root).
//   node manifests/main-b5/build.js roles      -> docs/batch5/roles/<role>.md (primer + role section)
//   node manifests/main-b5/build.js manifest   -> manifests/main-b5/MAIN-B5.json (+ brief.md, pinboard-items.json), validated
// Validation uses the relay's own gates: run inside the relay repo, or set RELAY_ROOT to a relay checkout.
// Registration and kickoff are separate owner steps (docs/batch5/launch.md); this script never contacts the board.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..', '..');
const RELAY = fs.existsSync(path.join(ROOT, 'src', 'lib', 'gates.js')) ? ROOT : (process.env.RELAY_ROOT || 'C:/Users/Joshua/rora-relay-board');
const { validateManifest } = require(path.join(RELAY, 'src', 'lib', 'gates'));
const D = path.join(ROOT, 'docs', 'batch5');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const ROLES = ['server', 'android', 'imac'];
const BATCH = 'MAIN-B5';
const REPO = 'github.com/iamnaym0ri/rora';
const BASE = 'ce477fc694f2805db541b2a8eec67dae869cd584';
const R3 = '410590b876cda4a004462c2a02d66b242d098b1c';

function roles() {
  const primer = read('docs/batch5/primer.md');
  for (const r of ROLES) {
    const text = `${primer.trimEnd()}\n${read(`docs/batch5/roles/${r}.section.md`)}`;
    fs.writeFileSync(path.join(D, 'roles', `${r}.md`), text);
    console.log(`${r}: docs/batch5/roles/${r}.md ${Buffer.byteLength(text)} bytes sha256 ${sha(text)}`);
  }
}

// ---- pinboard seed from the requirement tables ("| B5-xx.y | requirement | lead | partner |") ----
function pinboardItems() {
  let section = null; const items = [];
  for (const line of read('docs/batch5/requirements.md').split('\n')) {
    const h = /^##\s+(.+)$/.exec(line); if (h) { section = h[1].trim(); continue; }
    if (!/^\|\s*B5-/.test(line)) continue;
    const [id, requirement, lead, partner] = line.split('|').slice(1, -1).map((c) => c.trim());
    const named = `${lead} ${partner || ''}`;
    const owners = /\ball\b/i.test(named) ? ROLES.slice() : ROLES.filter((r) => new RegExp(`\\b${r}\\b`, 'i').test(named));
    const title = requirement.replace(/<br>/g, ' ').replace(/[*`]/g, '').replace(/\s+/g, ' ').slice(0, 300);
    items.push({ id, section, title, owners: owners.length ? owners : ['android'], state: 'open', note: `lead ${lead}${partner ? `; partner ${partner}` : ''}` });
  }
  return items;
}

// ---- task graph helpers ----
const req = (type, from, satisfies, extra) => Object.assign({ type, from, satisfies }, extra || {});
const out = (type, satisfies, recipients) => ({ type, satisfies, recipients });
const owner = (satisfies, extra) => req('request', 'owner', satisfies, extra);
const UNIT = 'Do as many related requirement IDs as fit coherently, commit, push, update the ledger/index, and publish ONE handoff (with the VERSE-LANE FILES TOUCHED and VERSE-LANE CONTACT lines).';
const NOMAIN = 'Never push main and never deploy (production is the owner\'s). Work only in your managed worktree on your B5 branch; never use Verse-lane branches or worktrees (coexistence.md).';
const task = (id, ownerRole, capability, requires, produces, instructions, opt) => Object.assign({ id, owner: ownerRole, capability, retry_safe: false, allowed_side_effects: [], requires, produces, instructions: `${instructions} ${NOMAIN} Your role brief (developer instructions) has the full rules for this task.` }, opt || {});

function graph() {
  const T = [];
  // ---------------- server ----------------
  T.push(task('server-start', 'server', 'server-dev', [owner('brief')],
    [out('source-ready', 'server-source', ['android', 'imac']), out('source-ready', 'server-progress', ['android', 'imac'])],
    `Batch 5 kickoff. Confirm the baseline read-only (docs/batch5/baseline.md: R3 ${R3.slice(0, 8)}; deployed backend R2 4bc50183 on Railway 19ff295a equals R3's backend tree), create server/main-batch5 from ${BASE}, then start your contract units, beginning with what android needs first (report categories and admin portal, Verse-post share payloads and membership, library sections, link pages and deep links). ${UNIT} Publish server-source as soon as a first consumable contract set exists, otherwise server-progress.`, { max_cycles: 1 }));
  T.push(task('server-continue', 'server', 'server-dev', [req('source-ready', 'server', 'server-progress')],
    [out('source-ready', 'server-progress', ['android', 'imac']), out('source-ready', 'server-source', ['android', 'imac'])],
    `Continue your backend units from your last server-progress commit. ${UNIT} Publish server-source when the result is consumable (contracts and/or implementation), otherwise server-progress.`, { max_cycles: 12 }));
  T.push(task('server-continue-after-source', 'server', 'server-dev', [req('source-ready', 'server', 'server-source')],
    [out('source-ready', 'server-progress', ['android', 'imac']), out('source-ready', 'server-source', ['android', 'imac']), out('review-pass', 'server-complete', ['android', 'imac'])],
    'You published server-source (VALIDATED INPUTS). If backend work remains, continue (server-progress or a new server-source). If that exact server-source commit is your complete backend candidate, publish review-pass satisfies "server-complete" with source = that commit and nothing else.', { max_cycles: 8 }));
  T.push(task('server-contract-request', 'server', 'server-dev', [req('changes-required', 'android', 'contract-request', { bind_to: 'server-source' })],
    [out('source-ready', 'server-source', ['android', 'imac']), out('source-ready', 'server-progress', ['android', 'imac'])],
    'Android asked for a contract on your current server-source (VALIDATED INPUTS). Provide exactly that contract (document it in docs/reports/main-batch5/contracts.md with a stable id) and publish a new server-source; or server-progress if more work must come first.', { max_cycles: 4 }));
  T.push(task('server-address-review', 'server', 'server-dev', [req('changes-required', 'imac', 'server-review', { bind_to: 'server-source' })],
    [out('source-ready', 'server-source', ['android', 'imac']), out('source-ready', 'server-progress', ['android', 'imac'])],
    'The iMac review asked for changes on your latest server-source. Address exactly those findings and publish a new server-source.', { max_cycles: 5 }));
  T.push(task('server-review-ios', 'server', 'review', [req('source-ready', 'imac', 'ios-source')],
    [out('review-pass', 'ios-review', ['imac']), out('changes-required', 'ios-review', ['imac'])],
    'Independently review the exact ios-source commit in VALIDATED INPUTS (native-only changes and findings) against the brief, ownership, coexistence and preservation rules. Publish review-pass or changes-required, satisfies "ios-review", source = that ios commit, with precise scoped findings.', { retry_safe: true, max_cycles: 8 }));
  T.push(task('server-assemble', 'server', 'assemble', [
    req('review-pass', 'imac', 'client-review', { bind_to: 'client-candidate', newer_than: ['server-source', 'ios-source'] }),
    req('review-pass', 'imac', 'server-review', { bind_to: 'server-source' }),
    req('review-pass', 'server', 'server-complete', { bind_to: 'server-source' }),
    req('review-pass', 'server', 'ios-review', { bind_to: 'ios-source' }),
    req('review-pass', 'imac', 'ios-complete', { bind_to: 'ios-source' }),
  ], [out('source-ready', 'combined-source', ['android', 'imac'])],
    `All inputs are reviewed and declared complete. Assemble the exact combined R on server/main-batch5-r from ${BASE}: the reviewed client candidate, your accepted server-source and the reviewed ios-source (no Verse-lane commits); merge legal bindings by path (activation=false), verify trees, run backend tests and a client build check, push. Publish source-ready combined-source with the release proposal in the body (every production step bundled: SQL/migrations with sensitivity, deploy, web/domain steps for deep links and previews, verification, rollback to Railway 19ff295a) and requested_action for the owner.`, { max_cycles: 5 }));
  T.push(task('server-verify-deploy', 'server', 'verify', [req('source-ready', 'server', 'combined-source'),
    owner('backend-live', { bind_to: 'combined-source', owner_prompt: 'Backend for this combined R is live as proposed (deployed by you or under your grant), or nothing server-side changed. Confirm to let the server verify and the phones build.' })],
  [out('review-pass', 'deploy-verified', ['android', 'imac'])],
  'The owner confirmed Backend live for this exact R. Read-only: verify the production dependency (Railway deployment commit and /health deployedSha match the proposal, read-only contract probes, link pages and association files if they were part of the proposal) or, if nothing server-side changed, that the deployed backend tree equals R\'s. Publish review-pass satisfies "deploy-verified" with source = R and the deployment evidence, or blocked with the exact discrepancy. Never fabricate a receipt.', { retry_safe: true, max_cycles: 5 }));
  T.push(task('server-verify', 'server', 'verify', [req('installed', 'android', 'android-installed', { bind_to: 'combined-source' }), req('installed', 'imac', 'ios-installed', { bind_to: 'combined-source' })],
    [out('review-pass', 'batch-verified', ['android', 'imac']), out('changes-required', 'release-findings', ['android', 'imac'])],
    'Both phones report installs of R. Independently reconcile both receipts against R (commit, artifact sha256, preservation evidence), the ledger, reviews and deployment; write docs/reports/main-batch5/final-report.md (every B5 ID; Verse-lane contacts). Publish review-pass "batch-verified" (source = R; body = the owner\'s short natural-recheck summary with implemented / reviewed / installed and observed / unverified-or-blocked kept separate), or changes-required "release-findings" (source = R) naming the responsible owner per concrete installed defect.', { retry_safe: true, max_cycles: 4 }));
  T.push(task('server-fix-release', 'server', 'server-dev', [req('changes-required', 'server', 'release-findings', { bind_to: 'combined-source' })],
    [out('source-ready', 'server-source', ['android', 'imac']), out('source-ready', 'server-progress', ['android', 'imac'])],
    'Your release findings on R (VALIDATED INPUTS). Fix only the findings assigned to the server and publish a new server-source; if none are yours, republish your current server-source commit unchanged and say "no server change".', { max_cycles: 3 }));

  // ---------------- android ----------------
  const aOut = [out('source-ready', 'client-progress', ['imac']), out('source-ready', 'client-candidate', ['imac', 'server'])];
  const aOutWithReq = aOut.concat([out('changes-required', 'contract-request', ['server'])]);
  T.push(task('android-start', 'android', 'client-dev', [owner('brief')], aOutWithReq,
    `Batch 5 kickoff. Confirm the baseline, create android/main-batch5 from ${BASE}, seed the live ledger (docs/reports/main-batch5/ledger.md) from the tables in docs/batch5/requirements.md, then your first unit (the comment cluster: sections 1, 2, 3 and 15). ${UNIT} Publish client-progress, or client-candidate when every section is implemented and integrated.`, { max_cycles: 1 }));
  T.push(task('android-continue', 'android', 'client-dev', [req('source-ready', 'android', 'client-progress')], aOutWithReq,
    `Continue the shared-client units from your last client-progress commit. ${UNIT} Publish client-progress, or client-candidate when complete and integrated with the latest server-source and ios-source.`, { max_cycles: 12 }));
  T.push(task('android-incorporate-server', 'android', 'client-dev', [req('source-ready', 'server', 'server-source')], aOutWithReq,
    'The server published server-source (VALIDATED INPUTS). Fetch that exact commit, adapt the client to its contracts, and publish client-progress if you are still mid-units or a new client-candidate if your candidate stage was reached. If no client change is needed, republish your current commit under the same name and say "no change needed".', { max_cycles: 8 }));
  T.push(task('android-incorporate-ios', 'android', 'client-dev', [req('source-ready', 'imac', 'ios-source')], aOutWithReq,
    'The iMac published ios-source (findings, native contributions). Integrate its shared findings into shared code, then publish client-progress or client-candidate as appropriate; if nothing in the client must change, republish your current commit under the same name and say so.', { max_cycles: 8 }));
  T.push(task('android-address-review', 'android', 'client-dev', [req('changes-required', 'imac', 'client-review', { bind_to: 'client-candidate' })], aOutWithReq,
    'The iMac review asked for changes on your latest client-candidate. Address exactly those findings and publish a new client-candidate.', { max_cycles: 5 }));
  T.push(task('android-fix-release', 'android', 'client-dev', [req('changes-required', 'server', 'release-findings', { bind_to: 'combined-source' })], aOut,
    'Release findings on R (VALIDATED INPUTS). Fix only the findings assigned to the client and publish a new client-candidate; if none are yours, republish your current candidate unchanged and say so.', { max_cycles: 3 }));
  T.push(task('android-owner-observation', 'android', 'client-dev', [owner('android-observation')], aOutWithReq,
    'The owner reported an observation or performed a requested action (requested action text in VALIDATED INPUTS). Use it, continue the affected unit, and publish client-progress or client-candidate.', { max_cycles: 1 }));
  T.push(task('android-release', 'android', 'android-release', [req('source-ready', 'server', 'combined-source'), req('review-pass', 'server', 'deploy-verified', { bind_to: 'combined-source' }), owner('phones-available')],
    [out('installed', 'android-installed', ['server'])],
    'Build the Android app from EXACTLY the combined R and install it in place under the owner\'s standing phone terms (phones-available, VALIDATED INPUTS): check_go("android-build") before building and check_go("android-install") before installing; fresh preservation inspection first (account 30, drafts, pending work, which build is installed now); no uninstall or data clear. Publish installed "android-installed" with source = R and artifacts [{uri: "receipt://android/<R>/<apk>", sha256}], plus preservation evidence and observations per ledger ID. If the terms do not allow installing now, publish blocked with the exact owner action.', { allowed_side_effects: ['android-build', 'android-install'], max_cycles: 4 }));

  // ---------------- imac ----------------
  const iOut = [out('source-ready', 'ios-progress', ['android']), out('source-ready', 'ios-source', ['android', 'server'])];
  T.push(task('imac-start', 'imac', 'ios-dev', [owner('brief')], iOut,
    `Batch 5 kickoff. Confirm the baseline (the installed iPhone build is R3, archive 28445749…, read-only), create ios/main-batch5 from ${BASE}, then unit 1: the iOS-native share and link pieces (native share sheet, app URL schemes and LSApplicationQueriesSchemes, Associated Domains) and the iPhone feasibility of pinch zoom with the B4 native scroll hold. ${UNIT} Publish ios-source as soon as findings are solid (android needs them early), otherwise ios-progress.`, { max_cycles: 1 }));
  T.push(task('imac-continue', 'imac', 'ios-dev', [req('source-ready', 'imac', 'ios-progress')], iOut,
    `Continue your native/device units from your last ios-progress commit. ${UNIT} Publish ios-source when findings or native changes are ready for android and server review, otherwise ios-progress.`, { max_cycles: 10 }));
  T.push(task('imac-continue-after-source', 'imac', 'ios-dev', [req('source-ready', 'imac', 'ios-source')], iOut.concat([out('review-pass', 'ios-complete', ['server'])]),
    'You published ios-source (VALIDATED INPUTS). If native work remains, continue (ios-progress or a new ios-source). If that exact ios-source commit is your complete native contribution, publish review-pass satisfies "ios-complete" with source = that commit and nothing else.', { max_cycles: 8 }));
  T.push(task('imac-review-client', 'imac', 'review', [req('source-ready', 'android', 'client-candidate'), req('source-ready', 'imac', 'ios-source')],
    [out('review-pass', 'client-review', ['android', 'server']), out('changes-required', 'client-review', ['android']), out('source-ready', 'ios-progress', ['android'])],
    'Independently review the exact client-candidate commit in VALIDATED INPUTS against the brief, the ledger and your iPhone evidence (with your latest ios-source). Publish review-pass or changes-required, satisfies "client-review", source = the CLIENT commit, with precise scoped findings. If a native-only change of yours must come first, publish ios-progress instead and say why; the review runs again once your new ios-source exists.', { retry_safe: true, max_cycles: 8 }));
  T.push(task('imac-review-server', 'imac', 'review', [req('source-ready', 'server', 'server-source')],
    [out('review-pass', 'server-review', ['server']), out('changes-required', 'server-review', ['server'])],
    'Independently review the exact server-source commit in VALIDATED INPUTS (scoped backend and admin-portal changes and contracts; membership and no-leak rules). Publish review-pass or changes-required, satisfies "server-review", source = that server commit, with precise scoped findings.', { retry_safe: true, max_cycles: 8 }));
  T.push(task('imac-address-ios-review', 'imac', 'ios-dev', [req('changes-required', 'server', 'ios-review', { bind_to: 'ios-source' })], iOut,
    'The server review asked for changes on your latest ios-source. Address exactly those findings and publish a new ios-source.', { max_cycles: 5 }));
  T.push(task('imac-fix-release', 'imac', 'ios-dev', [req('changes-required', 'server', 'release-findings', { bind_to: 'combined-source' })], iOut,
    'Release findings on R (VALIDATED INPUTS). Fix only the findings assigned to native iOS and publish a new ios-source; if none are yours, republish your current ios-source unchanged and say so.', { max_cycles: 3 }));
  T.push(task('imac-owner-observation', 'imac', 'ios-dev', [owner('iphone-observation')], iOut,
    'The owner performed the requested iPhone gesture/observation (their report is the requested action text in VALIDATED INPUTS). Use it as owner-performed evidence, continue the affected unit, and publish ios-progress or ios-source.', { max_cycles: 1 }));
  T.push(task('ios-release', 'imac', 'ios-release', [req('source-ready', 'server', 'combined-source'), req('review-pass', 'server', 'deploy-verified', { bind_to: 'combined-source' }), owner('phones-available')],
    [out('installed', 'ios-installed', ['server'])],
    'Build the iOS app in Xcode from EXACTLY the combined R and install it in place under the owner\'s standing phone terms (phones-available, VALIDATED INPUTS): check_go("ios-build") before building and check_go("ios-install") before installing; fresh preservation inspection first (account 28, drafts, pending work, which build is installed now); no uninstall or data clear. Publish installed "ios-installed" with source = R and artifacts [{uri: "receipt://imac/<R>/<app>", sha256}], plus preservation evidence and observations per ledger ID. If the terms do not allow installing now, publish blocked with the exact owner action.', { allowed_side_effects: ['ios-build', 'ios-install'], max_cycles: 4 }));
  // Owner decision 5 (2026-10-17): development builds may be installed in place on the phones during android/imac development, review and fix tasks.
  const DEV = { android: ['android-build', 'android-install'], imac: ['ios-build', 'ios-install'] };
  for (const t of T) if (DEV[t.owner] && !t.allowed_side_effects.length) t.allowed_side_effects = DEV[t.owner].slice();
  return T;
}

function manifest() {
  const roleSha = Object.fromEntries(ROLES.map((r) => [r, sha(read(`docs/batch5/roles/${r}.md`))]));
  const header = `# ${BATCH}: Rora Main Refinement Batch 5 (batch brief)

Relay context: github.com/iamnaym0ri/rora-relay branch prep/main-b5, docs/batch5/ (read-only checkout on your machine; path in your role brief).
Baseline: R3 ${R3} (B4's delivered combined build). Branch from ${BASE}. Rora repository: ${REPO}.
Your standing rules are your role brief (this thread's developer instructions). Phone terms come only from the owner's "phones-available" request. The coordinator's directives and notes carry the owner's current guidance.
Below: the requirements (also the ledger seed), the Verse-lane coexistence rules, the baseline pins, and the owner's own words (verbatim; they win where the requirements differ).

`;
  const brief = `${header}\n${read('docs/batch5/requirements.md')}\n\n${read('docs/batch5/coexistence.md')}\n\n${read('docs/batch5/baseline.md')}\n\n${read('docs/batch5/owner-words.md')}`;
  fs.writeFileSync(path.join(__dirname, 'brief.md'), brief);
  const roleDef = {
    server: { worktree: 'rora', machine: 'rora-Server (Ubuntu WSL2)', may_post: ['source-ready', 'review-pass', 'changes-required', 'blocked', 'informational'], capabilities: ['server-dev', 'review', 'assemble', 'verify'],
      responsibility: 'backend contracts and corrections (reporting and admin portal, bug reports, share payloads and membership, link previews and deep links, library catalog, deactivate, attachments, refresh), independent review of iOS-native changes, combined assembly with the release proposal, deployment verification and final reconciliation' },
    android: { worktree: 'rora', machine: 'JOSH-LAPTOP (Windows)', may_post: ['source-ready', 'changes-required', 'installed', 'blocked', 'informational'], capabilities: ['client-dev', 'android-release'],
      responsibility: 'shared React/CSS client for both phones, Android-native share and App Links, the requirement ledger, and Android delivery' },
    imac: { worktree: 'rora', machine: 'Mortons-iMac (Xcode)', may_post: ['source-ready', 'review-pass', 'changes-required', 'installed', 'blocked', 'informational'], capabilities: ['ios-dev', 'review', 'ios-release'],
      responsibility: 'iOS-native share, app handoff and Universal Links, iPhone gesture/keyboard evidence, independent review of client candidates and backend publications, and iPhone delivery' },
  };
  for (const r of ROLES) roleDef[r].brief_sha256 = roleSha[r];
  const m = {
    batch_id: BATCH, revision: 1,
    approved_by: 'owner (registered by the owner from the B5 preparation package)',
    objectives: ['Implement all 17 sections of Rora Main Refinement Batch 5 (docs/batch5/requirements.md) plus the performance, release, preservation and coexistence rules, each agent within its role',
      'Independent review of the complete client candidate, the backend changes and the native changes; bounded correction loops',
      'One exact combined R assembled by the server, deployed or confirmed by the owner, verified, built and installed in place on both phones, with independent receipts and a final per-ID report'],
    acceptance_checks: ['Every B5 ID (docs/batch5/requirements.md) is implemented with evidence, or reported not done / unverified / blocked with the reason',
      'Reviews bind to exact commits: client-review on the final candidate, server-review and server-complete on the final server-source, ios-review and ios-complete on the final ios-source',
      'Both phones run the same combined R installed in place, with fresh preservation evidence and independent receipts bound to R',
      'No agent pushed main or deployed through the relay; production changes followed the owner-approved release proposal and Backend live confirmation; deploy-verified receipt exists for R',
      'No Verse-lane commit in any B5 source; every Verse-lane file touched and every contact is declared'],
    exclusions: ['Pushing main or any branch production deploys from; triggering any production deploy, environment change or production migration through the relay',
      'Uninstalling the app, clearing app data, forced logout or account switch on a phone; installing during active owner use',
      'Creating real messages, comments, shares, likes, joins, moderation reports, bug reports or notifications to test',
      'Editing another role\'s files (shared client = android; iOS native = imac; backend and admin portal = server); work outside the Batch 5 scope goes into your handoff as unresolved',
      'Using, merging or building from Verse-lane branches or worktrees; editing Verse-lane territory beyond what a B5 requirement needs, undeclared (docs/batch5/coexistence.md)',
      'Restarting shared agent daemons/app-servers or touching other checkouts and interactive sessions',
      'Replaying 0947aa67 or 20dcb1ce; disturbing Photo312/event1917, Video323/event1928 or closed recovery evidence'],
    roles: roleDef,
    sources: { 'server-source': 'server', 'server-progress': 'server', 'combined-source': 'server', 'client-progress': 'android', 'client-candidate': 'android', 'ios-source': 'imac', 'ios-progress': 'imac' },
    devices: {
      'android-phone': { machine: 'JOSH-LAPTOP', owner: 'android', preserve: 'account30 session, all legitimate drafts and pending work; upgrade in place; fresh inspection at install time' },
      iphone: { machine: 'Mortons-iMac', owner: 'imac', preserve: 'account28 session, all legitimate drafts and pending work (25 at B4 close); upgrade in place; fresh inspection at install time' },
    },
    production: { allowed: false, note: 'Production deployment is the owner\'s: the server publishes a release proposal with the combined R; the owner deploys (or grants the server\'s direct session to, outside the relay), or confirms nothing server-side changed, and confirms Backend live; the server then verifies the deployment read-only. No agent pushes main.' },
    budgets: { max_turns_per_role: 45, turn_timeout_minutes: 180, max_attempts: 2, max_cycles: 4, retry_backoff_seconds: [120, 600] },
    brief: { title: 'Rora Main Refinement Batch 5', sha256: sha(brief), text: brief },
    tasks: graph(),
    completion: { requires: [req('review-pass', 'server', 'batch-verified', { bind_to: 'combined-source' })] },
  };
  const errs = validateManifest(m);
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  const json = `${JSON.stringify(m, null, 1)}\n`;
  fs.writeFileSync(path.join(__dirname, `${BATCH}.json`), json);
  const items = pinboardItems();
  fs.writeFileSync(path.join(__dirname, 'pinboard-items.json'), `${JSON.stringify(items, null, 1)}\n`);
  console.log(`manifests/main-b5/${BATCH}.json ${Buffer.byteLength(json)} bytes sha256 ${sha(json)}; brief sha256 ${m.brief.sha256} (${Buffer.byteLength(brief)} bytes); ${m.tasks.length} tasks; validateManifest: ok`);
  console.log(`pinboard-items.json: ${items.length} items; owners ${JSON.stringify(items.reduce((a, i) => { const k = i.owners.join('+'); a[k] = (a[k] || 0) + 1; return a; }, {}))}`);
  for (const r of ROLES) console.log(`  ${r} role brief sha256 ${roleSha[r]}`);
}

const cmd = process.argv[2];
if (cmd === 'roles') roles();
else if (cmd === 'manifest') manifest();
else { console.error('usage: build.js roles | manifest'); process.exit(2); }
