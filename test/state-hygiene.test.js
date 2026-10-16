'use strict';
// State hygiene: the dashboard must not show work that is not happening, or ask the owner about situations that are over.
//  - runner: an execution left "running" by a restart is settled even when the board was unreachable at startup
//    (previously it stayed "running" with no turn and held every queued task); later work is never touched;
//  - runner: a turn that ended without a handled completion event is finished by the liveness check, and the
//    heartbeat says when Codex last confirmed the turn;
//  - board: blockers made irrelevant by the development state are resolved automatically (with a reason, audited,
//    no longer open for the notifier); uncertain ones stay open; a late re-delivery does not alarm again.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDb, createBoard } = require('../src/board');
const { Runner } = require('../src/runner');
const { runnerView } = require('../src/dashboard-model');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const manifest = {
  batch_id: 'T-H', revision: 1, objectives: ['x'], acceptance_checks: ['x'], exclusions: ['x'],
  roles: { server: { worktree: 'rora', may_post: ['source-ready', 'review-pass', 'blocked', 'informational'], capabilities: ['assemble', 'verify'] },
    android: { worktree: 'rora', may_post: ['installed', 'blocked'], capabilities: ['android-release'] } },
  sources: { 'combined-source': 'server' }, production: { allowed: false },
  budgets: { max_turns_per_role: 5, turn_timeout_minutes: 30, max_attempts: 1, max_cycles: 2 },
  tasks: [
    { id: 'assemble', owner: 'server', capability: 'assemble', requires: [{ type: 'request', from: 'owner', satisfies: 'brief' }], produces: [{ type: 'source-ready', satisfies: 'combined-source' }], instructions: 'x' },
    { id: 'release', owner: 'android', capability: 'android-release', allowed_side_effects: ['android-build', 'android-install'], requires: [{ type: 'source-ready', from: 'server', satisfies: 'combined-source' }], produces: [{ type: 'installed', satisfies: 'android-installed' }], instructions: 'x' },
  ],
  completion: { requires: [{ type: 'review-pass', from: 'server', satisfies: 'batch-verified', bind_to: 'combined-source' }] },
};

// ---------------- runner ----------------
function rig() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-hyg-'));
  const r = new Runner({ role: 'android', state_dir: dir, board_url: 'http://127.0.0.1:1', _token: 'x' });
  r.openState();
  const board = { up: false, blockers: [], statuses: [],
    manifest: async () => { if (!board.up) throw new Error('fetch failed'); return { manifest }; },
    blocker: async (b) => { if (!board.up) throw new Error('fetch failed'); board.blockers.push(b); },
    taskStatus: async (s) => { if (!board.up) throw new Error('fetch failed'); board.statuses.push(s); },
    heartbeat: async (st) => { board.lastHeartbeat = st; return {}; },
    req: async () => ({ messages: [] }) };
  r.board = board;
  const turns = {}; const interrupted = [];
  r.codex = { resumeThread: async () => ({}), findExecutionTurn: async (t, a) => turns[a] ?? null, interrupt: async (t, id) => { interrupted.push(id); } };
  const add = (id, state, extra) => r.db.prepare('INSERT INTO executions(id,batch_id,manifest_rev,task_id,key,state,attempt,attempt_id,thread_id,turn_id,started_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, 'T-H', 1, 'release', `release:${id}`, state, 1, `${id}.a1`, 'th1', `tu-${id}`, (extra && extra.started_at) || new Date().toISOString(), new Date().toISOString());
  return { r, board, turns, interrupted, add };
}

test('runner: an execution left running by a restart is settled once the board is back, not left "running" forever', async () => {
  const g = rig();
  g.add('e1', 'running');
  g.turns['e1.a1'] = { id: 'tu-e1', status: 'inProgress', items: [] };
  g.r.serverIsFresh = true; // the app-server that ran it died with the previous runner (laptop reboot)
  g.r.reconcilePending = null;
  await g.r.reconcile();
  assert.strictEqual(g.r.exec('e1').state, 'running', 'board down: cannot finish yet');
  assert.deepStrictEqual([...g.r.reconcilePending], ['e1'], 'kept for retry instead of being forgotten');

  // A later execution on this fresh connection must never be treated as left over (it would be interrupted).
  g.add('e2', 'running'); g.turns['e2.a1'] = { id: 'tu-e2', status: 'inProgress', items: [] };
  g.board.up = true;
  await g.r.reconcile();
  const e1 = g.r.exec('e1');
  assert.ok(['blocked', 'retry_wait'].includes(e1.state), `settled (got ${e1.state})`);
  assert.strictEqual(g.r.exec('e2').state, 'running', 'later work untouched');
  assert.deepStrictEqual(g.interrupted, ['tu-e1', 'tu-e1'], 'only the left-over turn was interrupted');
  assert.strictEqual(g.r.reconcilePending.size, 0);
});

test('runner: the liveness check finishes a turn whose completion event was missed, and confirms live ones in the heartbeat', async () => {
  const g = rig(); g.board.up = true;
  g.add('e3', 'running');
  g.turns['e3.a1'] = { id: 'tu-e3', status: 'inProgress', items: [] };
  await g.r.checkActiveTurn();
  await g.r.heartbeat(true);
  assert.strictEqual(g.r.exec('e3').state, 'running');
  assert.ok(Date.parse(g.board.lastHeartbeat.active.confirmed_at) > Date.now() - 5000, 'confirmed_at reported');

  g.turns['e3.a1'] = { id: 'tu-e3', status: 'failed', error: { message: 'usage limit' }, items: [] };
  g.r.lastTurnCheck = 0;
  await g.r.checkActiveTurn();
  assert.notStrictEqual(g.r.exec('e3').state, 'running', 'no longer claimed as working');
  assert.strictEqual(g.r.activeExec(), undefined);

  // Codex unreachable is "unknown", never "ended".
  g.add('e4', 'running'); g.r.codex.findExecutionTurn = async () => { throw new Error('ws closed'); }; g.r.lastTurnCheck = 0;
  await g.r.checkActiveTurn();
  assert.strictEqual(g.r.exec('e4').state, 'running');
});

test('dashboard: "Working" without a recent Codex confirmation is labelled as such; older runners are unchanged', () => {
  const clock = Date.parse('2026-10-16T20:00:00Z');
  const snap = (active) => ({ runners: [{ role: 'android', last_contact: new Date(clock - 5000).toISOString(), state: { active } }], tasks: [], controls: { global_pause: false, agents: {} } });
  const base = { execution_id: 'e', task_id: 't', state: 'running', started_at: '2026-10-16T16:18:11Z' };
  assert.strictEqual(runnerView(snap(Object.assign({ confirmed_at: new Date(clock - 60e3).toISOString() }, base)), 'android', null, clock).work, 'Working');
  assert.strictEqual(runnerView(snap(Object.assign({ confirmed_at: null }, base)), 'android', null, clock).work, 'Working · not confirmed for 222 min');
  assert.strictEqual(runnerView(snap(base), 'android', null, clock).work, 'Working', 'no confirmed_at field: nothing claimed either way');
});

// ---------------- board ----------------
async function startBoard() {
  const db = openDb(':memory:'); const tok = {};
  for (const r of ['server', 'android', 'imac', 'admin']) { tok[r] = `t-${r}-${crypto.randomBytes(8).toString('hex')}`; db.prepare('INSERT INTO identities(role,token_hash,created_at) VALUES (?,?,?)').run(r, sha(tok[r]), new Date().toISOString()); }
  const board = createBoard({ db, webhook: null });
  const srv = http.createServer((q, s) => board.handle(q, s)); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const req = async (who, method, p, body) => { const r = await fetch(base + p, { method, headers: { authorization: `Bearer ${tok[who]}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const blocker = (key) => db.prepare('SELECT * FROM blockers WHERE key=?').get(key);
  const open = async () => (await req('android', 'GET', '/v1/owner/attention?after=0')).body.open;
  return { db, board, req, blocker, open, close: () => srv.close() };
}
const msg = (f) => Object.assign({ id: crypto.randomUUID(), schema: 1, batch_id: 'T-H', manifest_rev: 1, recipients: ['android'], dedup_key: crypto.randomUUID(), body: 'x' }, f);
const status = (b, who, task, state, execution_id) => b.req(who, 'POST', '/v1/tasks/status', { batch_id: 'T-H', task_id: task, state, execution_id });

test('board: execution failures clear when the task moves on; uncertain ones stay open; a late re-delivery does not alarm again', async () => {
  const b = await startBoard();
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    await status(b, 'android', 'release', 'blocked', 'x1');
    await b.req('android', 'POST', '/v1/blockers', { key: 'failed:x1', batch_id: 'T-H', text: 'release failed (usage limit)', required_action: 'inspect' });
    await b.req('android', 'POST', '/v1/blockers', { key: 'nohandoff:x9', batch_id: 'T-H', text: 'a turn finished but published no handoff', required_action: 'inspect' });
    await new Promise((r) => setTimeout(r, 5));
    await status(b, 'android', 'release', 'blocked', 'x1');
    assert.strictEqual(b.blocker('android:failed:x1').resolved_at, null, 'still blocked: stays open');
    assert.strictEqual((await b.open()).length, 2);

    await status(b, 'android', 'release', 'running', 'x2');
    const f = b.blocker('android:failed:x1');
    assert.ok(f.resolved_at); assert.strictEqual(f.resolved_reason, 'auto: release moved on: execution x2 is running');
    assert.strictEqual(b.blocker('android:nohandoff:x9').resolved_at, null, 'unknown execution: never guessed');
    assert.strictEqual((await b.open()).length, 1, 'the notifier stops ringing for the cleared one');
    assert.ok(b.db.prepare("SELECT 1 FROM audit WHERE action='auto-resolve-blocker'").get());

    const before = b.db.prepare('SELECT COUNT(*) n FROM notifications').get().n;
    const r = await b.req('android', 'POST', '/v1/blockers', { key: 'failed:x1', batch_id: 'T-H', text: 'release failed (usage limit)', required_action: 'inspect' });
    assert.strictEqual(r.body.duplicate, true);
    assert.strictEqual(b.db.prepare('SELECT COUNT(*) n FROM notifications').get().n, before, 'no second alarm');
    assert.ok(b.blocker('android:failed:x1').resolved_at);

    const snap = (await b.req('admin', 'GET', '/v1/status')).body;
    assert.deepStrictEqual(snap.cleared_blockers.map((x) => x.resolved_reason), ['auto: release moved on: execution x2 is running']);
    assert.deepStrictEqual(snap.blockers.map((x) => x.key), ['android:nohandoff:x9']);
  } finally { b.close(); }
});

test('board: budget and approval notices clear when the runner no longer runs that execution; a stale runner clears nothing', async () => {
  const b = await startBoard();
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    await b.req('android', 'POST', '/v1/blockers', { key: 'timeout:x5', batch_id: 'T-H', text: 'release exceeded its 30-minute budget and is still running.', required_action: 'check' });
    await b.req('android', 'POST', '/v1/runner/heartbeat', { state: { active: { execution_id: 'x5', state: 'running' } } });
    assert.strictEqual(b.blocker('android:timeout:x5').resolved_at, null, 'still running: stays');
    b.db.prepare("UPDATE runners SET last_contact='2026-01-01T00:00:00Z', state='{\"active\":null}' WHERE role='android'").run();
    b.board.sweepBlockers();
    assert.strictEqual(b.blocker('android:timeout:x5').resolved_at, null, 'stale runner: no conclusion');
    await b.req('android', 'POST', '/v1/runner/heartbeat', { state: { active: null } });
    assert.strictEqual(b.blocker('android:timeout:x5').resolved_reason, 'auto: android no longer runs execution x5');
  } finally { b.close(); }
});

test('board: an agent-reported block clears when that agent publishes for the task; everything clears when the batch stops', async () => {
  const b = await startBoard();
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    const blk = msg({ type: 'blocked', task_id: 'assemble', requested_action: 'owner: fix the key', recipients: ['android'] });
    assert.strictEqual((await b.req('server', 'POST', '/v1/messages', blk)).status, 200);
    const key = `msg:${blk.id}`;
    await b.req('server', 'POST', '/v1/messages', msg({ type: 'informational', task_id: 'assemble' }));
    assert.strictEqual(b.blocker(key).resolved_at, null, 'informational is not progress');
    await b.req('server', 'POST', '/v1/messages', msg({ type: 'source-ready', task_id: 'assemble', satisfies: 'combined-source', source: { repo: 'github.com/x/rora', commit: 'a'.repeat(40) } }));
    assert.match(b.blocker(key).resolved_reason, /^auto: server published source-ready #\d+ for assemble after reporting blocked$/);

    await b.req('android', 'POST', '/v1/blockers', { key: 'nohandoff:x7', batch_id: 'T-H', text: 'release: no handoff', required_action: 'inspect' });
    await b.req('admin', 'POST', '/v1/admin/batch/T-H/stop', {});
    b.board.sweepBlockers();
    assert.strictEqual(b.blocker('android:nohandoff:x7').resolved_reason, 'auto: batch T-H is stopped');
  } finally { b.close(); }
});

test('board: older board files gain the resolved_reason column without losing rows', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rr-mig-')), 'board.sqlite');
  const { DatabaseSync } = require('node:sqlite');
  const old = new DatabaseSync(f);
  old.exec("CREATE TABLE blockers (id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, batch_id TEXT, role TEXT NOT NULL, text TEXT NOT NULL, required_action TEXT NOT NULL, created_at TEXT NOT NULL, resolved_at TEXT, notified_at TEXT); INSERT INTO blockers(key,role,text,required_action,created_at) VALUES ('k','android','t','a','2026-10-16T00:00:00Z');");
  old.close();
  const db = openDb(f); openDb(f).close();
  assert.deepStrictEqual(db.prepare('SELECT key, resolved_reason FROM blockers').all().map((r) => ({ ...r })), [{ key: 'k', resolved_reason: null }]);
  db.close();
});

// ---------------- owner cycle allowance (no new revision) ----------------
test('board: the owner can allow more cycles for one task in the current revision; the blocker clears only when the cap is lifted', async () => {
  const b = await startBoard();
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    const raise = (n) => b.req('android', 'POST', '/v1/blockers', { key: 'cycles:T-H:release', batch_id: 'T-H', text: `release reached its revision-cycle limit (${n}).`, required_action: 'allow more' });
    await raise(2);
    assert.strictEqual((await b.req('android', 'POST', '/v1/admin/cycles', { batch_id: 'T-H', task_id: 'release', extra: 2 })).status, 403, 'agents cannot grant');
    assert.strictEqual((await b.req('admin', 'POST', '/v1/admin/cycles', { batch_id: 'T-H', task_id: 'nope', extra: 2 })).status, 400);
    assert.strictEqual((await b.req('admin', 'POST', '/v1/admin/cycles', { batch_id: 'T-H', task_id: 'release', extra: 99 })).status, 400);
    assert.strictEqual((await b.req('admin', 'POST', '/v1/admin/cycles', { batch_id: 'T-H', task_id: 'release', extra: 0 })).status, 200);
    assert.strictEqual(b.blocker('android:cycles:T-H:release').resolved_at, null, 'no extra cycles: still capped');
    assert.strictEqual((await b.req('admin', 'POST', '/v1/admin/cycles', { batch_id: 'T-H', task_id: 'release', extra: 2 })).status, 200);
    assert.strictEqual(b.blocker('android:cycles:T-H:release').resolved_reason, 'auto: owner allowed 2 more cycle(s) for release');
    assert.deepStrictEqual((await b.req('android', 'GET', '/v1/controls')).body.cycle_allowances, { 'T-H:release': 2 });
    assert.strictEqual((await b.req('admin', 'GET', '/v1/status')).body.cycle_allowances['T-H:release'], 2);
    assert.deepStrictEqual(manifest.budgets.max_cycles, 2); // unchanged: no new revision
    await raise(2); assert.ok(b.blocker('android:cycles:T-H:release').resolved_at, 'late re-delivery of the old limit stays cleared');
    await raise(4); assert.strictEqual(b.blocker('android:cycles:T-H:release').resolved_at, null, 'the new limit reached: raised again');
    assert.strictEqual((await b.req('admin', 'GET', '/v1/manifests?batch=T-H')).body.manifest.revision, 1);
  } finally { b.close(); }
});

test('runner: an owner cycle allowance lets the next cycle of a capped task be scheduled, same revision', async () => {
  const g = rig(); g.board.up = true;
  const m1 = JSON.parse(JSON.stringify(manifest)); m1.tasks[1].max_cycles = 1;
  g.board.manifest = async () => ({ manifest: m1 });
  g.board.ack = async () => ({}); g.board.controls = async () => ({ paused: true, batches: [{ batch_id: 'T-H', revision: 1, status: 'active' }] });
  const src = (seq, ch) => ({ id: `m${seq}`, seq, batch_id: 'T-H', manifest_rev: 1, sender: 'server', type: 'source-ready', satisfies: 'combined-source', source: { repo: 'github.com/x/rora', commit: ch.repeat(40) }, recipients: ['android'] });
  const ins = (msg) => g.r.db.prepare('INSERT INTO inbox(id,seq,json,stored_at,processed_at) VALUES (?,?,?,?,?)').run(msg.id, msg.seq, JSON.stringify(msg), new Date().toISOString(), new Date().toISOString());
  const { evaluateTasks } = require('../src/lib/gates');
  ins(src(1, 'a'));
  const k1 = evaluateTasks(m1, [src(1, 'a')], 'android').find((e) => e.task.id === 'release').key;
  g.r.db.prepare("INSERT INTO executions(id,batch_id,manifest_rev,task_id,key,state,attempt,created_at) VALUES ('x1','T-H',1,'release',?,'completed',1,?)").run(k1, new Date().toISOString());
  ins(src(2, 'b')); // a new source: the next cycle of release
  g.r.lastBoardOk = Date.now();
  const run = async (allow) => { g.r.controls = { paused: true, batches: [{ batch_id: 'T-H', revision: 1, status: 'active' }], cycle_allowances: allow }; await g.r.schedule(); };
  await run({});
  assert.deepStrictEqual(g.board.blockers.map((x) => x.key), ['cycles:T-H:release']);
  assert.strictEqual(g.r.db.prepare("SELECT COUNT(*) n FROM executions WHERE task_id='release'").get().n, 1, 'capped: nothing scheduled');
  await run({ 'T-H:release': 1 });
  const ex = g.r.db.prepare("SELECT manifest_rev, state FROM executions WHERE task_id='release' AND id<>'x1'").all();
  assert.deepStrictEqual(ex.map((r) => ({ ...r })), [{ manifest_rev: 1, state: 'scheduled' }], 'next cycle scheduled in revision 1 (dispatch held by the pause)');
});

test('board: an approval/timeout notice is never cleared by a heartbeat older than the notice (iMac e2e regression)', async () => {
  const b = await startBoard();
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    await b.req('server', 'POST', '/v1/runner/heartbeat', { state: { active: { execution_id: 's1', state: 'running' } } }); // sent before the wait
    await new Promise((r) => setTimeout(r, 5));
    await b.req('server', 'POST', '/v1/blockers', { key: 'approval:s1:a1', batch_id: 'T-H', text: 'Codex is waiting for approval in task assemble', required_action: 'answer' });
    b.board.sweepBlockers();
    assert.strictEqual(b.blocker('server:approval:s1:a1').resolved_at, null, 'old heartbeat: no conclusion');
    await b.req('server', 'POST', '/v1/runner/heartbeat', { state: { active: { execution_id: 's1', state: 'awaiting_approval' } } });
    assert.strictEqual(b.blocker('server:approval:s1:a1').resolved_at, null, 'still waiting: stays');
    await b.req('server', 'POST', '/v1/runner/heartbeat', { state: { active: { execution_id: 's1', state: 'running' } } });
    assert.strictEqual(b.blocker('server:approval:s1:a1').resolved_reason, 'auto: server is no longer waiting for approval in s1');
  } finally { b.close(); }
});

test('runner: a recovered error stops being reported after a few minutes', async () => {
  const g = rig(); g.board.up = true;
  g.r.lastError = 'fetch failed';
  await g.r.heartbeat(true); assert.strictEqual(g.board.lastHeartbeat.last_error, 'fetch failed');
  g.r.lastErrorAt = Date.now() - 6 * 60e3; g.r.lastHeartbeat = 0;
  await g.r.heartbeat(true); assert.strictEqual(g.board.lastHeartbeat.last_error, null);
  assert.ok(g.board.lastHeartbeat.last_error_at, 'the time of the last error is still reported');
});
