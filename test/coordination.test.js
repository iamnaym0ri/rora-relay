'use strict';
// Batch coordination: the pinboard (absolute scope + progress), standing directives, and dispatch review by a
// coordinator identity that has no owner authority. In-process board on loopback; fake board for runner paths.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDb, createBoard } = require('../src/board');
const { Runner, buildPrompt } = require('../src/runner');
const ops = require('../src/ops');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const manifest = {
  batch_id: 'T-C', revision: 1, objectives: ['x'], acceptance_checks: ['x'], exclusions: ['no production'],
  roles: { server: { worktree: 'rora', may_post: ['source-ready', 'blocked', 'informational'], capabilities: ['assemble'] },
    android: { worktree: 'rora', may_post: ['source-ready', 'blocked', 'informational'], capabilities: ['client'] },
    imac: { worktree: 'rora', may_post: ['review-pass', 'blocked', 'informational'], capabilities: ['review'] } },
  sources: { 'server-source': 'server' }, production: { allowed: false },
  budgets: { max_turns_per_role: 5, turn_timeout_minutes: 30, max_attempts: 1, max_cycles: 2 },
  tasks: [{ id: 'assemble', owner: 'server', capability: 'assemble', requires: [{ type: 'request', from: 'owner', satisfies: 'brief' }], produces: [{ type: 'source-ready', satisfies: 'server-source' }], instructions: 'x' }],
  completion: { requires: [{ type: 'source-ready', from: 'server', satisfies: 'server-source' }] },
};
const items = [
  { id: 'B4-01.1', section: '1. Comments', title: 'Taps isolated', owners: ['android'], state: 'in_progress' },
  { id: 'B4-02.1', section: '2. Editing', title: 'Shared composer', owners: ['server', 'android'], state: 'open' },
  { id: 'B4-03.1', section: '3. iOS', title: 'Native caret', owners: ['imac'], state: 'implemented' },
];

async function startBoard() {
  const db = openDb(':memory:'); const tok = {};
  for (const r of ['server', 'android', 'imac', 'admin', 'coordinator']) { tok[r] = `t-${r}-${crypto.randomBytes(8).toString('hex')}`; db.prepare('INSERT INTO identities(role,token_hash,created_at) VALUES (?,?,?)').run(r, sha(tok[r]), new Date().toISOString()); }
  const board = createBoard({ db, webhook: null });
  const srv = http.createServer((q, s) => board.handle(q, s)); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const req = async (who, method, p, body) => { const r = await fetch(base + p, { method, headers: { authorization: `Bearer ${tok[who]}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  await req('admin', 'POST', '/v1/admin/manifest', manifest);
  return { db, base, tok, req, close: () => srv.close() };
}

test('coordinator identity: acts for the owner (admin endpoints, requests in the owner\'s name), audited as itself; never posts agent message types', async () => {
  const b = await startBoard();
  try {
    const ok = [['POST', '/v1/admin/pause', { scope: 'global', paused: true }], ['POST', '/v1/admin/pause', { scope: 'global', paused: false }],
      ['POST', '/v1/admin/retry', { role: 'server', execution_id: 'x' }], ['POST', '/v1/admin/manifest', Object.assign({}, manifest, { revision: 2 })],
      ['POST', '/v1/admin/approvals/1', { decision: 'accept' }], ['POST', '/v1/admin/blockers/1/resolve', {}],
      ['POST', '/v1/admin/cycles', { batch_id: 'T-C', task_id: 'assemble', extra: 2 }], ['POST', '/v1/admin/interrupt', { role: 'server' }]];
    for (const [m, p, body] of ok) assert.strictEqual((await b.req('coordinator', m, p, body)).status, 200, `${m} ${p}`);
    const ask = { id: crypto.randomUUID(), schema: 1, batch_id: 'T-C', manifest_rev: 2, type: 'request', recipients: ['server'], satisfies: 'brief', dedup_key: 'tell-1', body: 'Fix the toast.' };
    const r = await b.req('coordinator', 'POST', '/v1/messages', ask);
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(JSON.parse(b.db.prepare('SELECT json FROM messages WHERE id=?').get(ask.id).json).sender, 'owner', 'posted in the owner\'s name');
    const forged = Object.assign({}, ask, { id: crypto.randomUUID(), type: 'source-ready', satisfies: 'server-source', dedup_key: 'tell-2', source: { repo: 'r', commit: 'a'.repeat(40) } });
    assert.strictEqual((await b.req('coordinator', 'POST', '/v1/messages', forged)).status, 403, 'never an agent\'s message type');
    const actors = b.db.prepare("SELECT actor, action FROM audit WHERE actor='coordinator'").all().map((x) => x.action);
    for (const a of ['pause', 'retry', 'manifest', 'resolve-blocker', 'post-as-owner']) assert.ok(actors.includes(a), `audited: ${a}`);
    assert.strictEqual((await b.req('coordinator', 'POST', '/v1/admin/batch/T-C/stop', {})).status, 200);
    const st = await b.req('coordinator', 'GET', '/v1/status');
    assert.strictEqual(st.status, 200); assert.strictEqual(st.body.coordinator.live, true, 'its own contact counts');
  } finally { b.close(); }
});

test('auto_dispatch: a batch whose work is all started by the coordinator dispatches at once, even with the coordinator live', async () => {
  const b = await startBoard();
  try {
    await b.req('coordinator', 'POST', '/v1/admin/manifest', Object.assign({}, manifest, { revision: 2, auto_dispatch: true, request_dispatch: 'each' }));
    const r = await b.req('server', 'POST', '/v1/dispatch/request', { execution_id: 's-a', batch_id: 'T-C', task_id: 'assemble' });
    assert.deepStrictEqual([r.body.decision, r.body.go, r.body.decided_by], ['auto', true, 'board (auto_dispatch)']);
    assert.strictEqual((await b.req('coordinator', 'POST', '/v1/admin/manifest', Object.assign({}, manifest, { revision: 3, auto_dispatch: 'yes' }))).status, 400, 'validated');
  } finally { b.close(); }
});

test('owner_alerts "coordinator": an agent\'s blocker is a notice for the owner while the coordinator is live', async () => {
  const b = await startBoard();
  try {
    await b.req('coordinator', 'POST', '/v1/admin/manifest', Object.assign({}, manifest, { revision: 2, owner_alerts: 'coordinator' }));
    const blocked = { id: crypto.randomUUID(), schema: 1, batch_id: 'T-C', manifest_rev: 2, type: 'blocked', recipients: ['android'], task_id: 'assemble', dedup_key: 'blk-1', body: 'The build tool is missing.' };
    assert.strictEqual((await b.req('server', 'POST', '/v1/messages', blocked)).status, 200);
    const rows = b.db.prepare("SELECT kind, alarm FROM notifications WHERE kind='blocker'").all();
    assert.ok(rows.length >= 1); assert.ok(rows.every((n) => n.alarm === 0), 'no alarm while the coordinator handles it');
    assert.strictEqual((await b.req('coordinator', 'POST', '/v1/admin/manifest', Object.assign({}, manifest, { revision: 3, owner_alerts: 'owner' }))).status, 400, 'validated');
  } finally { b.close(); }
});

test('request_dispatch "each": every request is new work (its own key); without it a repeat request is the same work', () => {
  const { evaluateTasks } = require('../src/lib/gates');
  const msg = (id, seq) => ({ id, seq, batch_id: 'T-C', manifest_rev: 1, type: 'request', sender: 'owner', satisfies: 'brief', artifacts: [] });
  const key = (m, msgs) => evaluateTasks(m, msgs, 'server')[0].key;
  const each = Object.assign({}, manifest, { request_dispatch: 'each' });
  assert.notStrictEqual(key(each, [msg('a', 1)]), key(each, [msg('a', 1), msg('b', 2)]));
  assert.strictEqual(key(manifest, [msg('a', 1)]), key(manifest, [msg('a', 1), msg('b', 2)]));
});

test('pinboard: seeded by the coordinator; agents move only their own items and never to done; reseeding keeps progress', async () => {
  const b = await startBoard();
  try {
    assert.strictEqual((await b.req('android', 'POST', '/v1/pinboard/seed', { batch_id: 'T-C', items })).status, 403, 'agents cannot seed');
    assert.strictEqual((await b.req('coordinator', 'POST', '/v1/pinboard/seed', { batch_id: 'T-C', items })).body.items, 3);
    let r = await b.req('android', 'POST', '/v1/pinboard/progress', { batch_id: 'T-C', execution_id: 'a1', items: [{ id: 'B4-02.1', state: 'implemented', note: 'commit abc' }] });
    assert.strictEqual(r.status, 200, 'shared item');
    r = await b.req('android', 'POST', '/v1/pinboard/progress', { batch_id: 'T-C', items: [{ id: 'B4-03.1', state: 'verified' }] });
    assert.strictEqual(r.status, 403); assert.match(r.body.details[0], /owned by imac, not android/);
    r = await b.req('android', 'POST', '/v1/pinboard/progress', { batch_id: 'T-C', items: [{ id: 'B4-01.1', state: 'done' }] });
    assert.strictEqual(r.status, 400, 'done is not the agent\'s call');
    assert.strictEqual((await b.req('coordinator', 'POST', '/v1/pinboard/progress', { batch_id: 'T-C', items: [{ id: 'B4-01.1', state: 'done' }] })).status, 200);
    await b.req('coordinator', 'POST', '/v1/pinboard/seed', { batch_id: 'T-C', items }); // reseed: states kept
    const pb = (await b.req('imac', 'GET', '/v1/pinboard?batch=T-C')).body;
    assert.deepStrictEqual(pb.items.map((i) => [i.item_id, i.state]), [['B4-01.1', 'done'], ['B4-02.1', 'implemented'], ['B4-03.1', 'implemented']]);
    assert.deepStrictEqual((await b.req('android', 'GET', '/v1/pinboard?batch=T-C&role=android')).body.items.map((i) => i.item_id), ['B4-01.1', 'B4-02.1']);
    assert.strictEqual(b.db.prepare('SELECT COUNT(*) n FROM pin_history').get().n, 2);
    const snap = (await b.req('admin', 'GET', '/v1/status')).body.pinboards[0];
    assert.deepStrictEqual([snap.total, snap.counts.done, snap.open_by_role], [3, 1, { server: 1, android: 1, imac: 1 }]);
  } finally { b.close(); }
});

test('directives: set by the coordinator, delivered with each role\'s controls, retired cleanly', async () => {
  const b = await startBoard();
  try {
    assert.strictEqual((await b.req('android', 'POST', '/v1/directives', { batch_id: 'T-C', text: 'do more' })).status, 403);
    const all = (await b.req('coordinator', 'POST', '/v1/directives', { batch_id: 'T-C', text: 'Do as much of your open scope per turn as fits; one handoff at the end.' })).body.id;
    await b.req('coordinator', 'POST', '/v1/directives', { batch_id: 'T-C', role: 'android', text: 'Prioritise sections 10, 11, 13 and 15.' });
    assert.strictEqual((await b.req('android', 'GET', '/v1/controls')).body.directives.length, 2);
    assert.strictEqual((await b.req('imac', 'GET', '/v1/controls')).body.directives.length, 1);
    await b.req('coordinator', 'POST', `/v1/directives/${all}/retire`, {});
    assert.deepStrictEqual((await b.req('imac', 'GET', '/v1/controls')).body.directives, []);
  } finally { b.close(); }
});

test('dispatch review: immediate without a coordinator; with one it decides when (approve + note, defer, bounded hold); fails open only when it is gone', async () => {
  const b = await startBoard();
  try {
    let r = await b.req('server', 'POST', '/v1/dispatch/request', { execution_id: 's-1', batch_id: 'T-C', task_id: 'assemble' });
    assert.deepStrictEqual([r.body.decision, r.body.go], ['auto', true], 'no coordinator: never waits');
    await b.req('coordinator', 'GET', '/v1/pinboard?batch=T-C'); // coordinator is now live
    r = await b.req('server', 'POST', '/v1/dispatch/request', { execution_id: 's-2', batch_id: 'T-C', task_id: 'assemble', summary: { task: 'assemble' } });
    assert.deepStrictEqual([r.body.decision, r.body.go, r.body.window_seconds], [null, false, 120]);
    assert.deepStrictEqual((await b.req('coordinator', 'GET', '/v1/dispatch/pending')).body.reviews.map((x) => x.execution_id), ['s-2']);
    assert.strictEqual((await b.req('imac', 'GET', '/v1/dispatch/s-2')).status, 403, 'other agents cannot read it');
    r = await b.req('coordinator', 'POST', '/v1/dispatch/s-2/decide', { decision: 'approve', note: 'Stay on B4-02; leave the upload routes to the next unit.' });
    assert.deepStrictEqual([r.body.decision, r.body.go, r.body.note], ['approve', true, 'Stay on B4-02; leave the upload routes to the next unit.']);
    assert.strictEqual((await b.req('coordinator', 'POST', '/v1/dispatch/s-2/decide', { decision: 'hold' })).status, 409, 'cannot hold a started turn');

    await b.req('server', 'POST', '/v1/dispatch/request', { execution_id: 's-3', batch_id: 'T-C', task_id: 'assemble' });
    r = await b.req('coordinator', 'POST', '/v1/dispatch/s-3/decide', { decision: 'hold', hold_minutes: 500, note: 'wait for the review' });
    assert.deepStrictEqual([r.body.decision, r.body.go], ['hold', false]);
    assert.ok(Date.parse(r.body.hold_until) - Date.now() <= 60 * 60e3 + 1000, 'holds are capped at 60 minutes');
    b.db.prepare("UPDATE dispatch_reviews SET hold_until='2020-01-01T00:00:00Z' WHERE execution_id='s-3'").run();
    r = await b.req('server', 'GET', '/v1/dispatch/s-3');
    assert.deepStrictEqual([r.body.decision, r.body.go], ['hold-expired', true]);

    // The coordinator decides WHEN: while it is live, an undecided or deferred dispatch waits (no timer).
    await b.req('server', 'POST', '/v1/dispatch/request', { execution_id: 's-4', batch_id: 'T-C', task_id: 'assemble' });
    b.db.prepare("UPDATE dispatch_reviews SET requested_at='2020-01-01T00:00:00Z' WHERE execution_id='s-4'").run();
    r = await b.req('server', 'GET', '/v1/dispatch/s-4');
    assert.deepStrictEqual([r.body.decision, r.body.go], [null, false], 'live coordinator: no timeout');
    r = await b.req('coordinator', 'POST', '/v1/dispatch/s-4/decide', { decision: 'defer', note: 'minor input; bundle with the next server source' });
    assert.deepStrictEqual([r.body.decision, r.body.go], ['defer', false]);
    assert.deepStrictEqual((await b.req('coordinator', 'GET', '/v1/dispatch/pending')).body.reviews.map((x) => [x.execution_id, x.decision]), [['s-4', 'defer']]);
    r = await b.req('coordinator', 'POST', '/v1/dispatch/s-4/decide', { decision: 'approve', note: 'major checkpoint: run now on all three inputs' });
    assert.deepStrictEqual([r.body.decision, r.body.go], ['approve', true], 'a deferred run is started by the coordinator when it matters');

    // Safety valve: a coordinator gone for 5 minutes no longer stops work, and the owner is alarmed.
    await b.req('server', 'POST', '/v1/dispatch/request', { execution_id: 's-5', batch_id: 'T-C', task_id: 'assemble' });
    await b.req('coordinator', 'POST', '/v1/dispatch/s-5/decide', { decision: 'defer' });
    b.db.prepare("UPDATE dispatch_reviews SET requested_at='2020-01-01T00:00:00Z' WHERE execution_id='s-5'").run();
    b.db.prepare("UPDATE controls SET value='\"2020-01-01T00:00:00Z\"' WHERE key='coordinator:last_contact'").run();
    r = await b.req('server', 'GET', '/v1/dispatch/s-5');
    assert.deepStrictEqual([r.body.decision, r.body.go], ['coordinator-offline', true]);
    const off = b.db.prepare("SELECT * FROM blockers WHERE key='coordinator-offline'").get();
    assert.ok(off && !off.resolved_at, 'owner alarmed');
    await b.req('coordinator', 'GET', '/v1/pinboard?batch=T-C'); // coordinator back
    await b.req('server', 'POST', '/v1/runner/heartbeat', { state: { active: null } }); // any sweep trigger
    assert.match(b.db.prepare("SELECT resolved_reason FROM blockers WHERE key='coordinator-offline'").get().resolved_reason, /coordinator is back/);
  } finally { b.close(); }
});

test('agent tool update_pinboard reaches the board under the agent identity', async () => {
  const b = await startBoard();
  try {
    await b.req('coordinator', 'POST', '/v1/pinboard/seed', { batch_id: 'T-C', items });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-coord-'));
    const cfg = { board_url: b.base, _token: b.tok.imac, state_dir: dir, role: 'imac' };
    assert.strictEqual((await ops.updatePinboard(cfg, { batch_id: 'T-C', items: [{ id: 'B4-03.1', state: 'verified', note: 'native run 3' }] })).ok, true);
    const r = await ops.updatePinboard(cfg, { batch_id: 'T-C', items: [{ id: 'B4-01.1', state: 'verified' }] });
    assert.strictEqual(r.status, 'rejected'); assert.match(r.details[0], /owned by android/);
  } finally { b.close(); }
});

// ---------------- runner ----------------
function rigRunner(board) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-coordr-'));
  const r = new Runner({ role: 'server', state_dir: dir, board_url: 'http://127.0.0.1:1', _token: 'x' }); r.openState(); r.board = board; return r;
}
const ev = { task: manifest.tasks[0], inputs: [{ req: { satisfies: 'brief' }, msg: { id: 'k1', seq: 1 } }], trigger: { id: 'k1', type: 'request', seq: 1, sender: 'owner' } };

test('runner: waits for the review, carries the note; a hold keeps the work scheduled; old boards are not a dependency', async () => {
  let gets = 0;
  const approve = rigRunner({ heartbeat: async () => ({}), req: async (m, p) => { if (m === 'POST') return { decision: null, window_seconds: 120 }; gets++; return gets < 2 ? { decision: null } : { decision: 'approve', go: true, note: 'focus on B4-02' }; } });
  const t0 = Date.now(); const r1 = await approve.dispatchReview({ id: 'e1' }, manifest, ev);
  assert.deepStrictEqual(r1, { go: true, note: 'focus on B4-02' }); assert.ok(Date.now() - t0 < 15000);
  const hold = rigRunner({ heartbeat: async () => ({}), req: async () => ({ decision: 'hold', hold_until: '2099-01-01T00:00:00Z', note: 'wait' }) });
  assert.strictEqual((await hold.dispatchReview({ id: 'e2' }, manifest, ev)).go, false);
  const old = rigRunner({ heartbeat: async () => ({}), req: async () => { const e = new Error('404 not found'); e.status = 404; throw e; } });
  assert.deepStrictEqual(await old.dispatchReview({ id: 'e3' }, manifest, ev), { go: true, note: null });
});

test('prompt: standing directives, the agent\'s own open pinboard items and the coordinator note are in every turn', () => {
  const pins = [{ item_id: 'B4-02.1', state: 'open', title: 'Shared composer', owners: ['server', 'android'] }, { item_id: 'B4-09.9', state: 'done', title: 'Old', owners: ['server'] }];
  const text = buildPrompt({ role: 'server', m: manifest, ev, ex: { id: 'e1' }, attemptId: 'e1.a1', git: {}, context: [], checkpoint: null, brief: null, roleDef: manifest.roles.server, retry: null,
    directives: [{ text: 'One handoff per turn; do as much as fits.' }], pins, coordinatorNote: 'Stay on B4-02.' });
  assert.match(text, /OWNER STANDING DIRECTIVES[^\n]*\n- One handoff per turn; do as much as fits\./);
  assert.match(text, /BATCH PINBOARD: YOUR ITEMS \(1 not done of 2[^\n]*\n- B4-02\.1 \[open\] Shared composer \(with android\)/);
  assert.doesNotMatch(text, /B4-09\.9/);
  assert.match(text, /COORDINATOR NOTE FOR THIS TURN[^\n]*\nStay on B4-02\./);
  assert.match(text, /call the rora_relay tool update_pinboard/);
  const plain = buildPrompt({ role: 'server', m: manifest, ev, ex: { id: 'e1' }, attemptId: 'e1.a1', git: {}, context: [], checkpoint: null, brief: null, roleDef: manifest.roles.server, retry: null });
  assert.doesNotMatch(plain, /PINBOARD|DIRECTIVES|COORDINATOR NOTE|update_pinboard/, 'nothing added when the board has none');
});

test('prompt: a request\'s body is the turn\'s instructions, verbatim; the standing release approval names only the task\'s own actions', () => {
  const sr = { role: 'server', actions: ['web-deploy'], approved_by: 'owner, 21 Nov 2026 (refinement releases)' };
  const m = Object.assign({}, manifest, { production: { allowed: false, standing_release: sr } });
  const task = Object.assign({}, manifest.tasks[0], { allowed_side_effects: ['web-deploy', 'client-build-check'] });
  const evx = { task, inputs: [{ req: { satisfies: 'server-task' }, msg: { id: 'k2', seq: 7, type: 'request', sender: 'owner', body: '1. Make the toast 5 s.\n2. Deploy the website.' } }], trigger: { id: 'k2', type: 'request', seq: 7, sender: 'owner' } };
  const args = { m, ev: evx, ex: { id: 'e2' }, attemptId: 'e2.a1', git: {}, context: [], checkpoint: null, brief: null, roleDef: m.roles.server, retry: null };
  const text = buildPrompt(Object.assign({ role: 'server' }, args));
  assert.match(text, /YOUR INSTRUCTIONS FOR THIS TURN[^\n]*\n--- server-task \(message #7, from owner\) ---\n1\. Make the toast 5 s\.\n2\. Deploy the website\./);
  assert.match(text, /Production steps: only web-deploy, authorized by the owner's standing release approval for this batch \(owner, 21 Nov 2026/);
  assert.doesNotMatch(text, /never authorized by this system/);
  assert.match(buildPrompt(Object.assign({ role: 'imac' }, args)), /Production deployment is never authorized by this system\./, 'another role keeps the rule');
});

test('fresh session: set by the coordinator, applied by the runner at its next dispatch in a new thread, without the stale checkpoint', async () => {
  const b = await startBoard();
  try {
    assert.strictEqual((await b.req('android', 'POST', '/v1/session/fresh', { role: 'server', batch_id: 'T-C' })).status, 403);
    assert.strictEqual((await b.req('coordinator', 'POST', '/v1/session/fresh', { role: 'server', batch_id: 'T-C', reason: 'context large' })).status, 200);
    assert.strictEqual((await b.req('server', 'GET', '/v1/controls')).body.fresh_session.batch_id, 'T-C');
    assert.strictEqual((await b.req('imac', 'GET', '/v1/controls')).body.fresh_session, null, 'per role');
  } finally { b.close(); }

  // runner side, real dispatch() with a fake Codex and board
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-fresh-'));
  const wt = path.join(dir, 'wt'); fs.mkdirSync(path.join(wt, '.git'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'checkpoint.md'), 'STALE MORNING CHECKPOINT'); fs.mkdirSync(path.join(dir, 'state'));
  const r = new Runner({ role: 'server', state_dir: path.join(dir, 'state'), board_url: 'http://127.0.0.1:1', _token: 'x', worktrees: { rora: wt }, checkpoint_file: path.join(dir, 'checkpoint.md') });
  r.openState();
  const mb = Object.assign({}, manifest, { brief: { title: 'B', sha256: 'f'.repeat(64), text: 'THE BATCH BRIEF '.repeat(3000) } });
  let controls = { paused: false, batches: [{ batch_id: 'T-C', revision: 1, status: 'active' }], directives: [] };
  const posted = [];
  r.board = { controls: async () => controls, heartbeat: async () => controls, taskStatus: async () => ({}), blocker: async () => ({}),
    req: async (m, p, body) => { posted.push([m, p, body]); if (p.startsWith('/v1/pinboard')) return { items: [] }; if (p.startsWith('/v1/dispatch')) return { decision: 'auto', go: true }; return {}; } };
  const threads = []; const prompts = [];
  r.codex = { startThread: async () => { const id = `th-${threads.length + 1}`; threads.push(id); return { thread: { id } }; }, resumeThread: async () => ({ thread: { status: { type: 'idle' } } }),
    startTurn: async ({ text }) => { prompts.push(text); return { turn: { id: `tu-${prompts.length}` } }; } };
  r.db.prepare("INSERT INTO inbox(id,seq,json,stored_at,processed_at) VALUES ('k1',1,?,?,?)").run(JSON.stringify({ id: 'k1', seq: 1, batch_id: 'T-C', sender: 'owner', type: 'request', body: 'kick off' }), new Date().toISOString(), new Date().toISOString());
  const disp = async (id) => {
    r.db.prepare("INSERT INTO executions(id,batch_id,manifest_rev,task_id,key,state,created_at) VALUES (?,?,?,?,?,?,?)").run(id, 'T-C', 1, 'assemble', `k:${id}`, 'scheduled', new Date().toISOString());
    r.controls = controls; await r.dispatch({ m: mb, ev, ex: r.exec(id) }); r.db.prepare("UPDATE executions SET state='completed' WHERE id=?").run(id);
  };
  await disp('e1');
  assert.match(prompts[0], /STALE MORNING CHECKPOINT/, 'first session imports the setup checkpoint (unchanged behaviour)');
  await disp('e2');
  assert.deepStrictEqual(threads, ['th-1'], 'same thread while no reset is requested');
  assert.doesNotMatch(prompts[1], /THE BATCH BRIEF THE BATCH BRIEF/, 'a long brief is not re-sent in a continuing thread');
  await new Promise((res) => setTimeout(res, 5));
  controls = Object.assign({}, controls, { fresh_session: { batch_id: 'T-C', requested_at: new Date().toISOString() } });
  await disp('e3');
  assert.deepStrictEqual(threads, ['th-1', 'th-2'], 'new thread at the next dispatch');
  assert.doesNotMatch(prompts[2], /STALE MORNING CHECKPOINT/, 'no stale checkpoint in the fresh session');
  assert.match(prompts[2], /THE BATCH BRIEF THE BATCH BRIEF/, 'the full batch brief again');
  assert.match(prompts[2], /#1 owner request/, 'recent group context again');
  assert.ok(posted.some(([, p, body]) => p === '/v1/runner/fresh-session-done' && body.old_thread === 'th-1' && body.new_thread === 'th-2'));
  assert.ok(r.db.prepare("SELECT 1 FROM kv WHERE k LIKE 'retired_thread:T-C:%' AND v='\"th-1\"'").get(), 'old thread recorded, not deleted');
  controls = Object.assign({}, controls, { fresh_session: null });
  await disp('e4'); assert.strictEqual(threads.length, 2, 'applied once');
});

test('runner: a deferred task is asked again without waiting and never blocks the next task of the role', async () => {
  const asked = [];
  const r = rigRunner({ heartbeat: async () => ({}), req: async (m, p, body) => { if (m === 'POST') { asked.push(body.execution_id); return body.execution_id === 'e-a' ? { decision: 'defer', go: false, requested_at: '2020-01-01T00:00:00Z' } : { decision: 'approve', go: true }; } return {}; } });
  const t0 = Date.now();
  assert.deepStrictEqual(await r.dispatchReview({ id: 'e-a' }, manifest, ev), { go: false });
  assert.ok(Date.now() - t0 < 1000, 'an old deferred request is not waited on again');
  const order = []; r.dispatch = async (cand) => { order.push(cand.ex.id); return cand.ex.id === 'e-a' ? 'deferred' : undefined; };
  const ready = [{ ex: { id: 'e-a' } }, { ex: { id: 'e-b' } }, { ex: { id: 'e-c' } }];
  for (const cand of ready) { if (await r.dispatch(cand) !== 'deferred' || r.activeExec()) break; }
  assert.deepStrictEqual(order, ['e-a', 'e-b'], 'moves past the deferred task to the next one, then stops');
});

test('prompt: several updates since the last turn are handled together in one turn', () => {
  const ctx = [1, 2, 3].map((n) => ({ seq: n, sender: 'android', type: 'source-ready', body: `update ${n}` }));
  const text = buildPrompt({ role: 'server', m: manifest, ev, ex: { id: 'e1' }, attemptId: 'e1.a1', git: {}, context: ctx, checkpoint: null, brief: null, roleDef: manifest.roles.server, retry: null });
  assert.match(text, /3 updates arrived since your last turn and are handled in THIS one turn/);
});
