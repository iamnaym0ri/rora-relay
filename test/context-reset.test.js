'use strict';
// Context-size resets for the Claude engine: after each Claude turn the runner measures the session's context
// (last main-session request: input + cache-read + cache-creation tokens; window from result.modelUsage) and, at
// context_reset_ratio of the window (context_reset_tokens when the window is unknown) or after a compaction, starts
// the batch's next turn in a fresh session that is told to read its context file first. Codex is unchanged.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ClaudeClient, contextResetDecision, windowFor, DEFAULT_RESET_TOKENS } = require('../src/lib/claude');
const { Runner } = require('../src/runner');

const FAKE = path.join(__dirname, 'fake-claude.js');
const MODEL = 'claude-opus-5-5'; const W = 1000000;
const FRESH = /FRESH SESSION \(no memory of earlier turns\): before anything else, read your context file; its path is in your role brief\./;
const waitFor = async (fn, ms = 10000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 100)); } };
const manifest = { batch_id: 'T-C', revision: 1, objectives: ['x'], acceptance_checks: ['x'], production: { allowed: false }, sources: { 'server-source': 'server' }, completion: { requires: [{ type: 'source-ready', from: 'server', satisfies: 'server-source' }] }, roles: { server: { worktree: 'rora', may_post: ['source-ready'], capabilities: ['assemble'] } }, exclusions: ['x'], budgets: { max_turns_per_role: 50, turn_timeout_minutes: 30, max_attempts: 1, max_cycles: 2 },
  tasks: [{ id: 'assemble', owner: 'server', capability: 'assemble', requires: [{ type: 'request', from: 'owner', satisfies: 'brief' }], produces: [{ type: 'source-ready', satisfies: 'server-source' }], instructions: 'x' }], brief: { title: 'B', sha256: 'f'.repeat(64), text: 'THE BATCH BRIEF '.repeat(3000) } };
const ev = { task: manifest.tasks[0], inputs: [], trigger: { id: 'k', type: 'request', seq: 1, sender: 'owner' } };

test('decision: ratio of the window when it is known, context_reset_tokens when it is not, always after a compaction', () => {
  assert.strictEqual(contextResetDecision({ tokens: 599999, window: W }).due, false);
  const at = contextResetDecision({ tokens: 600000, window: W });
  assert.deepStrictEqual([at.due, at.threshold, at.tokens, at.window], [true, 600000, 600000, W], 'default 0.6 of the window, inclusive');
  assert.match(at.reason, /^context 600,000 of 1,000,000 tokens \(60%\) >= threshold 600,000 \(0\.6 of the window\)$/);
  assert.strictEqual(contextResetDecision({ tokens: 500000, window: W }, { context_reset_ratio: 0.5 }).due, true, 'configurable ratio');
  for (const bad of [0, -1, 2, 'x', null]) assert.strictEqual(contextResetDecision({ tokens: 1, window: W }, { context_reset_ratio: bad }).threshold, 600000, `invalid ratio ${bad} -> 0.6`);
  assert.strictEqual(contextResetDecision({ tokens: 300000, window: W }, { context_reset_tokens: 100000 }).due, false, 'with a window, context_reset_tokens is not used');
  // window unknown
  assert.strictEqual(DEFAULT_RESET_TOKENS, 120000);
  assert.strictEqual(contextResetDecision({ tokens: 119999, window: null }).due, false);
  const nw = contextResetDecision({ tokens: 120000 });
  assert.deepStrictEqual([nw.due, nw.threshold], [true, 120000]);
  assert.match(nw.reason, /^context 120,000 tokens \(window unknown\) >= threshold 120,000 \(context_reset_tokens\)$/);
  assert.strictEqual(contextResetDecision({ tokens: 300000 }, { context_reset_tokens: 400000 }).due, false, 'configurable fallback');
  assert.strictEqual(contextResetDecision({ tokens: 400000 }, { context_reset_tokens: 400000 }).due, true);
  // compaction always counts as over the threshold
  const c = contextResetDecision({ tokens: 9000, window: W, compacted: { trigger: 'auto', pre_tokens: 167000 } });
  assert.strictEqual(c.due, true); assert.match(c.reason, /^Claude Code compacted the session \(auto, 167,000 tokens before\); context 9,000 of 1,000,000 tokens \(1%\)$/);
  assert.strictEqual(contextResetDecision({ tokens: null, window: null, compacted: { trigger: 'manual', pre_tokens: null } }).due, true);
  // nothing measured, or the check turned off
  assert.strictEqual(contextResetDecision(null).due, false);
  assert.strictEqual(contextResetDecision({ tokens: 900000, window: W, compacted: { trigger: 'auto' } }, { context_reset: false }).due, false);
});

test('window: result.modelUsage entry of the main model (key, then canonicalModel, then the only entry)', () => {
  const mu = { 'claude-haiku-4-5': { contextWindow: 200000 }, [MODEL]: { contextWindow: W, canonicalModel: MODEL } };
  assert.strictEqual(windowFor(mu, MODEL), W);
  assert.strictEqual(windowFor({ 'claude-haiku-4-5': { contextWindow: 200000 }, [`${MODEL}[1m]`]: { contextWindow: W, canonicalModel: MODEL } }, MODEL), W);
  assert.strictEqual(windowFor({ x: { contextWindow: 200000 } }, MODEL), 200000);
  assert.strictEqual(windowFor(mu, 'unknown-model'), null, 'ambiguous: not guessed');
  assert.strictEqual(windowFor(undefined, MODEL), null); assert.strictEqual(windowFor({ [MODEL]: {} }, MODEL), null);
});

test('claude engine: a turn reports its context from the stream (last main request, model window, compaction)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-ctx-'));
  const run = async (extra) => {
    const c = new ClaudeClient({ bin: FAKE, model: 'opus', env: Object.assign({}, process.env, extra), stateDir: dir, relayConfigFile: path.join(dir, 'config.json'), mcpScript: path.join(__dirname, '..', 'src', 'mcp.js'), pollMs: 100 });
    await c.connect();
    const { thread } = await c.startThread({ cwd: dir });
    const id = `x${Math.random().toString(36).slice(2)}.a1`;
    await c.startTurn({ threadId: thread.id, executionId: id, text: 'x' });
    const turn = await waitFor(async () => { const t = await c.findExecutionTurn(thread.id, id); return t && t.status !== 'inProgress' && t; });
    c.close(); return turn;
  };
  const a = await run({ FAKE_CLAUDE_CTX: '640000', FAKE_CLAUDE_WINDOW: String(W) });
  assert.strictEqual(a.status, 'completed');
  assert.deepStrictEqual(a.context, { tokens: 640000, model: MODEL, window: W, compacted: null }, 'sub-agent (1.9M) and <synthetic> (0) messages are ignored; the haiku entry is not the window');
  assert.deepStrictEqual((await run({ FAKE_CLAUDE_CTX: '640000', FAKE_CLAUDE_WINDOW: 'none' })).context, { tokens: 640000, model: MODEL, window: null, compacted: null });
  assert.deepStrictEqual((await run({ FAKE_CLAUDE_CTX: '9000', FAKE_CLAUDE_WINDOW: String(W), FAKE_CLAUDE_COMPACT: 'auto' })).context, { tokens: 9000, model: MODEL, window: W, compacted: { trigger: 'auto', pre_tokens: 167000 } });
  assert.strictEqual((await run({})).context, null, 'no usage in the stream: nothing measured');
});

// Runner with a stub engine: dispatch() for real; each turn is finished with the context it reported.
function rig(transport) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-ctxrun-'));
  const wt = path.join(dir, 'wt'); fs.mkdirSync(path.join(wt, '.git'), { recursive: true }); fs.mkdirSync(path.join(dir, 'state'));
  const r = new Runner({ role: 'server', state_dir: path.join(dir, 'state'), board_url: 'http://127.0.0.1:1', _token: 'x', worktrees: { rora: wt } });
  r.openState(); r.transport = transport;
  const k = { controls: { paused: false, batches: [{ batch_id: 'T-C', revision: 1, status: 'active' }], directives: [] }, posted: [], threads: [], prompts: [] };
  r.board = { controls: async () => k.controls, heartbeat: async () => k.controls, taskStatus: async () => ({}), blocker: async () => ({}), manifest: async () => ({ manifest }),
    req: async (m, p, body) => { k.posted.push([m, p, body]); if (p.startsWith('/v1/pinboard')) return { items: [] }; if (p.startsWith('/v1/dispatch')) return { decision: 'auto', go: true }; if (p.startsWith('/v1/messages')) return { messages: [] }; return {}; } };
  r.codex = { startThread: async () => { const id = `th-${k.threads.length + 1}`; k.threads.push(id); return { thread: { id } }; }, resumeThread: async () => ({ thread: { status: { type: 'idle' } } }),
    startTurn: async ({ text }) => { k.prompts.push(text); return { turn: { id: `tu-${k.prompts.length}` } }; } };
  k.turn = async (id, context) => {
    r.db.prepare("INSERT INTO executions(id,batch_id,manifest_rev,task_id,key,state,created_at) VALUES (?,?,?,?,?,?,?)").run(id, 'T-C', 1, 'assemble', `k:${id}`, 'scheduled', new Date().toISOString());
    r.controls = k.controls; await r.dispatch({ m: manifest, ev, ex: r.exec(id) });
    const e = r.exec(id); assert.strictEqual(e.state, 'running', `${id} dispatched`);
    await r.finishTurn(e, { id: e.turn_id, status: 'completed', items: [], context });
    return { thread: e.thread_id, prompt: k.prompts[k.prompts.length - 1] };
  };
  k.done = () => k.posted.filter(([, p]) => p === '/v1/runner/fresh-session-done').map(([, , b]) => b);
  return { r, k };
}

test('runner: at the threshold the next Claude turn starts a fresh session (retired thread, board told, brief again, context file first)', async () => {
  const { r, k } = rig('claude');
  const t1 = await k.turn('e1', { tokens: 400000, model: MODEL, window: W, compacted: null });
  assert.match(t1.prompt, FRESH, 'the first turn of a new session reads the context file first');
  const t2 = await k.turn('e2', { tokens: 600000, model: MODEL, window: W, compacted: null });
  assert.strictEqual(t2.thread, 'th-1', 'below the threshold the session continues');
  assert.doesNotMatch(t2.prompt, FRESH, 'not repeated in a continuing session');
  assert.doesNotMatch(t2.prompt, /THE BATCH BRIEF THE BATCH BRIEF/, 'long brief not re-sent in a continuing session');
  assert.deepStrictEqual(r.kv('context_reset:T-C').thread_id, 'th-1', 'reset recorded for the thread that reached it');

  // 600,000 of 1,000,000 reached the 0.6 threshold: the next turn is in a new session, with no board request
  const t3 = await k.turn('e3', { tokens: 500000, model: MODEL, window: null, compacted: null }); // window missing (interrupted turn): the remembered one is used
  assert.deepStrictEqual(k.threads, ['th-1', 'th-2']); assert.strictEqual(t3.thread, 'th-2');
  assert.match(t3.prompt, FRESH); assert.match(t3.prompt, /THE BATCH BRIEF THE BATCH BRIEF/, 'the full batch brief again');
  assert.deepStrictEqual(k.done(), [{ batch_id: 'T-C', old_thread: 'th-1', new_thread: 'th-2' }], 'fresh-session-done posted so the board records it');
  assert.ok(r.db.prepare("SELECT 1 FROM kv WHERE k LIKE 'retired_thread:T-C:%' AND v='\"th-1\"'").get(), 'old thread recorded, not deleted');
  assert.strictEqual(r.kv('context_reset:T-C'), null, 'applied once');
  assert.strictEqual(r.kv(`context_window:${MODEL}`), W);

  // 500,000 with the remembered 1M window is 50%: same session (the 120,000 fallback would have reset it)
  const t4 = await k.turn('e4', { tokens: 9000, model: MODEL, window: W, compacted: { trigger: 'auto', pre_tokens: 167000 } });
  assert.strictEqual(t4.thread, 'th-2'); assert.doesNotMatch(t4.prompt, FRESH);
  // the compaction in e4 counts as over the threshold
  const t5 = await k.turn('e5', { tokens: 130000, model: 'claude-unseen', window: null, compacted: null });
  assert.strictEqual(t5.thread, 'th-3'); assert.match(t5.prompt, FRESH);
  // window unknown for a model never seen: context_reset_tokens (default 120,000) applies
  const t6 = await k.turn('e6', { tokens: 1000, model: MODEL, window: W, compacted: null });
  assert.strictEqual(t6.thread, 'th-4');
  assert.deepStrictEqual(k.done().map((d) => d.new_thread), ['th-2', 'th-3', 'th-4']);

  // a reset due for a thread the board already replaced is not applied a second time
  r.kv('context_reset:T-C', { thread_id: 'th-4', reason: 'x', execution_id: 'e6' });
  await new Promise((res) => setTimeout(res, 5));
  k.controls = Object.assign({}, k.controls, { fresh_session: { batch_id: 'T-C', requested_at: new Date().toISOString() } });
  const t7 = await k.turn('e7', { tokens: 1000, model: MODEL, window: W, compacted: null });
  assert.strictEqual(t7.thread, 'th-5', 'board request and context reset together: one new session');
  k.controls = Object.assign({}, k.controls, { fresh_session: null });
  const t8 = await k.turn('e8', { tokens: 1000, model: MODEL, window: W, compacted: null });
  assert.strictEqual(t8.thread, 'th-5'); assert.deepStrictEqual(k.threads.length, 5);
  r.kv('context_reset:T-C', { thread_id: 'th-gone', reason: 'x', execution_id: 'e0' });
  const t9 = await k.turn('e9', { tokens: 1000, model: MODEL, window: W, compacted: null });
  assert.strictEqual(t9.thread, 'th-5', 'a stale reset for an older thread is dropped'); assert.strictEqual(r.kv('context_reset:T-C'), null);
});

test('runner: "context_reset": false keeps the session; the Codex engine is unchanged (no measurement, no context-file line)', async () => {
  const off = rig('claude'); off.r.cfg.context_reset = false;
  await off.k.turn('e1', { tokens: 990000, model: MODEL, window: W, compacted: { trigger: 'auto' } });
  assert.strictEqual((await off.k.turn('e2', null)).thread, 'th-1');
  const cx = rig('stdio');
  const c1 = await cx.k.turn('e1', { tokens: 990000, model: MODEL, window: W, compacted: null });
  assert.doesNotMatch(c1.prompt, /FRESH SESSION/, 'Codex prompts unchanged');
  await cx.k.turn('e2', undefined);
  assert.deepStrictEqual(cx.k.threads, ['th-1']); assert.deepStrictEqual(cx.k.done(), []);
});

test('runner + claude engine end to end: a turn over the threshold makes the next dispatch start a new Claude session', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-ctx-e2e-'));
  const wt = path.join(dir, 'wt'); fs.mkdirSync(path.join(wt, '.git'), { recursive: true }); fs.mkdirSync(path.join(dir, 'state'));
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  const log = path.join(dir, 'argv.jsonl');
  Object.assign(process.env, { FAKE_CLAUDE_LOG: log, FAKE_CLAUDE_MODE: 'quick', FAKE_CLAUDE_CTX: '700000', FAKE_CLAUDE_WINDOW: String(W) });
  const r = new Runner({ role: 'server', state_dir: path.join(dir, 'state'), board_url: 'http://127.0.0.1:1', _token: 'x', _file: path.join(dir, 'config.json'), worktrees: { rora: wt }, codex_transport: 'claude', claude_bin: FAKE, claude_model: 'opus' });
  r.openState();
  const controls = { paused: false, batches: [{ batch_id: 'T-C', revision: 1, status: 'active' }], directives: [] }; const posted = [];
  r.board = { controls: async () => controls, heartbeat: async () => controls, taskStatus: async () => ({}), blocker: async () => ({}), manifest: async () => ({ manifest }),
    req: async (m, p, body) => { posted.push([p, body]); return p.startsWith('/v1/pinboard') ? { items: [] } : p.startsWith('/v1/dispatch') ? { decision: 'auto', go: true } : p.startsWith('/v1/messages') ? { messages: [] } : {}; } };
  try {
    await r.connectCodex();
    for (const k of ['FAKE_CLAUDE_CTX', 'FAKE_CLAUDE_WINDOW']) delete process.env[k]; // the engine keeps its own copy of the environment
    const one = async (id) => {
      r.db.prepare("INSERT INTO executions(id,batch_id,manifest_rev,task_id,key,state,created_at) VALUES (?,?,?,?,?,?,?)").run(id, 'T-C', 1, 'assemble', `k:${id}`, 'scheduled', new Date().toISOString());
      r.controls = controls; await r.dispatch({ m: manifest, ev, ex: r.exec(id) });
      await waitFor(() => r.exec(id).state === 'blocked', 15000); // the turn's completion flows through the engine's events (no handoff -> blocked)
      return r.exec(id);
    };
    const s1 = await one('s1');
    assert.strictEqual(r.kv('context_reset:T-C').thread_id, s1.thread_id, '700,000 of 1,000,000 tokens is over 0.6');
    assert.match(r.kv('context_reset:T-C').reason, /700,000 of 1,000,000 tokens \(70%\) >= threshold 600,000/);
    const s2 = await one('s2');
    assert.notStrictEqual(s2.thread_id, s1.thread_id, 'new Claude session');
    const [c1, c2] = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.strictEqual(c1.args[c1.args.indexOf('--session-id') + 1], s1.thread_id);
    assert.strictEqual(c2.args[c2.args.indexOf('--session-id') + 1], s2.thread_id, 'started with --session-id, not --resume of the old one');
    assert.ok(!c2.args.includes('--resume'));
    const prompt = fs.readFileSync(path.join(dir, 'state', 'claude', 'turns', `${s2.turn_id}.prompt`), 'utf8');
    assert.match(prompt, FRESH); assert.ok(c2.prompt_len > 40000, 'the fresh session receives the full batch brief');
    assert.ok(posted.some(([p, b]) => p === '/v1/runner/fresh-session-done' && b.old_thread === s1.thread_id && b.new_thread === s2.thread_id));
  } finally {
    for (const k of ['FAKE_CLAUDE_LOG', 'FAKE_CLAUDE_MODE', 'FAKE_CLAUDE_CTX', 'FAKE_CLAUDE_WINDOW']) delete process.env[k];
    if (r.codex) r.codex.close();
  }
});
