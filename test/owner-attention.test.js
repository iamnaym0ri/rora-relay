'use strict';
// Focused checks for owner attention and owner retry (fix/main-b4-owner-attention):
//  - every attention event recorded once per key; alarms (blocker, decision, delivered, approval) vs notices (timeout);
//  - the read-only feed for the owner's notifier, with "still open" state; optional webhook with minimal detail,
//    duplicate suppression and bounded retry;
//  - runner: undelivered blockers/statuses queued and delivered later;
//  - owner retry reconciles first (Codex turn, existing handoff) and never blindly replays builds/installs.
// In-process board on loopback, fake webhook, fake Codex; no network, no real Codex.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { openDb, createBoard } = require('../src/board');
const { Runner, buildPrompt } = require('../src/runner');
const ops = require('../src/ops');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const c40 = (ch) => ch.repeat(40);

async function startBoard(opts, withWebhook = true) {
  const db = openDb(':memory:');
  const tok = {};
  for (const r of ['server', 'android', 'imac', 'admin']) { tok[r] = `t-${r}-${crypto.randomBytes(8).toString('hex')}`; db.prepare('INSERT INTO identities(role,token_hash,created_at) VALUES (?,?,?)').run(r, sha(tok[r]), new Date().toISOString()); }
  const sent = []; let failNext = 0;
  const fakeFetch = async (url, init) => { if (failNext > 0) { failNext--; throw new Error('webhook down'); } sent.push({ url, body: init.body, headers: init.headers }); return { ok: true, status: 200 }; };
  const board = createBoard({ db, webhook: withWebhook ? 'https://hook.example/topic' : null, notify: Object.assign({ fetch: fakeFetch, dashboardUrl: 'http://100.101.215.2:7311/' }, opts || {}) });
  const srv = http.createServer((q, s) => board.handle(q, s)); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const req = async (who, method, p, body) => { const r = await fetch(base + p, { method, headers: { authorization: `Bearer ${tok[who]}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const settle = () => new Promise((r) => setTimeout(r, 30));
  return { db, board, req, base, tok, sent, settle, failOnce: (n = 1) => { failNext = n; }, close: () => srv.close() };
}

const manifest = {
  batch_id: 'T-B4', revision: 1, objectives: ['x'], acceptance_checks: ['x'], exclusions: ['x'],
  roles: { server: { worktree: 'rora', may_post: ['source-ready', 'review-pass', 'blocked', 'informational'], capabilities: ['assemble', 'verify'] },
    android: { worktree: 'rora', may_post: ['installed', 'blocked'], capabilities: ['android-release'] } },
  sources: { 'combined-source': 'server' }, production: { allowed: false },
  budgets: { max_turns_per_role: 5, turn_timeout_minutes: 30, max_attempts: 1, max_cycles: 2 },
  tasks: [
    { id: 'assemble', owner: 'server', capability: 'assemble', requires: [{ type: 'request', from: 'owner', satisfies: 'brief' }], produces: [{ type: 'source-ready', satisfies: 'combined-source' }], instructions: 'x' },
    { id: 'release', owner: 'android', capability: 'android-release', allowed_side_effects: ['android-build', 'android-install'], requires: [{ type: 'source-ready', from: 'server', satisfies: 'combined-source' }, { type: 'request', from: 'owner', satisfies: 'backend-live', bind_to: 'combined-source' }], produces: [{ type: 'installed', satisfies: 'android-installed' }], instructions: 'x' },
  ],
  completion: { requires: [{ type: 'review-pass', from: 'server', satisfies: 'batch-verified', bind_to: 'combined-source' }] },
};
const msg = (f) => Object.assign({ id: crypto.randomUUID(), schema: 1, batch_id: 'T-B4', manifest_rev: 1, recipients: ['android'], dedup_key: crypto.randomUUID(), body: 'x' }, f);
const src = (type, satisfies, commit) => ({ type, satisfies, source: { repo: 'github.com/x/rora', commit } });

test('blockers: one alarm per new blocker (minimal webhook text with task ref and dashboard link); duplicates suppressed; a re-raise alarms again', async () => {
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
    const id = b.db.prepare('SELECT id FROM blockers').get().id;
    await b.req('admin', 'POST', `/v1/admin/blockers/${id}/resolve`, {});
    await new Promise((r) => setTimeout(r, 5));
    await b.req('android', 'POST', '/v1/blockers', bl); await b.settle();
    assert.strictEqual(b.sent.length, 2, 're-raised after resolution => new alert');
  } finally { b.close(); }
});

test('decisions and delivery: one alarm per pending owner gate per commit, one when the batch completes', async () => {
  const b = await startBoard();
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    await b.req('server', 'POST', '/v1/messages', msg(src('source-ready', 'combined-source', c40('a')))); await b.settle();
    assert.deepStrictEqual(b.sent.map((x) => x.body.split('\n')[0]), ['T-B4: owner decision needed, backend-live for aaaaaaaaaaaa']);
    await b.req('server', 'POST', '/v1/messages', msg(src('source-ready', 'combined-source', c40('a')))); await b.settle();
    assert.strictEqual(b.sent.length, 1, 'same commit republished => no second alert');
    await b.req('admin', 'POST', '/v1/messages', msg({ type: 'request', satisfies: 'backend-live', source: { repo: 'github.com/x/rora', commit: c40('a') } }));
    await b.req('server', 'POST', '/v1/messages', msg(src('source-ready', 'combined-source', c40('b')))); await b.settle();
    assert.strictEqual(b.sent.length, 2, 'a new combined commit needs a new decision');
    await b.req('server', 'POST', '/v1/messages', msg(src('review-pass', 'batch-verified', c40('b')))); await b.settle();
    assert.match(b.sent[2].body, /^T-B4: batch complete \(revision 1\)/);
    assert.strictEqual(b.sent[2].headers.Title, 'rora-relay delivered T-B4');
  } finally { b.close(); }
});

test('a turn past its budget is a notice (no alarm); a failed webhook delivery is retried, bounded; full detail is opt-in', async () => {
  const b = await startBoard({ detail: 'full' });
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    await b.req('server', 'POST', '/v1/blockers', { key: 'timeout:exec-9', batch_id: 'T-B4', text: 'assemble exceeded its 30-minute budget and is still running.', required_action: 'check it' }); await b.settle();
    assert.strictEqual(b.sent.length, 0, 'timeout notice does not alarm');
    b.failOnce();
    await b.req('server', 'POST', '/v1/blockers', { key: 'failed:exec-9', batch_id: 'T-B4', text: 'assemble failed after 2 side-effect item(s)', required_action: 'inspect' }); await b.settle();
    assert.strictEqual(b.sent.length, 0);
    await b.board.retryNotifications(); await b.board.retryNotifications();
    assert.strictEqual(b.sent.length, 1, 'retried exactly once after recovery');
    assert.match(b.sent[0].body, /server blocked in assemble: assemble failed after 2 side-effect item\(s\)\nAction: inspect/);
    b.db.prepare("UPDATE notifications SET sent_at=NULL, attempts=20 WHERE kind='blocker'").run();
    await b.board.retryNotifications(); assert.strictEqual(b.sent.length, 1, 'no retries beyond the bound');
  } finally { b.close(); }
});

test('attention feed: read-only, authenticated, kinds and "still open" state, long-poll, no runner-contact side effect, works without a webhook', async () => {
  const b = await startBoard({}, false);
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    assert.strictEqual((await fetch(`${b.base}/v1/owner/attention`)).status, 401, 'needs a credential');
    await b.req('android', 'POST', '/v1/blockers', { key: 'nohandoff:e1', batch_id: 'T-B4', text: 'release: no handoff', required_action: 'act' });
    await b.req('server', 'POST', '/v1/blockers', { key: 'timeout:e2', batch_id: 'T-B4', text: 'assemble exceeded its budget', required_action: 'check' });
    await b.req('server', 'POST', '/v1/messages', msg(src('source-ready', 'combined-source', c40('a'))));
    let f = (await b.req('android', 'GET', '/v1/owner/attention?after=0')).body;
    assert.deepStrictEqual(f.items.map((i) => [i.kind, i.alarm, i.open]), [['blocker', true, true], ['notice', false, true], ['decision', true, true]]);
    assert.match(f.items[0].full, /android blocked in release: release: no handoff\nAction: act/);
    assert.strictEqual(f.dashboard_url, 'http://100.101.215.2:7311/');
    assert.strictEqual(b.sent.length, 0, 'no webhook configured: nothing sent');
    assert.strictEqual(b.db.prepare('SELECT COUNT(*) n FROM runners').get().n, 0, 'reading the feed is not runner contact');
    const bid = b.db.prepare("SELECT id FROM blockers WHERE key='android:nohandoff:e1'").get().id;
    await b.req('admin', 'POST', `/v1/admin/blockers/${bid}/resolve`, {});
    await b.req('admin', 'POST', '/v1/messages', msg({ type: 'request', satisfies: 'backend-live', source: { repo: 'github.com/x/rora', commit: c40('a') } }));
    f = (await b.req('android', 'GET', '/v1/owner/attention?after=0')).body;
    assert.deepStrictEqual(f.open, [], 'resolved blocker and confirmed gate are no longer open');
    const last = f.items.at(-1).seq;
    const t0 = Date.now();
    const pending = b.req('android', 'GET', `/v1/owner/attention?after=${last}&wait=10`);
    setTimeout(() => b.req('server', 'POST', '/v1/messages', msg(src('review-pass', 'batch-verified', c40('a')))), 100);
    const lp = (await pending).body;
    assert.ok(Date.now() - t0 < 5000, 'long-poll returns as soon as an event arrives');
    assert.deepStrictEqual(lp.items.map((i) => [i.kind, i.open]), [['delivered', true]]);
  } finally { b.close(); }
});

function runnerWith(fakeBoard) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-attn-'));
  const r = new Runner({ role: 'android', state_dir: dir, board_url: 'http://127.0.0.1:1', _token: 'x' });
  r.openState(); r.board = fakeBoard; return r;
}

test('runner keeps undelivered blockers and statuses and delivers them once the board is back (latest status wins)', async () => {
  let up = false; const got = { blockers: [], statuses: [] };
  const fb = { blocker: async (b) => { if (!up) throw new Error('board down'); got.blockers.push(b); }, taskStatus: async (s) => { if (!up) throw new Error('board down'); got.statuses.push(s); }, req: async () => ({}) };
  const r = runnerWith(fb);
  await r.blocker('nohandoff:e1', 'B', 'task: no handoff', 'act');
  await r.report('B', 'task', 'running', 'e1', 'turn 1');
  await r.report('B', 'task', 'blocked', 'e1', 'no valid handoff published');
  await r.flushPending(); assert.strictEqual(got.blockers.length, 0, 'still down: kept');
  up = true; await r.flushPending(); await r.flushPending();
  assert.deepStrictEqual(got.blockers.map((b) => b.key), ['nohandoff:e1']);
  assert.deepStrictEqual(got.statuses.map((s) => s.state), ['blocked'], 'only the latest status per task, delivered once');
  await r.report('B', 'task', 'blocked', 'e1', 'no valid handoff published');
  assert.strictEqual(got.statuses.length, 1, 'delivered status is remembered: no repeat');
});

function retryRig({ turn, handoff }) {
  const calls = [];
  const fb = { blocker: async () => {}, taskStatus: async () => {}, manifest: async () => ({ manifest }),
    req: async (m, p, b) => { calls.push([m, p, b]); if (p.startsWith('/v1/messages?execution_id=')) return { messages: handoff ? [Object.assign({ sender: 'android', id: 'h1' }, handoff)] : [] }; return {}; } };
  const r = runnerWith(fb);
  const codexCalls = [];
  r.codex = { resumeThread: async (t) => { codexCalls.push(['resume', t]); return {}; }, findExecutionTurn: async (t, a) => { codexCalls.push(['find', a]); return turn; }, interrupt: async (t, id) => { codexCalls.push(['interrupt', id]); } };
  r.serverIsFresh = false;
  r.db.prepare('INSERT INTO executions(id,batch_id,manifest_rev,task_id,key,state,attempt,attempt_id,thread_id,turn_id,created_at,ended_at,detail) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run('e1', 'T-B4', 1, 'release', 'release:k1', 'blocked', 1, 'e1.a1', 'th1', 'tu1', new Date().toISOString(), new Date().toISOString(), 'interrupted after side effects');
  return { r, calls, codexCalls, retry: async () => { r.controls = { retry: { execution_id: 'e1' } }; await r.applyOwnerActions(); return calls.filter((c) => c[1] === '/v1/runner/retry-done').at(-1)[2]; } };
}

test('owner retry: a still-running turn is reattached, never started twice', async () => {
  const g = retryRig({ turn: { id: 'tu1', status: 'inProgress', items: [] } });
  const done = await g.retry();
  assert.strictEqual(g.r.exec('e1').state, 'running');
  assert.strictEqual(g.r.exec('e1').attempt, 1, 'no new attempt');
  assert.deepStrictEqual(done, { execution_id: 'e1', ok: true, note: 'previous turn is still in progress: reattached, nothing new started' });
});

test('owner retry: an existing valid handoff completes the task instead of re-running it', async () => {
  const g = retryRig({ turn: { id: 'tu1', status: 'completed', items: [] }, handoff: { type: 'installed', satisfies: 'android-installed' } });
  const done = await g.retry();
  assert.strictEqual(g.r.exec('e1').state, 'completed');
  assert.match(done.note, /already exists: completed, nothing new started/);
});

test('owner retry after side effects: rescheduled with evidence in the prompt, and check_go refuses a build/install until the current state is verified', async () => {
  const items = [{ type: 'commandExecution', command: 'adb install -r app-release.apk' }, { type: 'mcpToolCall', server: 'rora_relay', tool: 'check_go' }];
  const g = retryRig({ turn: { id: 'tu1', status: 'interrupted', items } });
  const done = await g.retry();
  const e = g.r.exec('e1');
  assert.strictEqual(e.state, 'scheduled'); assert.strictEqual(e.key, 'release:k1', 'same semantic key: no new cycle');
  assert.match(done.note, /side-effect items: 1/);
  const rc = g.r.kv('retry_context:e1');
  assert.deepStrictEqual([rc.previous_attempt, rc.previous_status, rc.side_effects], ['e1.a1', 'interrupted', 1]);
  assert.match(rc.side_effect_summary[0], /adb install -r app-release\.apk/);
  const prompt = buildPrompt({ role: 'android', m: manifest, ev: { task: manifest.tasks[1], inputs: [], trigger: { id: 'x' } }, ex: e, attemptId: 'e1.a2', git: {}, context: [], checkpoint: null, brief: null, roleDef: manifest.roles.android, retry: rc });
  assert.match(prompt, /OWNER RETRY OF THIS TASK: the previous attempt e1\.a1 ended "interrupted"/);
  assert.match(prompt, /Never repeat an installation, deployment or uncertain mutation/);

  // check_go against a real in-process board, reading this runner's state
  const b = await startBoard({}, false);
  try {
    await b.req('admin', 'POST', '/v1/admin/manifest', manifest);
    const cfg = { board_url: b.base, _token: b.tok.android, state_dir: g.r.cfg.state_dir, role: 'android' };
    let r = await ops.checkGo(cfg, { action: 'android-install', execution_id: 'e1' });
    assert.strictEqual(r.go, false); assert.match(r.reason, /owner retry of an attempt with 1 recorded side-effect item/);
    r = await ops.checkGo(cfg, { action: 'android-install', execution_id: 'e1', state_verified: 'device shows build 4.2.0 (R abc) installed 05:10Z; drafts 10 intact; install already done -> skip' });
    assert.strictEqual(r.go, true);
    r = await ops.checkGo(cfg, { action: 'production-deploy', execution_id: 'e1', state_verified: 'x'.repeat(40) });
    assert.strictEqual(r.go, false, 'deploys are never authorized');
  } finally { b.close(); }
});

test('owner retry is refused for anything not blocked, and waits (unacknowledged) while Codex is unreachable', async () => {
  const g = retryRig({ turn: null });
  g.r.db.prepare("UPDATE executions SET state='completed' WHERE id='e1'").run();
  assert.strictEqual((await g.retry()).ok, false);
  assert.strictEqual(g.r.exec('e1').state, 'completed');
  g.r.db.prepare("UPDATE executions SET state='blocked' WHERE id='e1'").run();
  g.r.codex = null; g.r.connectCodex = async () => { throw new Error('daemon unreachable'); };
  g.r.controls = { retry: { execution_id: 'e1' } }; const before = g.calls.length; await g.r.applyOwnerActions();
  assert.strictEqual(g.calls.slice(before).filter((c) => c[1] === '/v1/runner/retry-done').length, 0, 'request kept for the next loop');
  assert.strictEqual(g.r.exec('e1').state, 'blocked');
});

test('board: admin retry sets the control for that role only; the runner acknowledgement clears it', async () => {
  const b = await startBoard();
  try {
    assert.strictEqual((await b.req('android', 'POST', '/v1/admin/retry', { role: 'android', execution_id: 'e1' })).status, 403, 'agents cannot use owner controls');
    assert.strictEqual((await b.req('admin', 'POST', '/v1/admin/retry', { role: 'android', execution_id: 'e1' })).status, 200);
    const inbox = async (who) => (await b.req(who, 'GET', '/v1/inbox?after=0&wait=0')).body.controls.retry;
    assert.strictEqual((await inbox('android')).execution_id, 'e1');
    assert.strictEqual(await inbox('imac'), null);
    await b.req('android', 'POST', '/v1/runner/retry-done', { execution_id: 'e1', ok: true, note: 'rescheduled' });
    assert.strictEqual(await inbox('android'), null);
  } finally { b.close(); }
});
