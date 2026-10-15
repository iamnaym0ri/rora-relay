'use strict';
process.removeAllListeners('warning');
const test = require('node:test');
const assert = require('node:assert');
const { evaluateTasks, evaluateCompletion, validateManifest } = require('../src/lib/gates');
const { validateMessage } = require('../src/lib/contract');

const C1 = '1'.repeat(40), C2 = '2'.repeat(40);
const m = {
  batch_id: 'B4', revision: 3, objectives: ['x'], acceptance_checks: ['x'], exclusions: ['x'],
  roles: {
    android: { worktree: 'rora', may_post: ['source-ready', 'build-ready', 'installed', 'blocked', 'informational'], capabilities: ['implement', 'android-build'] },
    imac: { worktree: 'rora', may_post: ['review-pass', 'changes-required', 'build-ready', 'installed', 'blocked', 'informational'], capabilities: ['review', 'ios-build'] },
    server: { worktree: 'rora', may_post: ['source-ready', 'review-pass', 'blocked', 'informational'], capabilities: ['assemble', 'reconcile'] },
  },
  sources: { 'client-source': 'android', 'combined-source': 'server' },
  production: { allowed: false },
  budgets: { max_turns_per_role: 5, turn_timeout_minutes: 60, max_attempts: 2, max_cycles: 3 },
  tasks: [
    { id: 'review', owner: 'imac', capability: 'review', instructions: 'r', requires: [{ type: 'source-ready', from: 'android', satisfies: 'client-source' }], produces: [{ type: 'review-pass', satisfies: 'client-review' }, { type: 'changes-required', satisfies: 'client-review' }] },
    { id: 'fix', owner: 'android', capability: 'implement', instructions: 'f', requires: [{ type: 'changes-required', from: 'imac', satisfies: 'client-review', bind_to: 'client-source' }], produces: [{ type: 'source-ready', satisfies: 'client-source' }] },
    { id: 'assemble', owner: 'server', capability: 'assemble', instructions: 'a', requires: [{ type: 'review-pass', from: 'imac', satisfies: 'client-review', bind_to: 'client-source' }], produces: [{ type: 'source-ready', satisfies: 'combined-source' }] },
  ],
  completion: { requires: [{ type: 'source-ready', from: 'server', satisfies: 'combined-source' }] },
};
let seq = 0;
const msg = (sender, type, satisfies, commit, extra) => Object.assign({ seq: ++seq, id: `m${seq}`, batch_id: 'B4', manifest_rev: 3, sender, type, satisfies, source: commit ? { repo: 'github.com/o/rora', commit } : null, artifacts: [] }, extra);
const elig = (msgs, role) => Object.fromEntries(evaluateTasks(m, msgs, role).map((e) => [e.task.id, e]));

test('manifest validates', () => assert.deepStrictEqual(validateManifest(m), []));
test('source-ready triggers review only', () => {
  const ms = [msg('android', 'source-ready', 'client-source', C1)];
  assert.ok(elig(ms, 'imac').review.eligible);
  assert.ok(!elig(ms, 'server').assemble.eligible);
});
test('matching review-pass triggers assemble', () => {
  const ms = [msg('android', 'source-ready', 'client-source', C1), msg('imac', 'review-pass', 'client-review', C1)];
  assert.ok(elig(ms, 'server').assemble.eligible);
});
test('new source invalidates an old PASS (stale review)', () => {
  const ms = [msg('android', 'source-ready', 'client-source', C1), msg('imac', 'review-pass', 'client-review', C1), msg('android', 'source-ready', 'client-source', C2)];
  const e = elig(ms, 'server').assemble; assert.ok(!e.eligible); assert.match(e.missing[0], /awaiting review-pass/);
  assert.ok(elig(ms, 'imac').review.eligible);
});
test('later changes-required on the same commit overrides an earlier PASS', () => {
  const ms = [msg('android', 'source-ready', 'client-source', C1), msg('imac', 'review-pass', 'client-review', C1), msg('imac', 'changes-required', 'client-review', C1)];
  assert.ok(!elig(ms, 'server').assemble.eligible); assert.ok(elig(ms, 'android').fix.eligible);
});
test('changes-required becomes stale once android publishes new source', () => {
  const ms = [msg('android', 'source-ready', 'client-source', C1), msg('imac', 'changes-required', 'client-review', C1), msg('android', 'source-ready', 'client-source', C2)];
  assert.ok(!elig(ms, 'android').fix.eligible);
});
test('unauthorized sender cannot satisfy a dependency', () => {
  const ms = [msg('server', 'source-ready', 'client-source', C1)];
  assert.ok(!elig(ms, 'imac').review.eligible);
  const ms2 = [msg('android', 'source-ready', 'client-source', C1), msg('server', 'review-pass', 'client-review', C1)];
  assert.ok(!elig(ms2, 'server').assemble.eligible);
});
test('wrong batch / old manifest revision messages are ignored', () => {
  assert.ok(!elig([msg('android', 'source-ready', 'client-source', C1, { batch_id: 'B3' })], 'imac').review.eligible);
  assert.ok(!elig([msg('android', 'source-ready', 'client-source', C1, { manifest_rev: 2 })], 'imac').review.eligible);
});
test('informational never satisfies anything', () => {
  assert.ok(!elig([msg('android', 'informational', 'client-source', C1)], 'imac').review.eligible);
});
test('semantic key: re-announcing the same commit gives the same key; new commit a new key', () => {
  const a = elig([msg('android', 'source-ready', 'client-source', C1)], 'imac').review.key;
  const b = elig([msg('android', 'source-ready', 'client-source', C1), msg('android', 'source-ready', 'client-source', C1)], 'imac').review.key;
  const c = elig([msg('android', 'source-ready', 'client-source', C2)], 'imac').review.key;
  assert.strictEqual(a, b); assert.notStrictEqual(a, c);
});
test('completion', () => assert.ok(evaluateCompletion(m, [msg('server', 'source-ready', 'combined-source', C2)]).ok));
test('manifest refuses production permission and informational triggers', () => {
  const bad = JSON.parse(JSON.stringify(m)); bad.production.allowed = true; bad.tasks[0].requires = [{ type: 'informational', from: 'android', satisfies: 'x' }];
  const errs = validateManifest(bad);
  assert.ok(errs.some((e) => /production/.test(e))); assert.ok(errs.some((e) => /cannot gate/.test(e)));
});
test('message contract: artifacts must be retrievable + hashed', () => {
  const base = { id: '0e6f5b2e-6a8f-4b0c-9a51-2f7a1d1c0b11', schema: 1, batch_id: 'B4', manifest_rev: 3, type: 'build-ready', recipients: ['server'], satisfies: 'android-build', dedup_key: 'k-1' };
  assert.ok(!validateMessage(Object.assign({}, base, { artifacts: [{ uri: '/Users/x/app.apk', sha256: 'a'.repeat(64) }] })).ok);
  assert.ok(!validateMessage(Object.assign({}, base, { artifacts: [{ uri: 'https://x/app.apk', sha256: 'nothex' }] })).ok);
  assert.ok(validateMessage(Object.assign({}, base, { artifacts: [{ uri: 'https://github.com/o/rora/releases/download/b4/app.apk', sha256: 'a'.repeat(64) }] })).ok);
});
test('newer_than: assembly waits for a client commit published after the latest server source', () => {
  const mm = JSON.parse(JSON.stringify(m));
  mm.sources['server-source'] = 'server'; mm.roles.server.may_post.push('source-ready');
  mm.tasks[2].requires = [{ type: 'review-pass', from: 'imac', satisfies: 'client-review', bind_to: 'client-source', newer_than: ['server-source'] }];
  assert.deepStrictEqual(validateManifest(mm), []);
  const base = [msg('android', 'source-ready', 'client-source', C1), msg('imac', 'review-pass', 'client-review', C1), msg('server', 'source-ready', 'server-source', '3'.repeat(40))];
  assert.ok(!Object.fromEntries(evaluateTasks(mm, base, 'server').map((e) => [e.task.id, e])).assemble.eligible);
  const after = base.concat([msg('android', 'source-ready', 'client-source', C2), msg('imac', 'review-pass', 'client-review', C2)]);
  assert.ok(Object.fromEntries(evaluateTasks(mm, after, 'server').map((e) => [e.task.id, e])).assemble.eligible);
});
