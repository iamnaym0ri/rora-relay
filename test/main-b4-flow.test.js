'use strict';
// Focused check of the MAIN-B4 manifest's dependency/revision predicates against the real gate evaluator
// (src/lib/gates.js). Pure functions and synthetic messages only: no board, runner or Codex.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { validateManifest, evaluateTasks, evaluateCompletion, pendingOwnerGates } = require('../src/lib/gates');

const m = require(path.join(__dirname, '..', 'manifests', 'main-b4', 'MAIN-B4.json'));
const REPO = 'github.com/iamnaym0ri/rora';
const c = (n) => n.repeat(40).slice(0, 40);
let seq = 0; let msgs = [];
const post = (sender, type, satisfies, commit, extra) => { const x = Object.assign({ id: `m${++seq}`, seq, batch_id: 'MAIN-B4', manifest_rev: 1, sender, type, satisfies, source: commit ? { repo: REPO, commit } : null, artifacts: [] }, extra || {}); msgs.push(x); return x; };
const eligible = (role) => evaluateTasks(m, msgs, role).filter((e) => e.eligible).map((e) => e.task.id).sort();
const keyOf = (id) => { const e = evaluateTasks(m, msgs).find((x) => x.task.id === id); return e && e.eligible ? e.key : null; };
const reset = () => { seq = 0; msgs = []; };

test('manifest validates and every role brief hash is pinned', () => {
  assert.deepStrictEqual(validateManifest(m), []);
  for (const r of ['server', 'android', 'imac']) assert.match(m.roles[r].brief_sha256, /^[0-9a-f]{64}$/);
});

test('nothing runs before the owner kickoff; kickoff starts all three in parallel', () => {
  reset();
  assert.deepStrictEqual(evaluateTasks(m, msgs).filter((e) => e.eligible), []);
  post('owner', 'request', 'brief');
  assert.deepStrictEqual(eligible(), ['android-start', 'imac-start', 'server-start']);
  // a second kickoff request has the same semantic key: no second start turn
  const k = keyOf('server-start'); post('owner', 'request', 'brief'); assert.strictEqual(keyOf('server-start'), k);
});

test('progress publications chain each role on new commits only', () => {
  reset(); post('owner', 'request', 'brief');
  post('android', 'source-ready', 'client-progress', c('a'));
  const k1 = keyOf('android-continue'); assert.ok(k1);
  post('android', 'source-ready', 'client-progress', c('a')); // same commit republished
  assert.strictEqual(keyOf('android-continue'), k1, 'same commit => same key => no extra turn');
  post('android', 'source-ready', 'client-progress', c('b'));
  assert.notStrictEqual(keyOf('android-continue'), k1, 'new commit => next unit');
});

test('server-source wakes android (adapt), imac (review) and the server (continue or declare complete)', () => {
  reset(); post('owner', 'request', 'brief');
  post('server', 'source-ready', 'server-source', c('5'));
  for (const id of ['android-incorporate-server', 'imac-review-server', 'server-continue-after-source']) assert.ok(keyOf(id), id);
  post('imac', 'source-ready', 'ios-source', c('9'));
  for (const id of ['android-incorporate-ios', 'server-review-ios', 'imac-continue-after-source']) assert.ok(keyOf(id), id);
  assert.strictEqual(keyOf('imac-review-client'), null, 'no client candidate yet');
});

function reviewedSet() {
  reset(); post('owner', 'request', 'brief');
  post('server', 'source-ready', 'server-source', c('5'));
  post('imac', 'source-ready', 'ios-source', c('9'));
  post('android', 'source-ready', 'client-candidate', c('c'));
}

test('client review loop: changes-required -> fix -> re-review of the new commit only', () => {
  reviewedSet();
  const r1 = keyOf('imac-review-client'); assert.ok(r1);
  post('imac', 'changes-required', 'client-review', c('c'));
  assert.ok(keyOf('android-address-review'));
  assert.ok(!eligible('server').includes('server-assemble'));
  post('android', 'source-ready', 'client-candidate', c('d'));
  assert.strictEqual(keyOf('android-address-review'), null, 'old findings are stale for the new commit');
  assert.notStrictEqual(keyOf('imac-review-client'), r1, 'new candidate => new review');
  post('imac', 'review-pass', 'client-review', c('c')); // a late pass of the OLD commit must not count
  assert.ok(!eligible('server').includes('server-assemble'));
});

function allReviewed() {
  reviewedSet();
  post('imac', 'review-pass', 'client-review', c('c'));
  post('imac', 'review-pass', 'server-review', c('5'));
  post('server', 'review-pass', 'server-complete', c('5'));
  post('server', 'review-pass', 'ios-review', c('9'));
  post('imac', 'review-pass', 'ios-complete', c('9'));
}

test('assembly needs all five reviewed/declared inputs and a candidate newer than the latest server and ios sources', () => {
  allReviewed();
  assert.ok(eligible('server').includes('server-assemble'));
  // a later backend publication invalidates server-review/server-complete and requires the client to acknowledge it
  post('server', 'source-ready', 'server-source', c('6'));
  assert.ok(!eligible('server').includes('server-assemble'));
  post('imac', 'review-pass', 'server-review', c('6'));
  post('server', 'review-pass', 'server-complete', c('6'));
  assert.ok(!eligible('server').includes('server-assemble'), 'client candidate predates server-source 6');
  const rk = keyOf('imac-review-client');
  post('android', 'source-ready', 'client-candidate', c('c')); // "no change needed": same commit republished
  assert.ok(eligible('server').includes('server-assemble'), 'same-commit republish keeps the existing client review');
  assert.strictEqual(keyOf('imac-review-client'), rk, 'no extra client review for an unchanged commit');
});

test('a native follow-up re-triggers the client review even when the candidate commit is unchanged', () => {
  allReviewed();
  const rk = keyOf('imac-review-client');
  post('imac', 'source-ready', 'ios-source', c('8'));
  assert.notStrictEqual(keyOf('imac-review-client'), rk);
  assert.ok(!eligible('server').includes('server-assemble'));
});

test('release chain: combined R -> owner Backend live -> deploy verified -> phones (with standing terms) -> final reconciliation -> completion', () => {
  allReviewed();
  post('server', 'source-ready', 'combined-source', c('e'));
  const gates = pendingOwnerGates(m, msgs);
  assert.deepStrictEqual(gates.map((g) => [g.satisfies, g.commit]), [['backend-live', c('e')]]);
  assert.ok(!eligible('server').includes('server-verify-deploy'));
  post('owner', 'request', 'backend-live', c('e'));
  assert.ok(eligible('server').includes('server-verify-deploy'));
  assert.deepStrictEqual(eligible('android').filter((x) => x === 'android-release'), []);
  post('server', 'review-pass', 'deploy-verified', c('e'));
  assert.deepStrictEqual(eligible('android').filter((x) => x === 'android-release'), [], 'no standing phone terms yet');
  post('owner', 'request', 'phones-available');
  assert.ok(eligible('android').includes('android-release'));
  assert.ok(eligible('imac').includes('ios-release'));
  post('android', 'installed', 'android-installed', c('e'), { artifacts: [{ uri: 'receipt://android/x/app.apk', sha256: 'a'.repeat(64) }] });
  assert.ok(!eligible('server').includes('server-verify'));
  post('imac', 'installed', 'ios-installed', c('e'), { artifacts: [{ uri: 'receipt://imac/x/app.ipa', sha256: 'b'.repeat(64) }] });
  assert.ok(eligible('server').includes('server-verify'));
  assert.strictEqual(evaluateCompletion(m, msgs).ok, false);
  post('server', 'review-pass', 'batch-verified', c('e'));
  assert.strictEqual(evaluateCompletion(m, msgs).ok, true);
});

test('late fix: release findings wake each owner, a new R invalidates the old receipts and Backend live', () => {
  allReviewed();
  post('server', 'source-ready', 'combined-source', c('e'));
  post('owner', 'request', 'backend-live', c('e'));
  post('server', 'review-pass', 'deploy-verified', c('e'));
  post('owner', 'request', 'phones-available');
  post('server', 'changes-required', 'release-findings', c('e'));
  for (const id of ['android-fix-release', 'server-fix-release', 'imac-fix-release']) assert.ok(keyOf(id), id);
  post('server', 'source-ready', 'combined-source', c('f'));
  assert.ok(!eligible('android').includes('android-release'), 'new R needs its own Backend live and deploy verification');
  assert.deepStrictEqual(pendingOwnerGates(m, msgs).map((g) => g.commit), [c('f')]);
  post('android', 'installed', 'android-installed', c('e'), { artifacts: [{ uri: 'receipt://android/x/app.apk', sha256: 'a'.repeat(64) }] });
  post('imac', 'installed', 'ios-installed', c('e'), { artifacts: [{ uri: 'receipt://imac/x/app.ipa', sha256: 'b'.repeat(64) }] });
  assert.ok(!eligible('server').includes('server-verify'), 'receipts for the old R do not count');
});

test('contract requests reach the server bound to its current publication; owner observations wake once', () => {
  reset(); post('owner', 'request', 'brief');
  post('server', 'source-ready', 'server-source', c('5'));
  post('android', 'changes-required', 'contract-request', c('5'));
  assert.ok(keyOf('server-contract-request'));
  post('server', 'source-ready', 'server-source', c('6'));
  assert.strictEqual(keyOf('server-contract-request'), null, 'answered by the new server-source');
  post('owner', 'request', 'iphone-observation');
  const k = keyOf('imac-owner-observation'); assert.ok(k);
  post('owner', 'request', 'iphone-observation');
  assert.strictEqual(keyOf('imac-owner-observation'), k, 'a second observation request has the same key (one wake per batch)');
});

test('informational messages and non-owner requests never gate work', () => {
  reset();
  post('server', 'informational', null, null);
  post('android', 'request', 'brief'); // not from the owner
  assert.deepStrictEqual(evaluateTasks(m, msgs).filter((e) => e.eligible), []);
});
