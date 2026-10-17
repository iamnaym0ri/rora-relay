'use strict';
// Claude Code engine ("codex_transport": "claude") with a fake claude CLI: thread/turn lifecycle, side-effect items,
// --session-id then --resume, role brief appended, sub-agents disallowed, interrupt, reattach after a runner restart,
// and the runner switching a batch from a Codex thread to a fresh Claude session at its next dispatch.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ClaudeClient } = require('../src/lib/claude');
const { sideEffectItems } = require('../src/lib/codex');
const { Runner } = require('../src/runner');

const FAKE = path.join(__dirname, 'fake-claude.js');
const waitFor = async (fn, ms = 10000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 100)); } };
function client(mode) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-claude-'));
  const log = path.join(dir, 'argv.jsonl');
  const env = Object.assign({}, process.env, { FAKE_CLAUDE_LOG: log, FAKE_CLAUDE_MODE: mode || 'quick' });
  const mk = () => new ClaudeClient({ bin: FAKE, model: 'opus', env, stateDir: dir, relayConfigFile: path.join(dir, 'config.json'), mcpScript: path.join(__dirname, '..', 'src', 'mcp.js'), pollMs: 100 });
  return { dir, log, env, mk, argv: () => fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) };
}

test('claude engine: turn lifecycle, items, session continuity, role brief and no sub-agents', async () => {
  const k = client(); const c = k.mk(); const init = await c.connect();
  assert.strictEqual(init.userAgent, 'claude-code/2.1.302');
  const mcp = JSON.parse(fs.readFileSync(path.join(k.dir, 'claude', 'mcp.json'), 'utf8'));
  assert.deepStrictEqual(Object.keys(mcp.mcpServers), ['rora_relay']); assert.match(mcp.mcpServers.rora_relay.args[0], /mcp\.js$/);
  assert.doesNotMatch(JSON.stringify(mcp), /token/i, 'no credential in the MCP config');
  const events = []; c.on('notification', (n) => events.push(n));
  const { thread } = await c.startThread({ cwd: k.dir, developerInstructions: 'ROLE BRIEF: server' });
  const t1 = await c.startTurn({ threadId: thread.id, executionId: 'server-x.a1', text: 'do the task' });
  const done = await waitFor(() => events.find((e) => e.method === 'turn/completed' && e.params.turn.id === t1.turn.id));
  assert.strictEqual(done.params.turn.status, 'completed');
  const turn = await c.findExecutionTurn(thread.id, 'server-x.a1');
  assert.deepStrictEqual(sideEffectItems(turn).map((i) => i.type), ['commandExecution', 'fileChange'], 'relay MCP calls are not side effects');
  assert.strictEqual(turn.items[0].clientId, 'server-x.a1');
  await c.startTurn({ threadId: thread.id, executionId: 'server-y.a1', text: 'next' });
  await waitFor(async () => (await c.findExecutionTurn(thread.id, 'server-y.a1') || {}).status === 'completed');
  const [a1, a2] = k.argv();
  assert.strictEqual(a1.args[a1.args.indexOf('--session-id') + 1], thread.id); assert.ok(!a1.args.includes('--resume'));
  assert.strictEqual(a2.args[a2.args.indexOf('--resume') + 1], thread.id, 'same Claude session continues');
  for (const a of [a1, a2]) {
    assert.strictEqual(a.args[a.args.indexOf('--append-system-prompt') + 1], 'ROLE BRIEF: server');
    assert.deepStrictEqual(a.args.slice(a.args.indexOf('--disallowedTools') + 1), ['Task', 'Agent']);
    assert.strictEqual(a.args[a.args.indexOf('--model') + 1], 'opus');
    assert.ok(a.args.includes('--strict-mcp-config') && a.args.includes('bypassPermissions'));
    assert.strictEqual(a.prompt_len, a === a1 ? 'do the task'.length : 4); assert.strictEqual(fs.realpathSync(a.cwd), fs.realpathSync(k.dir));
  }
  assert.strictEqual((await c.resumeThread(thread.id)).thread.status.type, 'idle');
  c.close();
});

test('claude engine: a turn survives a runner restart (reattach), and interrupt settles it as interrupted', async () => {
  const k = client('slow'); const c1 = k.mk(); await c1.connect();
  const { thread } = await c1.startThread({ cwd: k.dir, developerInstructions: '' });
  const t = await c1.startTurn({ threadId: thread.id, executionId: 'e.a1', text: 'long' });
  c1.close(); // runner restarts; the detached turn keeps running
  const c2 = k.mk(); await c2.connect();
  assert.strictEqual((await c2.findExecutionTurn(thread.id, 'e.a1')).status, 'inProgress');
  assert.strictEqual((await c2.resumeThread(thread.id)).thread.status.type, 'active');
  const events = []; c2.on('notification', (n) => events.push(n));
  await c2.interrupt(thread.id, t.turn.id);
  await waitFor(() => events.find((e) => e.method === 'turn/completed'));
  assert.strictEqual((await c2.findExecutionTurn(thread.id, 'e.a1')).status, 'interrupted');
  c2.close();
});

test('claude engine: a failed turn reports failed with the error', async () => {
  const k = client('fail'); const c = k.mk(); await c.connect();
  const { thread } = await c.startThread({ cwd: k.dir });
  await c.startTurn({ threadId: thread.id, executionId: 'f.a1', text: 'x' });
  const turn = await waitFor(async () => { const x = await c.findExecutionTurn(thread.id, 'f.a1'); return x && x.status !== 'inProgress' && x; });
  assert.deepStrictEqual([turn.status, turn.error.message], ['failed', 'boom']);
  c.close();
});

test('runner: switching a machine to the claude engine starts the batch in a fresh Claude session at the next dispatch', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-claude-run-'));
  const wt = path.join(dir, 'wt'); fs.mkdirSync(path.join(wt, '.git'), { recursive: true }); fs.mkdirSync(path.join(dir, 'state'));
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  process.env.FAKE_CLAUDE_LOG = path.join(dir, 'argv.jsonl'); process.env.FAKE_CLAUDE_MODE = 'quick';
  const r = new Runner({ role: 'server', state_dir: path.join(dir, 'state'), board_url: 'http://127.0.0.1:1', _token: 'x', _file: path.join(dir, 'config.json'), worktrees: { rora: wt }, codex_transport: 'claude', claude_bin: FAKE, claude_model: 'opus' });
  r.openState();
  // a session created earlier by the Codex engine
  r.db.prepare("INSERT INTO sessions(batch_id,thread_id,created_at,checkpoint_imported) VALUES ('T-C','01a14707-874e-77f3-9661-9f90dddda4cf','2026-10-16T23:23:57Z',1)").run();
  const manifest = { batch_id: 'T-C', revision: 1, objectives: ['x'], acceptance_checks: ['x'], production: { allowed: false }, sources: { 'server-source': 'server' }, completion: { requires: [{ type: 'source-ready', from: 'server', satisfies: 'server-source' }] }, roles: { server: { worktree: 'rora', may_post: ['source-ready'], capabilities: ['assemble'] } }, exclusions: ['x'], budgets: { max_turns_per_role: 5, turn_timeout_minutes: 30, max_attempts: 1, max_cycles: 2 },
    tasks: [{ id: 'assemble', owner: 'server', capability: 'assemble', requires: [{ type: 'request', from: 'owner', satisfies: 'brief' }], produces: [{ type: 'source-ready', satisfies: 'server-source' }], instructions: 'x' }], brief: { title: 'B', sha256: 'f'.repeat(64), text: 'THE BATCH BRIEF '.repeat(3000) } };
  const controls = { paused: false, batches: [{ batch_id: 'T-C', revision: 1, status: 'active' }], directives: [] };
  r.board = { controls: async () => controls, heartbeat: async () => controls, taskStatus: async () => ({}), blocker: async () => ({}), manifest: async () => ({ manifest }),
    req: async (m, p) => (p.startsWith('/v1/pinboard') ? { items: [] } : p.startsWith('/v1/dispatch') ? { decision: 'auto', go: true } : p.startsWith('/v1/messages') ? { messages: [] } : {}) };
  await r.connectCodex();
  assert.strictEqual(r.transport, 'claude'); assert.strictEqual(r.serverIsFresh, false);
  r.db.prepare("INSERT INTO executions(id,batch_id,manifest_rev,task_id,key,state,created_at) VALUES ('s1','T-C',1,'assemble','k1','scheduled',?)").run(new Date().toISOString());
  const ev = { task: manifest.tasks[0], inputs: [], trigger: { id: 'k', type: 'request', seq: 1, sender: 'owner' } };
  r.controls = controls; await r.dispatch({ m: manifest, ev, ex: r.exec('s1') });
  const sess = r.db.prepare("SELECT * FROM sessions WHERE batch_id='T-C'").get();
  assert.notStrictEqual(sess.thread_id, '01a14707-874e-77f3-9661-9f90dddda4cf', 'new Claude session, not the Codex thread');
  assert.ok(fs.existsSync(path.join(dir, 'state', 'claude', 'threads', `${sess.thread_id}.json`)));
  await waitFor(() => fs.existsSync(process.env.FAKE_CLAUDE_LOG) && fs.readFileSync(process.env.FAKE_CLAUDE_LOG, 'utf8').includes('\n'));
  const call = JSON.parse(fs.readFileSync(process.env.FAKE_CLAUDE_LOG, 'utf8').trim().split('\n')[0]);
  assert.strictEqual(call.args[call.args.indexOf('--session-id') + 1], sess.thread_id);
  assert.ok(call.prompt_len > 40000, 'the fresh Claude session receives the full batch brief');
  // the turn's completion flows back through the engine's events into the runner (no handoff -> blocked)
  await waitFor(() => ['blocked', 'completed'].includes(r.exec('s1').state), 15000).catch((e) => { throw new Error(`${e.message}; exec=${JSON.stringify(r.exec('s1'))} lastError=${r.lastError}`); });
  assert.strictEqual(r.exec('s1').state, 'blocked');
  r.codex.close();
});

test('claude engine: a worktree AGENTS.md is appended to the system prompt (Claude Code reads CLAUDE.md, not AGENTS.md)', async () => {
  const k = client(); const c = k.mk(); await c.connect();
  fs.writeFileSync(path.join(k.dir, 'AGENTS.md'), '# Repo rules\n- Apply every migration you write.');
  const { thread } = await c.startThread({ cwd: k.dir, developerInstructions: 'ROLE BRIEF' });
  await c.startTurn({ threadId: thread.id, executionId: 'r.a1', text: 'x' });
  await waitFor(async () => (await c.findExecutionTurn(thread.id, 'r.a1') || {}).status === 'completed');
  const a = k.argv()[0]; const sys = a.args[a.args.indexOf('--append-system-prompt') + 1];
  assert.match(sys, /^ROLE BRIEF\n\nREPOSITORY RULES \(.*AGENTS\.md; binding/); assert.match(sys, /Apply every migration you write\./);
  fs.writeFileSync(path.join(k.dir, 'CLAUDE.md'), '# own rules');
  await c.startTurn({ threadId: thread.id, executionId: 'r.a2', text: 'x' });
  await waitFor(async () => (await c.findExecutionTurn(thread.id, 'r.a2') || {}).status === 'completed');
  const b = k.argv()[1]; assert.strictEqual(b.args[b.args.indexOf('--append-system-prompt') + 1], 'ROLE BRIEF', 'with a CLAUDE.md, Claude Code reads it itself');
  c.close();
});
