#!/usr/bin/env node
'use strict';
// SIMULATED Codex app-server daemon for LOCAL LOGIC TESTS ONLY.
// It mimics the subset of the 0.162.1 protocol the runner uses (observed against the real daemon):
// WebSocket JSON-RPC on a Unix socket; thread/start, thread/resume, turn/start (injects into a busy turn,
// like the real daemon), thread/turns/list with userMessage.clientId, turn/interrupt; turns survive client
// disconnects. Its "model" is a deterministic script. It is NOT evidence that real Codex wake-up works.
process.removeAllListeners('warning');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { WebSocketServer } = require('ws');

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const SOCK = arg('sock'); const ROLE = arg('role'); const LOG = arg('log'); const BEHAVIOR = arg('behavior'); const CTRL = arg('ctrl');
process.env.RELAY_CONFIG = arg('relay-config');
const ops = require('../src/ops');
const { loadConfig } = require('../src/lib/client');

const uuid = () => crypto.randomUUID();
const log = (o) => fs.appendFileSync(LOG, JSON.stringify(Object.assign({ at: new Date().toISOString(), role: ROLE }, o)) + '\n');
const threads = new Map();
const pendingRequests = new Map(); // server-request id -> resolver(decision)
const clients = new Set();
const broadcast = (o) => { for (const c of clients) try { c.send(JSON.stringify(o)); } catch {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let attemptsByTask = {};

function behaviorFor(task) {
  try { return (JSON.parse(fs.readFileSync(BEHAVIOR, 'utf8'))[ROLE] || {})[task] || { mode: 'agent' }; } catch { return { mode: 'agent' }; }
}

async function runTurn(th, turn, text) {
  const m = (re) => { const x = re.exec(text); return x ? x[1] : null; };
  const execId = m(/execution_id "([^"]+)"/); const causation = m(/causation_id "([^"]+)"/); const task = m(/^TASK (\S+)/m);
  const wt = m(/WORKING TREE AT DISPATCH: (\S+)/);
  const b = behaviorFor(task);
  attemptsByTask[task] = (attemptsByTask[task] || 0) + 1;
  const cfg = loadConfig(process.env.RELAY_CONFIG);
  const effect = (cmd) => { turn.items.push({ type: 'commandExecution', id: uuid(), command: cmd, status: 'completed', exitCode: 0 }); };
  const finish = turn._finish = (status, error) => {
    if (turn.status !== 'inProgress') return; // already interrupted
    turn.status = status; turn.error = error ? { message: error } : null; turn.completedAt = Math.floor(Date.now() / 1000);
    th.status = { type: 'idle' }; th.active = null;
    log({ ev: 'turn_completed', thread: th.id, turn: turn.id, status, task });
    broadcast({ method: 'turn/completed', params: { threadId: th.id, turn: Object.assign({}, turn, { items: [] }) } });
    broadcast({ method: 'thread/status/changed', params: { threadId: th.id, status: th.status } });
  };
  await sleep(b.delay_ms || 300);
  if (turn.status !== 'inProgress') return; // interrupted while "thinking"
  if (b.mode === 'fail' && attemptsByTask[task] <= (b.fail_attempts || 99)) return finish('failed', 'simulated model error');
  if (b.mode === 'fail-after-effect') { effect('./gradlew installDebug'); return finish('failed', 'simulated failure after a side effect'); }
  if (b.claim_completed) await ops.setTaskStatus(cfg, { state: 'completed', execution_id: execId, detail: 'simulated agent claim' }).catch(() => {});
  if (b.mode === 'noop') return finish('completed');
  if (b.mode === 'approval') {
    const reqId = `req-${turn.id.slice(0, 8)}`;
    th.status = { type: 'active', activeFlags: ['waitingOnApproval'] };
    broadcast({ method: 'thread/status/changed', params: { threadId: th.id, status: th.status } });
    broadcast({ id: reqId, method: 'item/commandExecution/requestApproval', params: { threadId: th.id, turnId: turn.id, itemId: uuid(), command: 'simulated: network access request' } });
    log({ ev: 'approval_requested', reqId, task });
    // Resolved either in "Codex's own UI" (test hook file) or by a client response (the runner relaying an owner click).
    const flag = path.join(CTRL, `approve-${task}`);
    const decision = await new Promise((resolve) => {
      pendingRequests.set(reqId, resolve);
      const t = setInterval(() => { if (fs.existsSync(flag)) { clearInterval(t); resolve('accept-in-codex-ui'); } }, 200);
    });
    pendingRequests.delete(reqId);
    log({ ev: 'approval_decision', reqId, task, decision });
    if (decision === 'cancel') { turn.status = 'inProgress'; return finish('interrupted', 'declined and cancelled by user'); }
    if (decision === 'decline') { effect('declined: command not run'); }
    th.status = { type: 'active', activeFlags: [] };
    broadcast({ method: 'serverRequest/resolved', params: { threadId: th.id, requestId: reqId } });
    broadcast({ method: 'thread/status/changed', params: { threadId: th.id, status: th.status } });
    log({ ev: 'approval_resolved_by_owner', reqId, task });
  }
  // ---- deterministic "agent" behavior per smoke task ----
  const git = (...a) => execFileSync('git', ['-C', wt, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); git.wt = wt;
  const shaOf = (s) => crypto.createHash('sha256').update(s).digest('hex');
  let post;
  try {
    if (task === 'publish-fixture') {
      git('fetch', '-q', 'origin'); const br = `smoke/${execId}`;
      git('checkout', '-q', '-B', br, 'origin/main');
      fs.mkdirSync(path.join(wt, 'fixtures'), { recursive: true });
      fs.writeFileSync(path.join(wt, 'fixtures/smoke.txt'), `smoke ${execId}\n`);
      git('add', 'fixtures/smoke.txt'); git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', `smoke ${execId}`); git('push', '-q', 'origin', br);
      effect('git push origin ' + br);
      const commit = git('rev-parse', 'HEAD'); const h = shaOf(fs.readFileSync(path.join(wt, 'fixtures/smoke.txt')));
      post = { type: 'source-ready', satisfies: 'fixture-source', recipients: ['imac'], source: { repo: 'local-test/relay-smoke', ref: br, commit },
        evidence: [`sha256(fixtures/smoke.txt)=${h}`], requested_action: 'review fixture at the exact commit', body: `Fixture published on ${br}.` };
    } else if (task === 'review-fixture' || task === 'reconcile-smoke') {
      const commit = m(/commit ([0-9a-f]{40})/); const want = m(/sha256\(fixtures\/smoke\.txt\)=([0-9a-f]{64})/) || m(/verified sha256=([0-9a-f]{64})/);
      git('fetch', '-q', 'origin'); const content = git('show', `${commit}:fixtures/smoke.txt`) + '\n'; const h = shaOf(content);
      const ok = h === want;
      post = task === 'review-fixture'
        ? { type: ok ? 'review-pass' : 'changes-required', satisfies: 'fixture-review', recipients: [ok ? 'server' : 'android'], source: { repo: 'local-test/relay-smoke', commit }, evidence: [`verified sha256=${h} at ${commit}`], requested_action: ok ? 'reconcile the smoke batch' : 'fix fixture', body: ok ? 'Fixture verified read-only.' : `hash mismatch ${h} != ${want}` }
        : { type: 'review-pass', satisfies: 'smoke-reconciled', recipients: ['android', 'imac'], source: { repo: 'local-test/relay-smoke', commit }, evidence: [`server re-verified sha256=${h} at ${commit}`, `matches review: ${ok}`], requested_action: 'none; smoke complete', body: 'Reconciled.' };
    } else if (STANDARD[task]) {
      post = await STANDARD[task]({ text, execId, wt, git, effect, m });
    } else {
      post = { type: b.post_type || 'review-pass', satisfies: b.satisfies || `${task}-done`, recipients: b.recipients || ['server', 'android', 'imac'].filter((r) => r !== ROLE), source: { repo: 'local-test/relay-smoke', commit: (b.echo_source && m(/commit ([0-9a-f]{40})/)) || 'a'.repeat(40) }, evidence: ['simulated'], body: `${task} done` };
    }
    const r = await ops.postMessage(cfg, Object.assign(post, { task_id: task, execution_id: execId, causation_id: causation }));
    turn.items.push({ type: 'mcpToolCall', id: uuid(), server: 'rora_relay', tool: 'post_message', status: 'completed' });
    log({ ev: 'agent_posted', task, result: r.status, msg: r.id });
    finish('completed');
  } catch (e) { log({ ev: 'agent_error', task, error: e.message }); finish('failed', e.message); }
}

// ---- simulated agents for workflows/standard.json ----
function inputsOf(text) {
  const out = {}; const re = /^- (\S+): (\S+) from (\S+) \(message ([^,]+), #\d+\)\n  source: (\S+) commit ([0-9a-f]{40})(?: \(ref ([^)]+)\))?/gm; let x;
  while ((x = re.exec(text))) out[x[1]] = { type: x[2], from: x[3], id: x[4], repo: x[5], commit: x[6], ref: x[7] };
  return out;
}
function commitOn(git, branch, file, content, base) {
  git('fetch', '-q', 'origin');
  let start = 'origin/main'; try { git('rev-parse', '-q', '--verify', `origin/${branch}`); start = `origin/${branch}`; } catch {}
  git('checkout', '-q', '-B', branch, start);
  if (base) { try { git('-c', 'user.email=t@t', '-c', 'user.name=t', 'merge', '-q', '--no-edit', base); } catch {} }
  fs.mkdirSync(path.dirname(path.join(git.wt, file)), { recursive: true });
  fs.writeFileSync(path.join(git.wt, file), content);
  git('add', file); git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', `${branch}: ${file}`); git('push', '-q', 'origin', branch);
  return git('rev-parse', 'HEAD');
}
const B = (text) => /Batch (\S+) \(manifest/.exec(text)[1];
const src = (repo, ref, commit) => ({ repo, ref, commit });
const R = 'local-test/rora';
const STANDARD = {
  'server-start': ({ text, git }) => { const br = `batch/${B(text)}/server`; const c = commitOn(git, br, 'server/api.txt', 'GET /v2/feed\n'); return { type: 'source-ready', satisfies: 'server-source', recipients: ['android', 'imac'], source: src(R, br, c), evidence: ['backend tests passed (simulated)'], body: 'API change: /v2/feed', requested_action: 'adapt client to /v2/feed' }; },
  'android-start': ({ text, git }) => { const br = `batch/${B(text)}/client`; const c = commitOn(git, br, 'client/feed.txt', 'feed v1\n'); return { type: 'source-ready', satisfies: 'client-source', recipients: ['imac'], source: src(R, br, c), evidence: ['client tests passed (simulated)'], body: 'client work', requested_action: 'review client commit' }; },
  'imac-start': ({ text, git }) => { const br = `batch/${B(text)}/ios`; const c = commitOn(git, br, 'ios/native.txt', 'ios prep\n'); return { type: 'source-ready', satisfies: 'ios-source', recipients: ['server'], source: src(R, br, c), evidence: ['xcodebuild ok (simulated)'], body: 'iOS prep', requested_action: 'none yet' }; },
  'android-incorporate-server': ({ text, git }) => { const br = `batch/${B(text)}/client`; const c = commitOn(git, br, 'client/feed.txt', 'feed v2 uses /v2/feed\n'); return { type: 'source-ready', satisfies: 'client-source', recipients: ['imac'], source: src(R, br, c), evidence: ['adapted to /v2/feed'], body: 'incorporated server API change', requested_action: 'review client commit' }; },
  'imac-review-client': async ({ text, git, execId }) => {
    const inp = inputsOf(text)['client-source']; const br = `batch/${B(text)}/ios`;
    const ios = commitOn(git, br, 'ios/native.txt', `ios adapted to ${inp.commit}\n`, inp.commit);
    const cfg = loadConfig(process.env.RELAY_CONFIG);
    await ops.postMessage(cfg, { type: 'source-ready', satisfies: 'ios-source', recipients: ['server'], source: src(R, br, ios), evidence: ['contains reviewed client'], body: 'ios on top of reviewed client', task_id: 'imac-review-client', execution_id: execId, dedup_key: `ios:${ios}` });
    return { type: 'review-pass', satisfies: 'client-review', recipients: ['server'], source: src(inp.repo, inp.ref, inp.commit), evidence: [`reviewed ${inp.commit}`], body: 'PASS', requested_action: 'assemble' };
  },
  'server-assemble': ({ text, git }) => {
    const i = inputsOf(text); const br = `release/${B(text)}`;
    git('fetch', '-q', 'origin'); git('checkout', '-q', '-B', br, 'origin/main');
    for (const k of ['server-source', 'client-review', 'ios-source']) git('-c', 'user.email=t@t', '-c', 'user.name=t', 'merge', '-q', '--no-edit', i[k].commit);
    git('push', '-q', '-f', 'origin', br); const c = git('rev-parse', 'HEAD');
    return { type: 'source-ready', satisfies: 'combined-source', recipients: ['android', 'imac'], source: src(R, br, c), evidence: ['merged server+client+ios'], body: 'combined', requested_action: 'owner: deploy then confirm Backend live' };
  },
  'android-release': async ({ text, execId }) => release('android', text, execId),
  'ios-release': async ({ text, execId }) => release('imac', text, execId),
  'server-verify': ({ text }) => { const c = /combined-source.*\n  source: (\S+) commit ([0-9a-f]{40})/.exec(text) || /commit ([0-9a-f]{40})/.exec(text); const i = inputsOf(text); const any = i['android-installed'] || i['ios-installed']; return { type: 'review-pass', satisfies: 'batch-verified', recipients: ['android', 'imac'], source: src(any.repo, any.ref, any.commit), evidence: ['both receipts match combined commit'], body: 'Recheck report: all brief items done (simulated).', requested_action: 'owner recheck' }; },
};
async function release(role, text, execId) {
  const i = inputsOf(text); const comb = i['combined-source'];
  const cfg = loadConfig(process.env.RELAY_CONFIG);
  const kind = role === 'android' ? 'android' : 'ios';
  const g1 = await ops.checkGo(cfg, { action: `${kind}-build`, execution_id: execId });
  const g2 = await ops.checkGo(cfg, { action: `${kind}-install`, execution_id: execId });
  log({ ev: 'check_go', role, build: g1, install: g2 });
  if (!g1.go || !g2.go) return { type: 'blocked', recipients: ['server'], body: `check_go denied: ${g1.reason} / ${g2.reason}`, requested_action: 'owner: check pause/batch' };
  const sha = crypto.createHash('sha256').update(`${kind}-${comb.commit}`).digest('hex');
  return { type: 'installed', satisfies: `${kind}-installed`, recipients: ['server'], source: src(comb.repo, comb.ref, comb.commit), artifacts: [{ uri: `receipt://${role}/${comb.commit}/app`, sha256: sha }], evidence: ['installed on USB phone, smoke test ok (simulated)'], body: 'installed', requested_action: 'verify' };
}

function handle(ws, o) {
  const reply = (result) => ws.send(JSON.stringify({ id: o.id, result }));
  const p = o.params || {};
  if (o.method === undefined) { // a client answered a server request
    log({ ev: 'CLIENT_RESPONDED_TO_SERVER_REQUEST', id: o.id, decision: o.result && o.result.decision });
    const r = pendingRequests.get(o.id); if (r) r(o.result && o.result.decision);
    return;
  }
  switch (o.method) {
    case 'initialize': return reply({ userAgent: 'fake-codex/0.0.0', codexHome: '/fake', platformFamily: 'unix', platformOs: 'linux' });
    case 'initialized': return;
    case 'thread/start': {
      const th = { id: uuid(), cwd: p.cwd, status: { type: 'idle' }, turns: [], active: null, dev: p.developerInstructions };
      threads.set(th.id, th); log({ ev: 'thread_start', thread: th.id, cwd: p.cwd, sandbox_override: p.sandbox ?? null, approval_override: p.approvalPolicy ?? null });
      reply({ thread: { id: th.id, status: th.status } });
      return broadcast({ method: 'thread/started', params: { thread: { id: th.id } } });
    }
    case 'thread/resume': { const th = threads.get(p.threadId); if (!th) return ws.send(JSON.stringify({ id: o.id, error: { message: 'no thread' } })); return reply({ thread: { id: th.id, status: th.status } }); }
    case 'thread/turns/list': { const th = threads.get(p.threadId); return reply({ data: th ? th.turns.slice().reverse().slice(0, p.limit || 50) : [] }); }
    case 'turn/interrupt': {
      const th = threads.get(p.threadId);
      if (th && th.active) { const t = th.active; reply({}); log({ ev: 'turn_interrupted', thread: th.id, turn: t.id }); return void (async () => { const fin = t._finish; if (fin) fin('interrupted', 'interrupted by client'); })(); }
      return reply({});
    }
    case 'turn/start': {
      const th = threads.get(p.threadId);
      const text = p.input.map((i) => i.text).join('\n');
      const um = { type: 'userMessage', id: uuid(), clientId: p.clientUserMessageId, content: p.input };
      if (th.active) { th.active.items.push(um); log({ ev: 'INJECTED_INTO_BUSY_TURN', thread: th.id, clientId: p.clientUserMessageId }); return reply({ turn: th.active }); }
      const turn = { id: uuid(), items: [um], status: 'inProgress', error: null, startedAt: Math.floor(Date.now() / 1000) };
      th.turns.push(turn); th.active = turn; th.status = { type: 'active', activeFlags: [] };
      log({ ev: 'turn_started', thread: th.id, turn: turn.id, clientId: p.clientUserMessageId, sandbox_override: p.sandboxPolicy ?? null });
      reply({ turn: Object.assign({}, turn, { items: [] }) });
      broadcast({ method: 'turn/started', params: { threadId: th.id, turn: { id: turn.id, status: 'inProgress' } } });
      broadcast({ method: 'thread/status/changed', params: { threadId: th.id, status: th.status } });
      runTurn(th, turn, text);
      return;
    }
    default: return ws.send(JSON.stringify({ id: o.id, error: { message: `fake: unsupported ${o.method}` } }));
  }
}

try { fs.unlinkSync(SOCK); } catch {}
const srv = http.createServer(); const wss = new WebSocketServer({ server: srv });
wss.on('connection', (ws) => { clients.add(ws); ws.on('close', () => clients.delete(ws)); ws.on('message', (d) => { try { handle(ws, JSON.parse(d)); } catch (e) { log({ ev: 'fake_error', error: e.message }); } }); });
srv.listen(SOCK, () => log({ ev: 'fake_daemon_up', sock: SOCK }));
