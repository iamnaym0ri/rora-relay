#!/usr/bin/env node
'use strict';
// Server-side driver for the real-host coordination checks D1-D5 (manifests/acceptance/ACCEPT-D*.json).
// It reads the board database read-only, posts the harmless test inputs with the server's own relay identity,
// restarts the server runner where D3 calls for it, and records a timeline plus pass/fail results.
// The owner registers the manifests and drives D4 (pause, request, resume); the laptop's setup agent arms and
// performs the laptop runner restart for D3. Nothing here touches Rora, production, phones or the Codex daemon.
// Usage: node test/acceptance-driver.js --out DIR [--db board.sqlite] [--config server-relay-config.json]
//        [--restart-cmd CMD] [--log-cmd CMD (with {since} = epoch seconds)] [--only D4,D1,D2,D5,D3]
process.removeAllListeners('warning');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { loadConfig, BoardClient } = require('../src/lib/client');
const { newId } = require('../src/lib/contract');
const { CodexClient, threadAccess } = require('../src/lib/codex');

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('out'); if (!OUT) throw new Error('--out DIR required');
fs.mkdirSync(OUT, { recursive: true });
const DB = arg('db', path.join(os.homedir(), '.local/share/rora-relay/board.sqlite'));
const cfg = loadConfig(arg('config'));
if (cfg.role !== 'server') throw new Error('the driver posts as the server identity only');
const RESTART = arg('restart-cmd', 'systemctl --user restart rora-relay-runner');
const LOGCMD = arg('log-cmd', 'journalctl --user -u rora-relay-runner -o short-iso --no-pager --since @{since}');
const ONLY = arg('only', 'D4,D1,D2,D5,D3').split(',');
const board = new BoardClient(cfg);
const db = new DatabaseSync(DB, { readOnly: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (t) => new Date(t).toISOString();
const ROLES = ['server', 'android', 'imac'];
// A label only: the SMOKE-2 fixture commit (exists on GitHub). No test task fetches or inspects it.
const SRC = { repo: 'github.com/iamnaym0ri/rora-relay', ref: 'smoke/android-mva6imxl-ew8tm', commit: 'c90a6a0567ffe405bd3dd2f201337bfc0b86d04b' };

// ---------- evidence ----------
const TL = path.join(OUT, 'timeline.jsonl');
const rec = (ev, o) => fs.appendFileSync(TL, JSON.stringify(Object.assign({ at: new Date().toISOString(), ev }, o)) + '\n');
const results = [];
function check(id, name, ok, detail) {
  results.push({ id, check: name, pass: Boolean(ok), detail: detail ?? null });
  rec('check', { id, name, pass: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`);
}
const save = () => fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ at: new Date().toISOString(), host: os.hostname(), board: cfg.board_url, results }, null, 2));

// ---------- read-only board queries ----------
const q = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const task = (b, t) => one('SELECT * FROM task_status WHERE batch_id=? AND task_id=?', b, t) || {};
const manifest = (b) => one('SELECT status, completed_at, stopped_at FROM manifests WHERE batch_id=? ORDER BY revision DESC LIMIT 1', b) || {};
const msgs = (b, where = '1=1', ...a) => q(`SELECT seq, id, sender, type, satisfies, task_id, dedup_key, created_at, json FROM messages WHERE batch_id=? AND ${where} ORDER BY seq`, b, ...a);
const started = (b, t) => msgs(b, "type='informational' AND dedup_key LIKE 'started:%' AND task_id=?", t);
const control = (k) => { const r = one('SELECT value FROM controls WHERE key=?', k); return r ? JSON.parse(r.value) : null; };
const runner = (role) => { const r = one('SELECT last_contact, state FROM runners WHERE role=?', role); return r ? Object.assign({ last_contact: r.last_contact }, JSON.parse(r.state)) : {}; };
const delivery = (id, to) => one('SELECT state, note, processed_at FROM deliveries WHERE message_id=? AND recipient=?', id, to) || {};
const blockersOf = (b) => q('SELECT id, key, role, text, created_at, resolved_at FROM blockers WHERE batch_id=? ORDER BY id', b);

// The poller records every change while the driver runs; `first` keeps the first time a task reached a state.
const T0 = Date.now();
const seen = { seq: (one('SELECT COALESCE(MAX(seq),0) s FROM messages') || {}).s || 0, tasks: {}, runners: {}, controls: {}, blockers: {}, manifests: {}, deliveries: {}, contact: {} };
const first = {};
function poll() {
  for (const m of q('SELECT seq, id, sender, batch_id, type, satisfies, task_id, dedup_key, created_at, json FROM messages WHERE seq>? ORDER BY seq', seen.seq)) {
    const j = JSON.parse(m.json); seen.seq = m.seq;
    rec('message', { seq: m.seq, id: m.id, sender: m.sender, batch: m.batch_id, type: m.type, satisfies: m.satisfies, task: m.task_id, dedup: m.dedup_key, created_at: m.created_at,
      execution_id: j.execution_id, causation_id: j.causation_id, commit: j.source && j.source.commit, body: (j.body || '').slice(0, 160) });
  }
  for (const t of q("SELECT * FROM task_status WHERE batch_id LIKE 'ACCEPT-%'")) {
    const k = `${t.batch_id}/${t.task_id}`; const v = `${t.state}|${t.execution_id}|${t.detail}`;
    if (seen.tasks[k] !== v) { seen.tasks[k] = v; rec('task', { batch: t.batch_id, task: t.task_id, role: t.role, state: t.state, execution_id: t.execution_id, detail: t.detail, updated_at: t.updated_at }); }
    const fk = `${k}/${t.state}`; if (!first[fk]) first[fk] = t.updated_at;
  }
  for (const r of q('SELECT role, last_contact, state FROM runners')) {
    const s = JSON.parse(r.state);
    const v = JSON.stringify([s.queue_length, s.active && s.active.execution_id, s.active && s.active.state, s.effective_pause, s.codex_connected, s.codex_version, s.codex_transport, s.full_access, s.last_error]);
    if (seen.runners[r.role] !== v) { seen.runners[r.role] = v; rec('runner', { role: r.role, last_contact: r.last_contact, queue_length: s.queue_length, active: s.active, effective_pause: s.effective_pause, codex_connected: s.codex_connected, codex_version: s.codex_version, transport: s.codex_transport, full_access: s.full_access, last_error: s.last_error }); }
    const prev = seen.contact[r.role]; seen.contact[r.role] = r.last_contact;
    if (prev && Date.parse(r.last_contact) - Date.parse(prev) > 40000) rec('contact-gap', { role: r.role, from: prev, to: r.last_contact, seconds: (Date.parse(r.last_contact) - Date.parse(prev)) / 1000 });
  }
  for (const c of q('SELECT key, value, updated_at FROM controls')) if (seen.controls[c.key] !== c.value) { seen.controls[c.key] = c.value; rec('control', c); }
  for (const b of q("SELECT id, key, batch_id, role, text, created_at, resolved_at FROM blockers WHERE batch_id LIKE 'ACCEPT-%'")) {
    const v = `${b.created_at}|${b.resolved_at}`; if (seen.blockers[b.id] !== v) { seen.blockers[b.id] = v; rec('blocker', b); }
  }
  for (const m of q("SELECT batch_id, revision, status, registered_at, completed_at, stopped_at FROM manifests WHERE batch_id LIKE 'ACCEPT-%'")) {
    const v = m.status; if (seen.manifests[m.batch_id] !== v) { seen.manifests[m.batch_id] = v; rec('manifest', m); }
  }
  for (const d of q("SELECT d.message_id, d.recipient, d.kind, d.state, d.note, d.processed_at, m.seq, m.batch_id FROM deliveries d JOIN messages m ON m.id=d.message_id WHERE m.batch_id LIKE 'ACCEPT-%' AND d.state='processed'")) {
    const k = `${d.message_id}/${d.recipient}`; if (!seen.deliveries[k]) { seen.deliveries[k] = 1; rec('processed', d); }
  }
}
async function waitFor(label, ms, fn) {
  const end = Date.now() + ms;
  for (;;) { poll(); const v = fn(); if (v) return v; if (Date.now() > end) { rec('timeout', { label }); console.log(`timeout: ${label}`); return null; } await sleep(1000); }
}
async function hold(ms) { const end = Date.now() + ms; while (Date.now() < end) { poll(); await sleep(1000); } }

// ---------- posting (server identity) ----------
function message(batch, f) {
  return Object.assign({ id: newId(), schema: 1, batch_id: batch, manifest_rev: 1, task_id: null, recipients: ['server'], satisfies: null, requested_action: null,
    source: null, artifacts: [], evidence: ['posted by the acceptance driver on the server (a test input, not a Codex turn)'], causation_id: null, execution_id: null, body: '' }, f);
}
const sourceReady = (batch, satisfies, to, dedup, body) => message(batch, { type: 'source-ready', recipients: [to], satisfies, source: SRC, dedup_key: dedup, body,
  requested_action: `acceptance test input for ${satisfies}; follow your task instructions` });
async function post(label, m) {
  try { const r = await board.post(m); rec('post', { label, id: m.id, dedup: m.dedup_key, result: r }); return Object.assign({ ok: true }, r); }
  catch (e) { rec('post', { label, id: m.id, dedup: m.dedup_key, status: e.status, error: e.message }); return { ok: false, status: e.status, error: e.message }; }
}

// ---------- server runner ----------
function restartServerRunner(label) {
  const since = Math.floor(Date.now() / 1000) - 1;
  execSync(RESTART, { stdio: 'ignore', shell: '/bin/sh' });
  rec('server-runner-restart', { label, cmd: RESTART });
  return since;
}
function serverLog(since) {
  try { return execSync(LOGCMD.replace('{since}', String(since)), { encoding: 'utf8', shell: '/bin/sh' }); } catch (e) { return `log unavailable: ${e.message}`; }
}
const logLines = (since, re) => serverLog(since).split('\n').filter((l) => re.test(l));

// ---------- checks ----------
async function D4() {
  const B = 'ACCEPT-D4';
  console.log('D4: waiting for the owner to pause globally (owner script)…');
  if (!(await waitFor('D4 owner pause', 3 * 3600e3, () => control('pause:global') === true))) return check('D4', 'owner turned the global pause on', false, 'no pause within 3 h');
  const pausedAt = Date.now(); const since = Math.floor(pausedAt / 1000) - 5;
  const reqMsg = await waitFor('D4 owner request', 15 * 60e3, () => msgs(B, "type='request'")[0]);
  if (!reqMsg) return check('D4', 'owner request posted while paused', false, 'no request within 15 min');
  check('D4', 'owner request arrived while the global pause was on', control('pause:global') === true, { request: reqMsg.id, seq: reqMsg.seq, at: reqMsg.created_at });
  const sched = await waitFor('D4 tasks scheduled while paused', 120e3, () => ROLES.every((r) => task(B, `d4-${r}`).state === 'scheduled'));
  check('D4', 'all three runners evaluated the request and hold their task as scheduled', Boolean(sched), Object.fromEntries(ROLES.map((r) => [r, task(B, `d4-${r}`).state])));
  await hold(15000);
  const during = Object.fromEntries(ROLES.map((r) => { const s = runner(r); return [r, { effective_pause: s.effective_pause, active: s.active ? s.active.task_id : null, task: task(B, `d4-${r}`).state }]; }));
  check('D4', 'every runner reports the pause as in effect and idle (dashboard "paused (idle)")', ROLES.every((r) => during[r].effective_pause === true && !during[r].active), during);
  const resumed = await waitFor('D4 owner resume', 30 * 60e3, () => control('pause:global') === false);
  const resumedAt = resumed ? Date.now() : null;
  const pausedFor = resumedAt ? Math.round((resumedAt - pausedAt) / 1000) : null;
  const early = ROLES.flatMap((r) => started(B, `d4-${r}`)).filter((m) => !resumedAt || Date.parse(m.created_at) < resumedAt - 1500);
  const ranEarly = ROLES.filter((r) => first[`${B}/d4-${r}/running`] && (!resumedAt || Date.parse(first[`${B}/d4-${r}/running`]) < resumedAt - 1500));
  check('D4', 'no Codex turn started anywhere while paused', early.length === 0 && ranEarly.length === 0, { paused_seconds: pausedFor, started_before_resume: early.map((m) => m.id), running_before_resume: ranEarly });
  const held = logLines(since, /held/).length;
  check('D4', 'server runner log shows dispatch held by the pause', held > 0, { held_lines: held });
  if (!resumed) return check('D4', 'owner resumed', false, 'no resume within 30 min');
  const done = await waitFor('D4 batch complete', 15 * 60e3, () => manifest(B).status === 'complete');
  const per = Object.fromEntries(ROLES.map((r) => [r, started(B, `d4-${r}`).map((m) => m.created_at)]));
  check('D4', 'after resume each machine ran its task exactly once and the batch completed', Boolean(done) && ROLES.every((r) => per[r].length === 1), { started: per, completed_at: manifest(B).completed_at });
}

async function D1() {
  const B = 'ACCEPT-D1';
  const s1 = sourceReady(B, 'd1-source', 'imac', 'd1-original', 'D1 original source-ready (acceptance test input).');
  const p1 = await post('D1 original', s1);
  check('D1', 'original source-ready accepted', p1.ok && p1.duplicate === false, p1);
  const run = await waitFor('D1 imac turn running', 10 * 60e3, () => task(B, 'd1-ack').state === 'running' && task(B, 'd1-ack'));
  if (!run) return check('D1', 'imac started the d1-ack turn', false, task(B, 'd1-ack'));
  const exec = run.execution_id; await hold(5000);
  const p2 = await post('D1 same-id resend', s1);
  check('D1', 'resend with the same message id is collapsed to the original (not stored)', p2.ok && p2.duplicate === 'same-id' && p2.seq === p1.seq, p2);
  const p3 = await post('D1 same dedup key, new id', Object.assign({}, s1, { id: newId() }));
  check('D1', 'new message id with the same dedup key is collapsed to the original (not stored)', p3.ok && p3.duplicate === 'same-dedup-key' && p3.id === s1.id, p3);
  const s4 = sourceReady(B, 'd1-source', 'imac', 'd1-duplicate-during-turn', 'D1 duplicate of the same commit while the turn runs (acceptance test input).');
  const p4 = await post('D1 semantic duplicate during the turn', s4);
  check('D1', 'semantic duplicate (same commit, new id and dedup key) is stored and delivered as a new message', p4.ok && p4.duplicate === false, p4);
  const done = await waitFor('D1 imac task completed', 15 * 60e3, () => task(B, 'd1-ack').state === 'completed');
  const d4 = delivery(s4.id, 'imac');
  check('D1', 'imac processed the duplicate during its turn without starting a second turn', Boolean(done) && d4.state === 'processed' && started(B, 'd1-ack').length === 1 && task(B, 'd1-ack').execution_id === exec,
    { delivery: d4, started: started(B, 'd1-ack').length, execution: task(B, 'd1-ack').execution_id });
  const s5 = sourceReady(B, 'd1-source', 'imac', 'd1-duplicate-after-completion', 'D1 duplicate of the same commit after the task completed (acceptance test input).');
  const p5 = await post('D1 semantic duplicate after completion', s5);
  await waitFor('D1 duplicate after completion processed by imac', 3 * 60e3, () => delivery(s5.id, 'imac').state === 'processed');
  await hold(30000);
  const st = started(B, 'd1-ack'); const t = task(B, 'd1-ack'); const im = runner('imac');
  check('D1', 'duplicate after the task completed starts no new work', p5.ok && p5.duplicate === false && delivery(s5.id, 'imac').state === 'processed' && st.length === 1 && t.state === 'completed' && t.execution_id === exec && !(im.active && im.active.task_id === 'd1-ack'),
    { delivery: delivery(s5.id, 'imac'), started: st.map((m) => m.created_at), task: { state: t.state, execution_id: t.execution_id }, imac_active: im.active });
  const passes = msgs(B, "sender='imac' AND type='review-pass'");
  check('D1', 'exactly one review-pass from imac', passes.length === 1, passes.map((m) => m.id));
  const close = await post('D1 close', message(B, { type: 'review-pass', recipients: ['imac'], satisfies: 'd1-close', source: SRC, dedup_key: 'd1-close', causation_id: passes[0] ? passes[0].id : null, body: 'D1 driver: duplicates delivered; closing the test batch.', requested_action: 'none' }));
  const complete = await waitFor('D1 batch complete', 60e3, () => manifest(B).status === 'complete');
  check('D1', 'batch completed on the close message', close.ok && Boolean(complete), manifest(B));
  const p6 = await post('D1 duplicate after batch complete', sourceReady(B, 'd1-source', 'imac', 'd1-duplicate-after-batch', 'D1 duplicate after the batch completed.'));
  check('D1', 'a further duplicate after the batch completed is refused by the board', !p6.ok && p6.status === 409, p6);
}

async function D2() {
  const B = 'ACCEPT-D2';
  const a = await post('D2 first input', sourceReady(B, 'd2-source-a', 'imac', 'd2-source-a', 'D2 first input (acceptance test).'));
  const run = await waitFor('D2 first turn running', 10 * 60e3, () => task(B, 'd2-first').state === 'running' && task(B, 'd2-first'));
  if (!a.ok || !run) return check('D2', 'imac started d2-first', false, { post: a, task: task(B, 'd2-first') });
  await hold(5000);
  const b = await post('D2 second input while busy', sourceReady(B, 'd2-source-b', 'imac', 'd2-source-b', 'D2 second input while imac is busy (acceptance test).'));
  const queued = await waitFor('D2 second task queued', 120e3, () => task(B, 'd2-second').state === 'scheduled' && runner('imac').queue_length >= 1 && task(B, 'd2-first').state === 'running');
  const im = runner('imac');
  check('D2', 'second input queued while the first turn runs (task scheduled, queue length 1, no second turn)', b.ok && Boolean(queued) && started(B, 'd2-second').length === 0,
    { second: task(B, 'd2-second').state, queue_length: im.queue_length, active: im.active && im.active.task_id });
  const done = await waitFor('D2 batch complete', 20 * 60e3, () => manifest(B).status === 'complete');
  const firstDone = first[`${B}/d2-first/completed`]; const secondStart = started(B, 'd2-second')[0];
  const firstPass = msgs(B, "sender='imac' AND type='review-pass' AND satisfies='d2-first-done'")[0];
  check('D2', 'second turn started only after the first completed; one turn each; batch complete',
    Boolean(done) && secondStart && firstDone && Date.parse(secondStart.created_at) >= Date.parse(firstDone) && started(B, 'd2-first').length === 1 && started(B, 'd2-second').length === 1,
    { first_pass: firstPass && firstPass.created_at, first_completed: firstDone, second_started: secondStart && secondStart.created_at, starts: [started(B, 'd2-first').length, started(B, 'd2-second').length] });
}

async function D5() {
  const B = 'ACCEPT-D5';
  const s = await post('D5 input', sourceReady(B, 'd5-source', 'imac', 'd5-source', 'D5 input (acceptance test): both tasks are meant to end blocked.'));
  const done = await waitFor('D5 both tasks blocked', 20 * 60e3, () => ['d5-no-handoff', 'd5-reports-blocked'].every((t) => task(B, t).state === 'blocked'));
  await hold(30000);
  const a = task(B, 'd5-no-handoff'); const b = task(B, 'd5-reports-blocked'); const bl = blockersOf(B);
  check('D5', 'turn that ended without a handoff is recorded blocked with a no-handoff blocker', s.ok && Boolean(done) && a.state === 'blocked' && bl.some((x) => x.key === `imac:nohandoff:${a.execution_id}`),
    { state: a.state, detail: a.detail, claimed_completed_by_agent: Boolean(first[`${B}/d5-no-handoff/completed`]), blockers: bl.map((x) => x.key) });
  const blockedMsg = msgs(B, "sender='imac' AND type='blocked'")[0];
  check('D5', 'agent-reported blocked is recorded blocked with its blocker', b.state === 'blocked' && Boolean(blockedMsg) && bl.some((x) => x.key === `msg:${blockedMsg.id}`), { state: b.state, detail: b.detail, message: blockedMsg && blockedMsg.id });
  check('D5', 'neither task ends completed and the batch does not complete', a.state !== 'completed' && b.state !== 'completed' && manifest(B).status === 'active' && msgs(B, "sender='imac' AND type='review-pass'").length === 0,
    { batch: manifest(B).status, final: [a.state, b.state] });
}

async function D3() {
  const B = 'ACCEPT-D3';
  console.log('D3: waiting for the laptop setup agent to arm its restart watcher…');
  const armed = await waitFor('D3 laptop armed', 4 * 3600e3, () => msgs(B, "sender='android' AND type='informational' AND dedup_key='d3-restart-watcher-armed'")[0]);
  if (!armed) return check('D3', 'laptop restart watcher armed', false, 'not armed within 4 h');
  const t3 = new Date().toISOString();
  const a = await post('D3 long input', sourceReady(B, 'd3-source-a', 'android', 'd3-source-a', 'D3 long-task input (acceptance test).'));
  const run = await waitFor('D3 laptop d3-hold running', 10 * 60e3, () => task(B, 'd3-hold').state === 'running' && task(B, 'd3-hold'));
  if (!a.ok || !run) return check('D3', 'laptop started d3-hold', false, { post: a, task: task(B, 'd3-hold') });
  await hold(5000);
  const b = await post('D3 queued input', sourceReady(B, 'd3-source-b', 'android', 'd3-source-b', 'D3 queued-task input while the laptop is busy (acceptance test).'));
  const queued = await waitFor('D3 laptop d3-queued scheduled', 120e3, () => task(B, 'd3-queued').state === 'scheduled');
  check('D3', 'laptop queued d3-queued behind the running d3-hold', b.ok && Boolean(queued), { hold: task(B, 'd3-hold').state, queued: task(B, 'd3-queued').state, queue_length: runner('android').queue_length });
  // Server restart while its own task waits for inputs (waiting work): nothing may start or replay.
  await hold(10000);
  const sinceW = restartServerRunner('waiting: d3-server-hold awaiting its inputs');
  await hold(20000);
  const wl = serverLog(sinceW);
  check('D3', 'server runner restarted while its task waited: reconnected, nothing dispatched', /connected to codex app-server/.test(wl) && !/dispatched/.test(wl) && started(B, 'd3-server-hold').length === 0,
    { log: wl.split('\n').filter((l) => /runner\]/.test(l)).map((l) => l.replace(/^.*\[runner\] /, '')) });
  const andDone = await waitFor('D3 laptop tasks completed', 20 * 60e3, () => ['d3-hold', 'd3-queued'].every((t) => ['completed', 'blocked'].includes(task(B, t).state)));
  const hs = started(B, 'd3-hold'); const qs = started(B, 'd3-queued'); const holdDone = first[`${B}/d3-hold/completed`];
  check('D3', 'laptop: d3-hold completed once and d3-queued ran once, only after it (no replay across the restart)',
    Boolean(andDone) && task(B, 'd3-hold').state === 'completed' && task(B, 'd3-queued').state === 'completed' && hs.length === 1 && qs.length === 1 && holdDone && Date.parse(qs[0].created_at) >= Date.parse(holdDone),
    { hold: [task(B, 'd3-hold').state, hs.length, holdDone], queued: [task(B, 'd3-queued').state, qs.length, qs[0] && qs[0].created_at] });
  const srun = await waitFor('D3 server d3-server-hold running', 10 * 60e3, () => task(B, 'd3-server-hold').state === 'running' && task(B, 'd3-server-hold'));
  if (!srun) return check('D3', 'server started d3-server-hold', false, task(B, 'd3-server-hold'));
  await hold(30000);
  const sinceR = restartServerRunner('running: d3-server-hold turn in progress');
  await hold(20000);
  const rl = serverLog(sinceR);
  check('D3', 'server runner restarted mid-turn: reattached to the in-progress turn, nothing re-dispatched', /still in progress -> reattached/.test(rl) && !/dispatched/.test(rl),
    { log: rl.split('\n').filter((l) => /runner\]/.test(l)).map((l) => l.replace(/^.*\[runner\] /, '')) });
  // The agent posts its handoff (which completes the batch) a few seconds before its turn ends: wait for both.
  const done = await waitFor('D3 batch complete and server turn finished', 15 * 60e3, () => manifest(B).status === 'complete' && ['completed', 'blocked'].includes(task(B, 'd3-server-hold').state));
  check('D3', 'server task completed with exactly one turn start; batch complete', Boolean(done) && task(B, 'd3-server-hold').state === 'completed' && started(B, 'd3-server-hold').length === 1,
    { state: task(B, 'd3-server-hold').state, starts: started(B, 'd3-server-hold').length, batch: manifest(B) });
  const others = q("SELECT batch_id, sender, task_id, created_at FROM messages WHERE type='informational' AND dedup_key LIKE 'started:%' AND batch_id<>? AND created_at>?", B, t3);
  check('D3', 'no task from any other batch was started again after the restarts', others.length === 0, others);
}

// Codex's own record on this machine: turns per managed thread of the acceptance batches (read-only).
async function serverTurns() {
  const f = path.join(cfg.state_dir, 'runner.sqlite'); if (!fs.existsSync(f)) return;
  const sdb = new DatabaseSync(f, { readOnly: true });
  const sessions = sdb.prepare("SELECT batch_id, thread_id FROM sessions WHERE batch_id LIKE 'ACCEPT-%'").all();
  const execs = sdb.prepare("SELECT id, batch_id, task_id, state, attempt, attempt_id, thread_id, turn_id, started_at, ended_at, detail FROM executions WHERE batch_id LIKE 'ACCEPT-%' ORDER BY created_at").all();
  sdb.close();
  rec('server-executions', { execs });
  if (!sessions.length) return;
  let c;
  try {
    // Only read from a daemon that is already running; never start one.
    const out = execSync(`${cfg.codex_bin || 'codex'} app-server daemon version`, { encoding: 'utf8', timeout: 60000 }).trim().split('\n').pop();
    const d = JSON.parse(out); if (d.status !== 'running' || !d.socketPath) throw new Error(`daemon not running (${d.status})`);
    c = new CodexClient(d.socketPath, 'rora-relay-acceptance-evidence', '1.0.0'); await c.connect();
    for (const s of sessions) {
      let turns;
      try { turns = await c.listTurns(s.thread_id, 50); } catch (e) {
        // Turns are listed only for loaded threads; load it exactly as the runner does (same access settings).
        if (!/not loaded/i.test(e.message)) throw e;
        await c.resumeThread(s.thread_id, threadAccess(cfg)); turns = await c.listTurns(s.thread_id, 50);
      }
      const summary = turns.map((t) => ({ id: t.id, status: t.status, client_ids: (t.items || []).filter((i) => i.type === 'userMessage').map((i) => i.clientId) }));
      rec('server-turns', { batch: s.batch_id, thread: s.thread_id, turns: summary });
      const mine = execs.filter((e) => e.batch_id === s.batch_id);
      check(s.batch_id.replace('ACCEPT-', ''), `server Codex thread for ${s.batch_id} holds exactly one turn per server execution`, summary.length === mine.length && mine.every((e) => summary.filter((t) => t.client_ids.includes(e.attempt_id)).length === 1),
        { turns: summary.map((t) => [t.status, t.client_ids.join(',')]), executions: mine.map((e) => [e.task_id, e.state, e.attempt_id]) });
    }
  } catch (e) { rec('server-turns-error', { error: e.message }); } finally { if (c) c.close(); }
}

(async () => {
  rec('start', { only: ONLY, board: cfg.board_url, db: DB });
  console.log(`acceptance driver: timeline ${TL}`);
  const ids = ['ACCEPT-D1', 'ACCEPT-D2', 'ACCEPT-D3', 'ACCEPT-D4', 'ACCEPT-D5'].filter((b) => ONLY.includes(b.replace('ACCEPT-', '')));
  const reg = await waitFor('manifests registered', 3 * 3600e3, () => ids.every((b) => manifest(b).status));
  check('setup', 'acceptance manifests registered by the owner', Boolean(reg), Object.fromEntries(ids.map((b) => [b, manifest(b).status || null])));
  if (!reg) { save(); process.exit(1); }
  const steps = { D4, D1, D2, D5, D3 };
  for (const k of ONLY) {
    try { await steps[k](); } catch (e) { check(k, 'driver error', false, e.message); }
    save();
  }
  await serverTurns();
  save();
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed. Results: ${path.join(OUT, 'results.json')}`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { rec('fatal', { error: e.message }); console.error(e); save(); process.exit(2); });
