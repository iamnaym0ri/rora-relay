'use strict';
// Focused checks for owner attention: one alert per new blocker / pending owner gate / completed batch (dedup, minimal
// detail, dashboard link, retry of failed deliveries); runner-side retry of undelivered blockers and statuses; owner retry
// of a blocked execution. In-process board on loopback with a fake webhook; no network, no Codex.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDb, createBoard } = require('../src/board');
const { Runner } = require('../src/runner');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const c40 = (ch) => ch.repeat(40);

async function startBoard(opts) {
  const db = openDb(':memory:');
  const tok = {};
  for (const r of ['server', 'android', 'imac', 'admin']) { tok[r] = `t-${r}-${crypto.randomBytes(8).toString('hex')}`; db.prepare('INSERT INTO identities(role,token_hash,created_at) VALUES (?,?,?)').run(r, sha(tok[r]), new Date().toISOString()); }
  const sent = []; let failNext = 0;
  const fakeFetch = async (url, init) => { if (failNext > 0) { failNext--; throw new Error('webhook down'); } sent.push({ url, body: init.body, headers: init.headers }); return { ok: true, status: 200 }; };
  const board = createBoard({ db, webhook: 'https://hook.example/topic', notify: Object.assign({ fetch: fakeFetch, dashboardUrl: 'http://100.101.215.2:7311/' }, opts || {}) });
  const srv = http.createServer((q, s) => board.handle(q, s)); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const req = async (who, method, p, body) => { const r = await fetch(base + p, { method, headers: { authorization: `Bearer ${tok[who]}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const settle = () => new Promise((r) => setTimeout(r, 30));
  return { db, board, req, sent, settle, failOnce: (n = 1) => { failNext = n; }, close: () => srv.close() };
}

const manifest = {
  batch_id: 'T-B4', revision: 1, objectives: ['x'], acceptance_checks: ['x'], exclusions: ['x'],
  roles: { server: { worktree: 'rora', may_post: ['source-ready', 'review-pass', 'blocked', 'informational'], capabilities: ['assemble', 'verify'] },
    android: { worktree: 'rora', may_post: ['installed', 'blocked'], capabilities: ['android-release'] } },
  sources: { 'combined-source': 'server' }, production: { allowed: false },
  budgets: { max_turns_per_role: 5, turn_timeout_minutes: 30, max_attempts: 1, max_cycles: 2 },
  tasks: [
    { id: 'assemble', owner: 'server', capability: 'assemble', requires: [{ type: 'request', from: 'owner', satisfies: 'brief' }], produces: [{ type: 'source-ready', satisfies: 'combined-source' }], instructions: 'x' },
    { id: 'release', owner: 'android', capability: 'android-release', requires: [{ type: 'source-ready', from: 'server', satisfies: 'combined-source' }, { type: 'request', from: 'owner', satisfies: 'backend-live', bind_to: 'combined-source' }], produces: [{ type: 'installed', satisfies: 'android-installed' }], instructions: 'x' },
  ],
  completion: { requires: [{ type: 'review-pass', from: 'server', satisfies: 'batch-verified', bind_to: 'combined-source' }] },
};
const msg = (f) => Object.assign({ id: crypto.randomUUID(), schema: 1, batch_id: 'T-B4', manifest_rev: 1, recipients: ['android'], dedup_key: crypto.randomUUID(), body: 'x' }, f);

test('one alert per new blocker, minimal detail with a task reference and the dashboard link; re-raise after resolve alerts again', async () => {
  const b = await startBoard();
  try {
    assert.strictEqual((await b.req('admin', 'POST', '/v1/admin/manifest', manifest)).status, 200);
    const bl = { key: 'nohandoff:exec-1', batch_id: 'T-B4', text: 'release: the Codex turn finished but SECRET-ish detail here', required_action: 'do the thing' };
    await b.req('android', 'POST', '/v1/blockers', bl); await b.req('android', 'POST', '/v1/blockers', bl); await b.settle();
    assert.strictEqual(b.sent.length, 1, 'duplicate unresolved blocker => no second alert');
    assert.match(b.sent[0].body, /T-B4: action needed, blocker #\d+ \(android, task release, nohandoff\)/);
    assert.doesNotMatch(b.sent[0].body, /SECRET-ish|do the thing/, 'minimal detail carries no task text');
    assert.match(b.sent[0].body, /Open the dashboard: http:\/\/100\.101\.215\.2:7311\//);
    assert.strictEqual(b.sent[0].headers.Click, 'http://100.101.215.2:7311/');
    assert.ok(b.db.prepare('SELECT notified_at FROM blockers').get().notified_at);
    const id = b.db.prepare('SELECT id FROM blockers').get().id;
    await b.req('admin', 'POST', `/v1/admin/blockers/${id}/resolve`, {});
    await new Promise((r) => setTimeout(r, 5)); // a re-raise gets a new created_at
    await b.req('android', 'POST', '/v1/blockers', bl); await b.settle();
    assert.strictEqual(b.sent.length, 2, 're-raised after resolution => new alert');
  } finally { b.close(); }
});

test('one alert per pending owner gate per commit, and one when the batch completes', async () => {
  const b = await startBoard();
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    const src = (commit) => ({ type: 'source-ready', satisfies: 'combined-source', source: { repo: 'github.com/x/rora', commit } });
    await b.req('server', 'POST', '/v1/messages', msg(src(c40('a')))); await b.settle();
    assert.deepStrictEqual(b.sent.map((x) => x.body.split('\n')[0]), ['T-B4: owner decision needed, backend-live for aaaaaaaaaaaa']);
    await b.req('server', 'POST', '/v1/messages', msg(src(c40('a')))); await b.settle();
    assert.strictEqual(b.sent.length, 1, 'same commit republished => no second alert');
    await b.req('admin', 'POST', '/v1/messages', msg({ type: 'request', satisfies: 'backend-live', source: { repo: 'github.com/x/rora', commit: c40('a') } }));
    await b.req('server', 'POST', '/v1/messages', msg(src(c40('b')))); await b.settle();
    assert.strictEqual(b.sent.length, 2, 'a new combined commit needs a new decision');
    await b.req('server', 'POST', '/v1/messages', msg({ type: 'review-pass', satisfies: 'batch-verified', source: { repo: 'github.com/x/rora', commit: c40('b') } })); await b.settle();
    assert.match(b.sent[2].body, /^T-B4: batch complete \(revision 1\)/);
    assert.match(b.sent[2].headers.Title, /^rora-relay delivered T-B4$/);
    assert.strictEqual(b.db.prepare("SELECT COUNT(*) n FROM notifications WHERE kind='delivered'").get().n, 1);
  } finally { b.close(); }
});

test('a failed webhook delivery is kept and retried once the webhook recovers; full detail is opt-in', async () => {
  const b = await startBoard({ detail: 'full' });
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    b.failOnce();
    await b.req('server', 'POST', '/v1/blockers', { key: 'timeout:exec-9', batch_id: 'T-B4', text: 'assemble exceeded its budget', required_action: 'check it' }); await b.settle();
    assert.strictEqual(b.sent.length, 0);
    assert.match(b.db.prepare('SELECT last_error FROM notifications').get().last_error, /webhook down/);
    await b.board.retryNotifications(); await b.board.retryNotifications();
    assert.strictEqual(b.sent.length, 1, 'retried exactly once after recovery');
    assert.match(b.sent[0].body, /assemble exceeded its budget\nAction: check it/);
  } finally { b.close(); }
});

test('no webhook configured => nothing recorded or sent (dashboard only, as today)', async () => {
  const db = openDb(':memory:'); const board = createBoard({ db });
  assert.strictEqual(typeof board.retryNotifications, 'function');
  await board.retryNotifications();
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM notifications').get().n, 0);
});

function runnerWith(fakeBoard) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-attn-'));
  const r = new Runner({ role: 'android', state_dir: dir, board_url: 'http://127.0.0.1:1', token: 'x' });
  r.openState(); r.board = fakeBoard; return r;
}

test('runner keeps undelivered blockers and statuses and delivers them once the board is back (latest status wins)', async () => {
  let up = false; const got = { blockers: [], statuses: [] };
  const fb = { blocker: async (b) => { if (!up) throw new Error('board down'); got.blockers.push(b); }, taskStatus: async (s) => { if (!up) throw new Error('board down'); got.statuses.push(s); }, req: async () => ({}) };
  const r = runnerWith(fb);
  await r.blocker('nohandoff:e1', 'B', 'task: no handoff', 'act');
  await r.report('B', 'task', 'running', 'e1', 'turn 1');
  await r.report('B', 'task', 'blocked', 'e1', 'no valid handoff published');
  assert.deepStrictEqual(Object.keys(r.kv('pending_blockers')), ['nohandoff:e1']);
  assert.strictEqual(r.kv('pending_status')['status:B:task'].state, 'blocked');
  await r.flushPending(); assert.strictEqual(got.blockers.length, 0, 'still down: kept');
  up = true; await r.flushPending(); await r.flushPending();
  assert.deepStrictEqual(got.blockers.map((b) => b.key), ['nohandoff:e1']);
  assert.deepStrictEqual(got.statuses.map((s) => s.state), ['blocked'], 'only the latest status per task, delivered once');
  assert.deepStrictEqual(r.kv('pending_blockers'), {}); assert.deepStrictEqual(r.kv('pending_status'), {});
  await r.report('B', 'task', 'blocked', 'e1', 'no valid handoff published');
  assert.strictEqual(got.statuses.length, 1, 'delivered status is remembered: no repeat');
});

test('owner retry reschedules only a blocked execution, with the same semantic key', async () => {
  const calls = []; const fb = { blocker: async () => {}, taskStatus: async () => {}, req: async (m, p, b) => { calls.push([p, b]); return {}; } };
  const r = runnerWith(fb);
  const ins = (id, state) => r.db.prepare('INSERT INTO executions(id,batch_id,manifest_rev,task_id,key,state,attempt,created_at,ended_at,detail) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, 'B', 1, 'release', `release:${id}`, state, 1, new Date().toISOString(), new Date().toISOString(), 'turn ended without publishing a valid handoff');
  ins('e-blocked', 'blocked'); ins('e-done', 'completed');
  r.controls = { retry: { execution_id: 'e-blocked' } }; await r.applyOwnerActions();
  const e = r.exec('e-blocked');
  assert.strictEqual(e.state, 'scheduled'); assert.strictEqual(e.key, 'release:e-blocked'); assert.strictEqual(e.ended_at, null);
  assert.match(e.detail, /^owner retry after: turn ended without/);
  assert.deepStrictEqual(calls.at(-1), ['/v1/runner/retry-done', { execution_id: 'e-blocked', ok: true, note: 'rescheduled' }]);
  r.controls = { retry: { execution_id: 'e-done' } }; await r.applyOwnerActions();
  assert.strictEqual(r.exec('e-done').state, 'completed', 'a completed execution is never re-run');
  assert.strictEqual(calls.at(-1)[1].ok, false);
});

test('board: admin retry sets the control for that role only; the runner acknowledgement clears it', async () => {
  const b = await startBoard();
  try {
    assert.strictEqual((await b.req('android', 'POST', '/v1/admin/retry', { role: 'android', execution_id: 'e1' })).status, 403, 'agents cannot use owner controls');
    assert.strictEqual((await b.req('admin', 'POST', '/v1/admin/retry', { role: 'android', execution_id: 'e1' })).status, 200);
    const inbox = async (who) => (await b.req(who, 'GET', '/v1/inbox?after=0&wait=0')).body.controls.retry;
    assert.deepStrictEqual((await inbox('android')).execution_id, 'e1');
    assert.strictEqual(await inbox('imac'), null);
    await b.req('android', 'POST', '/v1/runner/retry-done', { execution_id: 'e1', ok: true, note: 'rescheduled' });
    assert.strictEqual(await inbox('android'), null);
  } finally { b.close(); }
});
