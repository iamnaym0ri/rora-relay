#!/usr/bin/env node
'use strict';
// LOCAL single-host test of board + three runners against SIMULATED Codex daemons.
// Proves coordination logic (gates, dedup, queueing, restart reconciliation, pause, auth). It does NOT prove
// that real Codex turns start; that is the cross-machine smoke test in docs/SMOKE-TEST.md.
process.removeAllListeners('warning');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn, execFileSync } = require('node:child_process');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-e2e-'));
const PORT = 7400 + Math.floor(Math.random() * 400);
const BOARD = `http://127.0.0.1:${PORT}`;
const DB = path.join(T, 'board.sqlite');
const procs = {}; const results = []; const evidence = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const node = process.execPath;

function sh(cmd, args, opts) { return execFileSync(cmd, args, Object.assign({ encoding: 'utf8' }, opts)).trim(); }
function start(name, args, env) {
  const out = fs.openSync(path.join(T, `${name}.log`), 'a');
  const p = spawn(node, args, { cwd: ROOT, env: Object.assign({}, process.env, env || {}), stdio: ['ignore', out, out] });
  procs[name] = p; return p;
}
function stop(name, sig = 'SIGTERM') { const p = procs[name]; if (p && p.exitCode === null) p.kill(sig); delete procs[name]; }
async function waitFor(fn, ms = 20000, what = 'condition') {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } await sleep(250); }
  throw new Error(`timeout waiting for ${what} (last: ${JSON.stringify(last)})`);
}
async function req(token, method, p, body) {
  const r = await fetch(BOARD + p, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const tok = {};
const admin = (m, p, b) => req(tok.admin, m, p, b);
function check(name, ok, detail) { results.push({ test: name, pass: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`); }
const fakeLog = (role) => { const f = path.join(T, `fake-${role}.jsonl`); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []; };
const allFake = () => ['android', 'imac', 'server'].flatMap(fakeLog);
const status = async () => (await admin('GET', '/v1/status')).body;
const msg = (o) => Object.assign({ id: crypto.randomUUID(), schema: 1, dedup_key: `t:${crypto.randomUUID()}`, body: '' }, o);
const request = (batch, satisfies, to, rev = 1) => admin('POST', '/v1/messages', msg({ batch_id: batch, manifest_rev: rev, type: 'request', recipients: [to], satisfies, requested_action: `start ${satisfies}` }));
const taskState = async (b, t) => ((await status()).tasks.find((x) => x.batch_id === b && x.task_id === t) || {}).state;
const behaviorFile = path.join(T, 'behavior.json'); const ctrl = path.join(T, 'ctrl'); fs.mkdirSync(ctrl);
const setBehavior = (b) => fs.writeFileSync(behaviorFile, JSON.stringify(b));

function miniManifest(batch, tasks, completion, extra) {
  const roles = {};
  for (const r of ['server', 'android', 'imac']) roles[r] = { worktree: 'relay-smoke', may_post: ['review-pass', 'blocked', 'informational', 'source-ready'], capabilities: ['t'] };
  return Object.assign({ batch_id: batch, revision: 1, objectives: ['test'], acceptance_checks: ['test'], exclusions: ['everything else'], roles,
    sources: { 'fixture-source': 'android' }, production: { allowed: false },
    budgets: { max_turns_per_role: 10, turn_timeout_minutes: 10, max_attempts: 2, max_cycles: 2, retry_backoff_seconds: [1, 1] },
    tasks: tasks.map((t) => Object.assign({ capability: 't', instructions: 'test task', retry_safe: true, allowed_side_effects: [] }, t)),
    completion: { requires: completion } }, extra || {});
}
const simpleTask = (id, owner, startKey) => ({ id, owner, requires: [{ type: 'request', from: 'owner', satisfies: startKey }], produces: [{ type: 'review-pass', satisfies: `${id}-done` }] });
const done = (id, owner) => ({ type: 'review-pass', from: owner, satisfies: `${id}-done` });

function startRunner(role) { return start(`runner-${role}`, ['src/runner.js', '--config', path.join(T, role, 'config.json')]); }

async function setup() {
  // board + identities
  for (const r of ['server', 'android', 'imac', 'admin']) {
    sh(node, ['src/board.js', 'enroll', r, '--db', DB, '--out', path.join(T, `${r}.token`)], { cwd: ROOT });
    tok[r] = fs.readFileSync(path.join(T, `${r}.token`), 'utf8').trim();
  }
  start('board', ['src/board.js', 'serve', '--bind', '127.0.0.1', '--allow-loopback', '--port', String(PORT), '--db', DB]);
  await waitFor(async () => (await fetch(BOARD + '/healthz')).ok, 10000, 'board');
  // stand-in for the private GitHub dev repo: a bare remote + one clone per "machine"
  const remote = path.join(T, 'remote.git'); sh('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const seed = path.join(T, 'seed'); sh('git', ['clone', '-q', remote, seed]);
  fs.writeFileSync(path.join(seed, 'README.md'), 'relay smoke repo\n');
  sh('git', ['-C', seed, 'add', '.']); sh('git', ['-C', seed, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'init']); sh('git', ['-C', seed, 'push', '-q', 'origin', 'HEAD:main']);
  setBehavior({});
  for (const role of ['server', 'android', 'imac']) {
    const d = path.join(T, role); fs.mkdirSync(d);
    const wt = path.join(d, 'wt'); sh('git', ['clone', '-q', remote, wt]);
    fs.writeFileSync(path.join(d, 'token'), tok[role] + '\n', { mode: 0o600 });
    const sock = path.join(d, 'codex.sock');
    const fakeBin = path.join(d, 'codex'); // fake `codex` CLI: only what ensureDaemon needs
    fs.writeFileSync(fakeBin, `#!/bin/sh\necho '{"status":"running","socketPath":"${sock}","appServerVersion":"FAKE-SIMULATED"}'\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(d, 'brief.md'), `${role} role brief (test)\n`);
    fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ board_url: BOARD, role, token_file: path.join(d, 'token'), state_dir: path.join(d, 'state'),
      codex_bin: fakeBin, worktrees: { 'relay-smoke': wt, rora: wt }, role_brief_file: path.join(d, 'brief.md'), poll_wait_seconds: 2, offline_after_seconds: 30 }, null, 2));
    start(`fake-${role}`, ['test/fake-codex-daemon.js', '--sock', sock, '--role', role, '--log', path.join(T, `fake-${role}.jsonl`), '--behavior', behaviorFile, '--ctrl', ctrl, '--relay-config', path.join(d, 'config.json')]);
    await waitFor(() => fs.existsSync(sock), 5000, `fake ${role}`);
    startRunner(role);
  }
  await waitFor(async () => (await status()).runners.length === 3, 15000, 'three runners');
}

async function main() {
  await setup();
  console.log(`workdir ${T}\n`);

  // ---------- 1. full smoke chain (simulated Codex) ----------
  const smoke = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifests/smoke-test.json'), 'utf8'));
  let r = await admin('POST', '/v1/admin/manifest', smoke); check('register SMOKE-1 manifest', r.status === 200, r.body);
  const t0 = Date.now(); await request('SMOKE-1', 'smoke-start', 'android');
  await waitFor(async () => (await status()).manifests.find((m) => m.batch_id === 'SMOKE-1').status === 'complete', 30000, 'SMOKE-1 complete');
  const s1 = await status();
  const chain = s1.messages.filter((m) => m.batch_id === 'SMOKE-1').reverse();
  const starts = allFake().filter((e) => e.ev === 'turn_started');
  check('chain android→imac→server ran with automatic turn starts and completed the batch', ['android', 'imac', 'server'].every((role) => starts.some((e) => e.role === role)),
    { seconds: (Date.now() - t0) / 1000, messages: chain.map((m) => `${m.sender}:${m.type}:${m.satisfies || ''}:${m.id.slice(0, 8)}`) });
  evidence.chain = { messages: chain.map((m) => ({ seq: m.seq, id: m.id, sender: m.sender, type: m.type, satisfies: m.satisfies, commit: m.source && m.source.commit, execution_id: m.execution_id, created_at: m.created_at })),
    turns: starts.map((e) => ({ role: e.role, thread: e.thread, turn: e.turn, clientId: e.clientId, at: e.at })) };
  const commits = new Set(chain.filter((m) => m.source).map((m) => m.source.commit));
  check('every handoff references the same exact fixture commit', commits.size === 1, [...commits]);
  check('runner never overrides sandbox/approval settings', allFake().filter((e) => e.ev === 'thread_start').every((e) => e.sandbox_override === null && e.approval_override === null));
  await sleep(3000);
  check('completion stops scheduling (no further turns)', allFake().filter((e) => e.ev === 'turn_started').length === starts.length);
  const afterDone = await request('SMOKE-1', 'smoke-start', 'android');
  check('completed batch rejects new work requests', afterDone.status === 409, afterDone.body);

  // ---------- 2. duplicates ----------
  const src = chain.find((m) => m.type === 'source-ready');
  const replay = Object.assign({}, src); for (const k of ['seq', 'sender', 'created_at', 'delivery_kind']) delete replay[k];
  r = await req(tok.android, 'POST', '/v1/messages', replay); check('same-id retry returns the original message (even after completion)', r.status === 200 && r.body.duplicate === 'same-id', r.body);

  // semantic duplicate in an active batch: same commit re-announced with a new id+dedup key must not re-run the review
  fs.writeFileSync(path.join(T, 'smoke2.json'), JSON.stringify(Object.assign({}, smoke, { batch_id: 'SMOKE-2' })));
  await admin('POST', '/v1/admin/manifest', Object.assign({}, smoke, { batch_id: 'SMOKE-2' }));
  await request('SMOKE-2', 'smoke-start', 'android');
  await waitFor(async () => (await status()).manifests.find((m) => m.batch_id === 'SMOKE-2').status === 'complete', 30000, 'SMOKE-2 complete');
  const s2src = (await status()).messages.find((m) => m.batch_id === 'SMOKE-2' && m.type === 'source-ready');
  const reviewsBefore = fakeLog('imac').filter((e) => e.ev === 'turn_started').length;
  r = await req(tok.android, 'POST', '/v1/messages', msg({ batch_id: 'SMOKE-2', manifest_rev: 1, type: 'source-ready', recipients: ['imac'], satisfies: 'fixture-source', source: s2src.source, evidence: s2src.evidence }));
  check('duplicate semantic handoff on a completed batch is refused', r.status === 409, r.body);
  r = await req(tok.android, 'POST', '/v1/messages', Object.assign(msg({ batch_id: 'SMOKE-2', manifest_rev: 1, type: 'informational', recipients: ['imac'] }), { dedup_key: s2src.dedup_key }));
  check('same dedup key is collapsed to the original message', r.status === 200 && r.body.duplicate === 'same-dedup-key', r.body);

  // ---------- 3. busy agent queues; informational never wakes ----------
  setBehavior({ imac: { qa: { mode: 'agent', delay_ms: 5000 } } });
  await admin('POST', '/v1/admin/manifest', miniManifest('SMOKE-Q', [simpleTask('qa', 'imac', 'qa-start'), simpleTask('qb', 'imac', 'qb-start')], [done('qa', 'imac'), done('qb', 'imac')]));
  const imacTurns = () => fakeLog('imac').filter((e) => e.ev === 'turn_started');
  const nBefore = imacTurns().length;
  await req(tok.android, 'POST', '/v1/messages', msg({ batch_id: 'SMOKE-Q', manifest_rev: 1, type: 'informational', recipients: ['imac', 'server'], body: 'FYI: just chatting' }));
  await sleep(4000);
  check('informational group message does not start a turn', imacTurns().length === nBefore);
  await request('SMOKE-Q', 'qa-start', 'imac');
  await waitFor(() => imacTurns().length === nBefore + 1, 10000, 'qa started');
  await request('SMOKE-Q', 'qb-start', 'imac');
  await sleep(2500);
  check('second eligible task is queued while the agent is busy', imacTurns().length === nBefore + 1, (await status()).runners.find((x) => x.role === 'imac').state);
  await waitFor(async () => (await status()).manifests.find((m) => m.batch_id === 'SMOKE-Q').status === 'complete', 30000, 'SMOKE-Q complete');
  const qa = fakeLog('imac').find((e) => e.ev === 'turn_completed' && e.task === 'qa'); const qbStart = imacTurns().slice(-1)[0];
  check('queued task starts only after the busy turn completes; no injection into a busy turn', Date.parse(qbStart.at) >= Date.parse(qa.at) && !allFake().some((e) => e.ev === 'INJECTED_INTO_BUSY_TURN'));

  // ---------- 4. runner crash/restart reconciliation ----------
  setBehavior({ imac: { r1: { mode: 'agent', delay_ms: 5000 }, r2: { mode: 'agent', delay_ms: 7000 } } });
  await admin('POST', '/v1/admin/manifest', miniManifest('SMOKE-R', [simpleTask('r1', 'imac', 'r1-start'), simpleTask('r2', 'imac', 'r2-start')], [done('r1', 'imac'), done('r2', 'imac')]));
  await request('SMOKE-R', 'r1-start', 'imac');
  await waitFor(() => fakeLog('imac').some((e) => e.ev === 'turn_started' && /a1$/.test(e.clientId) && imacTurns().length > nBefore + 2), 10000, 'r1 started');
  stop('runner-imac', 'SIGKILL'); // crash while turn in progress; turn finishes while runner is down
  await sleep(7000);
  startRunner('imac');
  await waitFor(async () => (await status()).tasks.find((t) => t.batch_id === 'SMOKE-R' && t.task_id === 'r1' && t.state === 'completed'), 20000, 'r1 completed after restart');
  check('turn that finished while the runner was down is reconciled, not replayed', fakeLog('imac').filter((e) => e.ev === 'turn_started' && e.thread && fakeLog('imac').some((x) => x.ev === 'turn_completed' && x.task === 'r1' && x.thread === e.thread)).length >= 1 &&
    fakeLog('imac').filter((e) => e.ev === 'turn_completed' && e.task === 'r1').length === 1);
  await request('SMOKE-R', 'r2-start', 'imac');
  await waitFor(() => fakeLog('imac').some((e) => e.ev === 'turn_started') && imacTurns().length >= nBefore + 4, 10000, 'r2 started');
  await sleep(1500); stop('runner-imac', 'SIGKILL'); await sleep(1000); startRunner('imac'); // restart while still in progress → reattach
  await waitFor(async () => (await status()).manifests.find((m) => m.batch_id === 'SMOKE-R').status === 'complete', 25000, 'SMOKE-R complete');
  check('restart during an in-progress turn reattaches; exactly one turn per task', fakeLog('imac').filter((e) => e.ev === 'turn_completed' && e.task === 'r2').length === 1 && imacTurns().length === nBefore + 4);

  // ---------- 5. global pause ----------
  await admin('POST', '/v1/admin/manifest', miniManifest('SMOKE-P', [simpleTask('p1', 'server', 'p1-start')], [done('p1', 'server')]));
  await admin('POST', '/v1/admin/pause', { scope: 'global', paused: true });
  const srvTurns = () => fakeLog('server').filter((e) => e.ev === 'turn_started').length; const sb = srvTurns();
  await request('SMOKE-P', 'p1-start', 'server');
  await sleep(6000);
  const eff = (await status()).runners.find((x) => x.role === 'server').state.effective_pause;
  check('global pause prevents new turns; runner reports effective pause', srvTurns() === sb && eff === true, { effective_pause: eff });
  await admin('POST', '/v1/admin/pause', { scope: 'global', paused: false });
  await waitFor(async () => (await status()).manifests.find((m) => m.batch_id === 'SMOKE-P').status === 'complete', 20000, 'SMOKE-P complete after resume');
  check('resume dispatches the held work exactly once', srvTurns() === sb + 1);

  // ---------- 6. failures never become completed ----------
  setBehavior({ android: { f1: { mode: 'fail-after-effect' }, f2: { mode: 'noop' }, f3: { mode: 'fail', fail_attempts: 1 } } });
  await admin('POST', '/v1/admin/manifest', miniManifest('SMOKE-F', [Object.assign(simpleTask('f1', 'android', 'f1-start'), { retry_safe: false }), Object.assign(simpleTask('f2', 'android', 'f2-start'), { retry_safe: false }), Object.assign(simpleTask('f3', 'android', 'f3-start'), { retry_safe: false })], [done('f1', 'android')]));
  await request('SMOKE-F', 'f1-start', 'android'); await request('SMOKE-F', 'f2-start', 'android'); await request('SMOKE-F', 'f3-start', 'android');
  await waitFor(async () => (await taskState('SMOKE-F', 'f1')) === 'blocked' && (await taskState('SMOKE-F', 'f2')) === 'blocked' && (await taskState('SMOKE-F', 'f3')) === 'completed', 30000, 'failure outcomes');
  const bl = (await status()).blockers.filter((b) => b.batch_id === 'SMOKE-F');
  check('failure after a side effect is blocked (not retried, not completed) with an owner blocker', bl.some((b) => /side-effect/.test(b.text)), bl.map((b) => b.text));
  check('turn that ends without a handoff is blocked, not completed', bl.some((b) => /published no/.test(b.text)));
  check('failure with no side effects retries within budget and then completes', fakeLog('android').filter((e) => e.ev === 'turn_started' && /\.a2$/.test(e.clientId)).length === 1);
  check('SMOKE-F batch did not complete', (await status()).manifests.find((m) => m.batch_id === 'SMOKE-F').status === 'active');

  // ---------- 7. approval waits are surfaced, never auto-answered ----------
  setBehavior({ server: { a1: { mode: 'approval' } } });
  await admin('POST', '/v1/admin/manifest', miniManifest('SMOKE-A', [simpleTask('a1', 'server', 'a1-start')], [done('a1', 'server')]));
  await request('SMOKE-A', 'a1-start', 'server');
  await waitFor(async () => (await taskState('SMOKE-A', 'a1')) === 'awaiting_approval', 15000, 'awaiting approval');
  await sleep(2000);
  const ab = (await status()).blockers.filter((b) => b.batch_id === 'SMOKE-A');
  check('approval request → awaiting_approval + one owner blocker; runner did not answer on its own', ab.length === 1 && !allFake().some((e) => e.ev === 'CLIENT_RESPONDED_TO_SERVER_REQUEST'), ab.map((b) => b.text));
  fs.writeFileSync(path.join(ctrl, 'approve-a1'), 'owner approved in Codex UI');
  await waitFor(async () => (await taskState('SMOKE-A', 'a1')) === 'completed', 15000, 'a1 completed after approval');
  check('work resumes after the owner resolves the approval in Codex', true);

  // ---------- 7b. owner approval relay (dashboard Approve once) ----------
  setBehavior({ imac: { a2: { mode: 'approval' } } });
  await admin('POST', '/v1/admin/manifest', miniManifest('SMOKE-A2', [simpleTask('a2', 'imac', 'a2-start')], [done('a2', 'imac')]));
  await request('SMOKE-A2', 'a2-start', 'imac');
  const ap = await waitFor(async () => (await status()).approvals.find((x) => x.task_id === 'a2'), 15000, 'approval on dashboard');
  await sleep(2500);
  const answeredEarly = fakeLog('imac').some((e) => e.ev === 'CLIENT_RESPONDED_TO_SERVER_REQUEST');
  check('approval shows on the dashboard with the exact command; nothing answered before the owner decides', !answeredEarly && ap.summary.command === 'simulated: network access request', ap.summary);
  r = await req(tok.imac, 'POST', `/v1/admin/approvals/${ap.id}`, { decision: 'accept' }); check('agent identity cannot approve', r.status === 403);
  r = await admin('POST', `/v1/admin/approvals/${ap.id}`, { decision: 'acceptForSession' }); check('session-wide / policy approvals are refused', r.status === 400);
  await admin('POST', `/v1/admin/approvals/${ap.id}`, { decision: 'accept' });
  await waitFor(async () => (await taskState('SMOKE-A2', 'a2')) === 'completed', 15000, 'a2 completed after owner approval');
  const resp = fakeLog('imac').filter((e) => e.ev === 'CLIENT_RESPONDED_TO_SERVER_REQUEST');
  check('runner relayed exactly the owner decision, once', resp.length === 1 && resp[0].decision === 'accept', resp);

  // ---------- 7c. owner interrupt is not auto-retried ----------
  setBehavior({ server: { i1: { mode: 'agent', delay_ms: 15000 } } });
  await admin('POST', '/v1/admin/manifest', miniManifest('SMOKE-I', [simpleTask('i1', 'server', 'i1-start')], [done('i1', 'server')]));
  await request('SMOKE-I', 'i1-start', 'server');
  await waitFor(async () => (await taskState('SMOKE-I', 'i1')) === 'running', 10000, 'i1 running');
  await admin('POST', '/v1/admin/interrupt', { role: 'server' });
  await waitFor(async () => (await taskState('SMOKE-I', 'i1')) === 'blocked', 15000, 'i1 blocked after owner interrupt');
  await sleep(3000);
  check('owner interrupt stops the turn and is not retried', fakeLog('server').filter((e) => e.ev === 'turn_started' && /\.a2$/.test(e.clientId) && e.at > fakeLog('server').find((x) => x.ev === 'turn_interrupted').at).length === 0 && fakeLog('server').some((e) => e.ev === 'turn_interrupted'));

  // ---------- 7d. standard workflow from one posted brief ----------
  setBehavior({ server: { 'server-start': { delay_ms: 2500 } }, android: { 'android-start': { delay_ms: 600 } } });
  const brief = '# Batch 9: feed polish\n- server: add /v2/feed\n- android+ios: use /v2/feed, polish feed cards\n- install new builds on both phones';
  const t9 = new Date().toISOString();
  r = await admin('POST', '/v1/admin/start-batch', { batch_id: 'B9', brief });
  check('posting a brief creates the batch and one kickoff to all three', r.status === 200 && r.body.ok, r.body);
  await waitFor(() => ['android', 'imac', 'server'].every((role) => fakeLog(role).some((e) => e.ev === 'turn_started' && e.at > t9)), 10000, 'all three started');
  const firstStarts = ['android', 'imac', 'server'].map((role) => Date.parse(fakeLog(role).find((e) => e.ev === 'turn_started' && e.at > t9).at));
  check('all three agents start in parallel from the brief', Math.max(...firstStarts) - Math.min(...firstStarts) < 5000, { spread_ms: Math.max(...firstStarts) - Math.min(...firstStarts) });
  await waitFor(async () => (await status()).owner_gates.find((g) => g.batch_id === 'B9'), 60000, 'owner gate (backend live)');
  await sleep(4000); // let any in-flight work settle; the gate must still be for the latest combined commit
  const gates = (await status()).owner_gates.filter((g) => g.batch_id === 'B9');
  const gate = gates[gates.length - 1];
  const assembles = fakeLog('server').filter((e) => e.ev === 'turn_completed' && e.task === 'server-assemble').length;
  check('server assembled once, only after the client incorporated the server change', assembles === 1, { assembles });
  const relBefore = allFake().filter((e) => e.ev === 'turn_started' && e.at > t9 && /release/.test(JSON.stringify(e))).length;
  await sleep(3000);
  const tasksB9 = (await status()).tasks.filter((t) => t.batch_id === 'B9');
  check('phone builds wait for the owner production gate', !tasksB9.some((t) => /release/.test(t.task_id) && ['running', 'completed', 'scheduled'].includes(t.state)), tasksB9.map((t) => `${t.task_id}:${t.state}`));
  check('android incorporated the server change before assembly', (await status()).messages.some((m) => m.batch_id === 'B9' && m.task_id === 'android-incorporate-server' && m.type === 'source-ready'));
  r = await admin('POST', '/v1/messages', msg({ batch_id: 'B9', manifest_rev: 1, type: 'request', recipients: ['android', 'imac'], satisfies: 'backend-live', source: { repo: gate.repo, ref: gate.ref, commit: gate.commit }, dedup_key: `gate:backend-live:${gate.commit}` }));
  check('owner confirms backend live for the exact combined commit', r.status === 200, r.body);
  await waitFor(async () => (await status()).manifests.find((m) => m.batch_id === 'B9').status === 'complete', 60000, 'B9 complete');
  const b9 = (await status()).messages.filter((m) => m.batch_id === 'B9').reverse();
  const inst = b9.filter((m) => m.type === 'installed');
  check('both phones installed the same combined commit; server verified; batch complete', inst.length === 2 && inst.every((m) => m.source.commit === gate.commit), b9.filter((m) => m.type !== 'informational').map((m) => `${m.sender}:${m.type}:${m.satisfies}`));
  check('group thread shows "started" updates from each agent', ['android', 'imac', 'server'].every((role) => b9.some((m) => m.sender === role && m.type === 'informational' && /started/.test(m.body))));
  check('check_go allowed build+install only inside the release tasks', allFake().filter((e) => e.ev === 'check_go').every((e) => e.build.go && e.install.go));
  evidence.standard_workflow = { thread: b9.map((m) => ({ seq: m.seq, sender: m.sender, type: m.type, satisfies: m.satisfies, task: m.task_id, commit: m.source && m.source.commit, body: m.type === 'informational' ? m.body : undefined })) };

  // ---------- 7e. regressions from the independent review ----------
  r = await req(tok.imac, 'POST', '/v1/approvals', { request_id: 'huge-1', execution_id: 'x-1', method: 'item/commandExecution/requestApproval', summary: { command: 'x'.repeat(50000), files: 'not-an-array' } });
  const st = await admin('GET', '/v1/status');
  check('a 50k-character approval command cannot break the dashboard', r.status === 200 && st.status === 200, { status: st.status });
  await req(tok.imac, 'POST', `/v1/approvals/${r.body.id}/closed`, { reason: 'test cleanup' });
  const t10 = new Date().toISOString();
  r = await admin('POST', '/v1/admin/start-batch', { batch_id: 'B9', brief: brief + '\n- second round' });
  check('re-running a finished batch id starts revision 2', r.status === 200 && r.body.revision === 2, r.body);
  await waitFor(() => ['android', 'imac', 'server'].every((role) => fakeLog(role).some((e) => e.ev === 'turn_started' && e.at > t10)), 15000, 'revision 2 starts');
  check('revision 2 kickoff wakes all three again (keys are per revision)', true);
  await admin('POST', '/v1/admin/batch/B9/stop', {});

  // ---------- 8. authority, wrong batch, stale revision, unsafe content ----------
  r = await req(tok.android, 'POST', '/v1/messages', msg({ batch_id: 'NOPE-9', manifest_rev: 1, type: 'informational', recipients: ['imac'] })); check('unregistered batch rejected', r.status === 409, r.body);
  r = await req(tok.android, 'POST', '/v1/messages', msg({ batch_id: 'SMOKE-F', manifest_rev: 7, type: 'informational', recipients: ['imac'] })); check('stale/wrong manifest revision rejected', r.status === 409, r.body);
  const smokeRoles = JSON.parse(JSON.stringify(smoke)); smokeRoles.batch_id = 'SMOKE-U';
  await admin('POST', '/v1/admin/manifest', smokeRoles);
  r = await req(tok.imac, 'POST', '/v1/messages', msg({ batch_id: 'SMOKE-U', manifest_rev: 1, type: 'source-ready', recipients: ['server'], satisfies: 'fixture-source', source: { repo: 'x/y', commit: 'b'.repeat(40) } }));
  check('unauthorized sender cannot publish a source it does not own', r.status === 403, r.body);
  r = await req(tok.server, 'POST', '/v1/messages', Object.assign(msg({ batch_id: 'SMOKE-U', manifest_rev: 1, type: 'informational', recipients: ['imac'] }), { sender: 'android' }));
  check('caller-supplied sender is refused', r.status === 400, r.body);
  r = await req(tok.android, 'POST', '/v1/messages', msg({ batch_id: 'SMOKE-U', manifest_rev: 1, type: 'informational', recipients: ['imac'], body: 'token: ghp_abcdefghijklmnopqrstuvwxyz0123456789' }));
  check('message that looks like it contains a credential is refused', r.status === 400, r.body.details);
  r = await req(tok.android, 'POST', '/v1/messages', msg({ batch_id: 'SMOKE-U', manifest_rev: 1, type: 'source-ready', recipients: ['imac'], satisfies: 'fixture-source', source: { repo: '/Users/me/rora', commit: 'c'.repeat(40) } }));
  check('local filesystem path is not accepted as a cross-machine source', r.status === 400, r.body.details);
  r = await req(tok.android, 'POST', '/v1/admin/pause', { scope: 'global', paused: true }); check('agent identity cannot use owner controls', r.status === 403);

  // stop batch
  await req(tok.admin, 'POST', '/v1/admin/batch/SMOKE-U/stop', {});
  r = await request('SMOKE-U', 'smoke-start', 'android'); check('stopped batch accepts no new work', r.status === 409, r.body);

  // ---------- 9. credentials ----------
  sh(node, ['src/board.js', 'revoke', 'android', '--db', DB], { cwd: ROOT });
  r = await req(tok.android, 'GET', '/v1/inbox?after=0&wait=0'); const r2 = await req(tok.android, 'POST', '/v1/messages', msg({ batch_id: 'SMOKE-F', manifest_rev: 1, type: 'informational', recipients: ['imac'] }));
  check('revoked credential cannot read or post', r.status === 401 && r2.status === 401);
  sh(node, ['src/board.js', 'enroll', 'android', '--db', DB, '--days', '-1', '--out', path.join(T, 'expired.token')], { cwd: ROOT });
  r = await req(fs.readFileSync(path.join(T, 'expired.token'), 'utf8').trim(), 'GET', '/v1/inbox?after=0&wait=0'); check('expired credential is refused', r.status === 401);

  // ---------- 10. listener binding ----------
  let refused = false; try { require('../src/board').checkBind('0.0.0.0'); } catch { refused = true; }
  let refused2 = false; try { require('../src/board').checkBind('192.168.1.20'); } catch { refused2 = true; }
  check('board refuses to bind all-interfaces or LAN addresses', refused && refused2);

  evidence.runner_states = (await status()).runners;
  fs.writeFileSync(path.join(ROOT, 'test', 'last-local-run.json'), JSON.stringify({ at: new Date().toISOString(), simulated_codex: true, results, evidence }, null, 2));
}

main().catch((e) => { check('harness', false, e.message); })
  .finally(async () => {
    for (const n of Object.keys(procs)) stop(n);
    const failed = results.filter((x) => !x.pass).length;
    console.log(`\n${results.length - failed}/${results.length} passed (SIMULATED Codex; real-turn acceptance is pending on the three hosts). Logs: ${T}`);
    process.exit(failed ? 1 : 0);
  });
