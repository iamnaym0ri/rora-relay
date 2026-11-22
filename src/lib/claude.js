'use strict';
// Claude Code engine for a runner ("codex_transport": "claude"): the same surface the runner uses from CodexClient,
// implemented with headless `claude -p` turns.
//  - A thread is a Claude Code session (UUID): the first turn creates it with --session-id, later turns --resume it.
//    The thread's developer instructions (role brief) are appended to the system prompt on every turn.
//  - A turn is one DETACHED `claude -p --output-format stream-json` process writing its events to a file under the
//    runner's state dir. The process survives a runner restart (like the Codex daemon), and the turn's outcome and
//    side effects are always reconstructed from its file, so reconcile, liveness and owner retry work unchanged.
//  - The rora_relay MCP tools come from this checkout's src/mcp.js with the runner's relay config (no credentials
//    are passed on the command line). Sub-agent tools are disallowed. Full access mirrors codex_full_access: the
//    owner's per-machine opt-in, here --permission-mode bypassPermissions.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile, execFileSync } = require('node:child_process');
const { EventEmitter } = require('node:events');

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, v) => { const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, f); };
function alive(pid) { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

// Claude Code tool calls -> the item kinds the runner understands (sideEffectItems counts commandExecution,
// fileChange and non-relay mcpToolCall as side effects; reads and searches are not).
function toItem(block) {
  const n = block.name || ''; const i = block.input || {};
  if (n === 'Bash') return { type: 'commandExecution', command: String(i.command || '') };
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(n)) return { type: 'fileChange', changes: { [i.file_path || i.notebook_path || '?']: {} } };
  if (n.startsWith('mcp__')) { const [, server, ...tool] = n.split('__'); return { type: 'mcpToolCall', server, tool: tool.join('__') }; }
  return { type: 'toolCall', tool: n };
}

// Context size of a session, from the turn's stream-json events (checked against claude-code 2.1.330 output):
//  - tokens: the LAST main-session assistant message's message.usage input_tokens + cache_read_input_tokens +
//    cache_creation_input_tokens (what the model was sent on its final request). Messages from sub-agents
//    (parent_tool_use_id) and synthetic API-error messages (model "<synthetic>", all-zero usage) are skipped.
//    result.usage is NOT used: it sums every request of the turn.
//  - window: result.modelUsage[<that model>].contextWindow (matched by key, then by canonicalModel, then the only entry);
//    null when the turn has no result event (interrupted) or the field is missing.
//  - compacted: a {type:"system", subtype:"compact_boundary", compact_metadata:{trigger, pre_tokens}} event.
const DEFAULT_RESET_RATIO = 0.3; // owner, 22 Nov: preserve the usage limit; the context file carries continuity
const DEFAULT_RESET_TOKENS = 60000; // window unknown: 0.3 of a 200k window, the smallest current Claude window
function windowFor(modelUsage, model) {
  if (!modelUsage || typeof modelUsage !== 'object') return null;
  const e = Object.entries(modelUsage).filter(([, v]) => v && Number(v.contextWindow) > 0);
  const hit = e.find(([k]) => k === model) || e.find(([, v]) => model && v.canonicalModel === model) || (e.length === 1 ? e[0] : null);
  return hit ? Number(hit[1].contextWindow) : null;
}
// Whether the next turn of this session should start a fresh session instead: the context reached the threshold
// (context_reset_ratio x window; context_reset_tokens when the window is unknown), or Claude Code compacted it.
// "context_reset": false in the runner config turns the check off.
function contextResetDecision(ctx, cfg = {}) {
  if (!ctx || cfg.context_reset === false) return { due: false };
  const ratio = Number(cfg.context_reset_ratio) > 0 && Number(cfg.context_reset_ratio) <= 1 ? Number(cfg.context_reset_ratio) : DEFAULT_RESET_RATIO;
  const window = Number(ctx.window) > 0 ? Number(ctx.window) : null;
  const threshold = window ? Math.floor(window * ratio) : (Number(cfg.context_reset_tokens) > 0 ? Number(cfg.context_reset_tokens) : DEFAULT_RESET_TOKENS);
  const tokens = Number(ctx.tokens) > 0 ? Number(ctx.tokens) : null;
  const n = (x) => x.toLocaleString('en-US');
  const size = tokens ? `${n(tokens)}${window ? ` of ${n(window)} tokens (${Math.round((tokens / window) * 100)}%)` : ' tokens (window unknown)'}` : 'size unknown';
  const over = Boolean(tokens && tokens >= threshold);
  const compacted = ctx.compacted || null;
  const reason = compacted ? `Claude Code compacted the session (${compacted.trigger || '?'}, ${compacted.pre_tokens ? `${n(compacted.pre_tokens)} tokens before` : 'size unknown'}); context ${size}`
    : `context ${size}${over ? ` >= threshold ${n(threshold)}${window ? ` (${ratio} of the window)` : ' (context_reset_tokens)'}` : ''}`;
  return { due: over || Boolean(compacted), tokens, window, threshold, compacted, reason };
}

class ClaudeClient extends EventEmitter {
  // opts: { bin, model, env, stateDir, relayConfigFile, mcpScript, fullAccess, pollMs }
  constructor(opts) {
    super();
    this.o = Object.assign({ bin: 'claude', model: 'opus', pollMs: 2000, fullAccess: true }, opts);
    this.dir = path.join(this.o.stateDir, 'claude');
    this.reused = true; // turns are detached processes: a runner restart never kills one
    this.reported = new Set(); this.sizes = new Map();
  }
  cmd(args) { // a .js bin (tests) runs under this Node
    return /\.c?js$/i.test(this.o.bin) ? [process.execPath, [this.o.bin, ...args]] : [this.o.bin, args];
  }
  async connect() {
    for (const d of ['threads', 'turns']) fs.mkdirSync(path.join(this.dir, d), { recursive: true, mode: 0o700 });
    const [b, a] = this.cmd(['--version']);
    const out = await new Promise((res, rej) => execFile(b, a, { env: this.o.env, timeout: 60000 }, (e, so, se) => (e ? rej(new Error(`claude --version: ${se || e.message}`)) : res(so))));
    this.version = (/(\d+\.\d+\.\d+)/.exec(out) || [])[1] || 'unknown';
    this.mcpFile = path.join(this.dir, 'mcp.json');
    writeJson(this.mcpFile, { mcpServers: { rora_relay: { command: process.execPath, args: [this.o.mcpScript], env: { RELAY_CONFIG: this.o.relayConfigFile } } } });
    // Turns that already ended before this connection are not re-announced (reconcile handles them).
    for (const t of this.allTurns()) if (this.state(t).status !== 'inProgress') this.reported.add(t.id);
    this.timer = setInterval(() => this.poll(), this.o.pollMs); this.timer.unref?.();
    return { userAgent: `claude-code/${this.version}` };
  }
  close() { clearInterval(this.timer); this.timer = null; }

  threadFile(id) { return path.join(this.dir, 'threads', `${id}.json`); }
  turnFile(id, ext = 'json') { return path.join(this.dir, 'turns', `${id}.${ext}`); }
  allTurns() { return fs.readdirSync(path.join(this.dir, 'turns')).filter((f) => /^[0-9a-f-]{36}\.json$/.test(f)).map((f) => readJson(path.join(this.dir, 'turns', f), null)).filter(Boolean); }

  async startThread({ cwd, developerInstructions }) {
    const id = crypto.randomUUID();
    writeJson(this.threadFile(id), { id, cwd, developerInstructions: developerInstructions || '', created_at: new Date().toISOString(), started: false });
    return { thread: { id } };
  }
  async resumeThread(threadId) {
    const busy = this.allTurns().some((t) => t.threadId === threadId && this.state(t).status === 'inProgress');
    return { thread: { id: threadId, status: { type: busy ? 'active' : 'idle' } } };
  }
  async startTurn({ threadId, executionId, text }) {
    const th = readJson(this.threadFile(threadId), null);
    if (!th) throw new Error(`unknown Claude thread ${threadId}`);
    const id = crypto.randomUUID();
    fs.writeFileSync(this.turnFile(id, 'prompt'), text, { mode: 0o600 });
    // Codex follows a repository's AGENTS.md by itself; Claude Code reads CLAUDE.md. When the worktree has only
    // AGENTS.md, its rules are appended to the system prompt (read fresh each turn; nothing is written to the repo).
    let repoRules = '';
    if (th.cwd && !fs.existsSync(path.join(th.cwd, 'CLAUDE.md'))) { try { repoRules = fs.readFileSync(path.join(th.cwd, 'AGENTS.md'), 'utf8'); } catch {} }
    const system = [th.developerInstructions, repoRules ? `REPOSITORY RULES (${path.join(th.cwd, 'AGENTS.md')}; binding, as for any agent working in this repository):\n${repoRules}` : ''].filter(Boolean).join('\n\n');
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', this.o.model,
      '--mcp-config', this.mcpFile, '--strict-mcp-config',
      ...(this.o.fullAccess ? ['--permission-mode', 'bypassPermissions'] : []),
      ...(system ? ['--append-system-prompt', system] : []),
      ...(th.started ? ['--resume', threadId] : ['--session-id', threadId]),
      '--disallowedTools', 'Task', 'Agent'];
    const [b, a] = this.cmd(args);
    const inFd = fs.openSync(this.turnFile(id, 'prompt'), 'r'); const outFd = fs.openSync(this.turnFile(id, 'jsonl'), 'a'); const errFd = fs.openSync(this.turnFile(id, 'err'), 'a');
    const child = spawn(b, a, { cwd: th.cwd || undefined, env: this.o.env, detached: true, stdio: [inFd, outFd, errFd], windowsHide: true });
    fs.closeSync(inFd); fs.closeSync(outFd); fs.closeSync(errFd);
    child.on('error', (e) => this.emit('error', e)); child.unref();
    writeJson(this.turnFile(id), { id, threadId, clientId: executionId, pid: child.pid, started_at: new Date().toISOString() });
    th.started = true; writeJson(this.threadFile(threadId), th);
    this.emit('notification', { method: 'turn/started', params: { threadId, turn: { id } } });
    return { turn: { id } };
  }

  // Reconstruct a turn from its event file: status, error and items (including the execution marker).
  state(meta) {
    const lines = (() => { try { return fs.readFileSync(this.turnFile(meta.id, 'jsonl'), 'utf8').split('\n'); } catch { return []; } })();
    const items = [{ type: 'userMessage', clientId: meta.clientId }]; let result = null; let last = null; let compacted = null;
    for (const l of lines) {
      if (!l.trim()) continue; let ev; try { ev = JSON.parse(l); } catch { continue; }
      if (ev.type === 'assistant' && ev.message && Array.isArray(ev.message.content)) for (const c of ev.message.content) {
        if (c.type === 'tool_use') items.push(toItem(c)); else if (c.type === 'text' && c.text) items.push({ type: 'agentMessage', text: String(c.text).slice(0, 2000) });
      }
      if (ev.type === 'assistant' && !ev.parent_tool_use_id && ev.message && ev.message.usage && ev.message.model !== '<synthetic>') {
        const u = ev.message.usage; const tokens = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
        if (tokens > 0) last = { tokens, model: ev.message.model || null };
      }
      if (ev.type === 'system' && ev.subtype === 'compact_boundary') { const cm = ev.compact_metadata || {}; compacted = { trigger: cm.trigger || null, pre_tokens: cm.pre_tokens || null }; }
      if (ev.type === 'result') result = ev;
    }
    const context = last || compacted ? { tokens: last ? last.tokens : null, model: last ? last.model : null, window: result ? windowFor(result.modelUsage, last && last.model) : null, compacted } : null;
    let status; let error = null;
    if (result) { status = result.is_error || (result.subtype && result.subtype !== 'success') ? 'failed' : 'completed'; if (status === 'failed') error = { message: String(result.result || result.subtype || 'claude turn failed').slice(0, 300) }; }
    else if (meta.interrupted || !alive(meta.pid)) status = 'interrupted';
    else status = 'inProgress';
    return { id: meta.id, status, error, items, usage: result && result.usage, cost_usd: result && result.total_cost_usd, context };
  }
  async listTurns(threadId, limit = 50) {
    return this.allTurns().filter((t) => t.threadId === threadId).sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).slice(0, limit).map((t) => this.state(t));
  }
  async findExecutionTurn(threadId, executionId) {
    const m = this.allTurns().find((t) => t.threadId === threadId && t.clientId === executionId);
    return m ? this.state(m) : null;
  }
  async interrupt(threadId, turnId) {
    const m = readJson(this.turnFile(turnId), null); if (!m) return;
    m.interrupted = true; writeJson(this.turnFile(turnId), m);
    if (!alive(m.pid)) return;
    if (process.platform === 'win32') { try { execFileSync('taskkill', ['/T', '/F', '/PID', String(m.pid)], { stdio: 'ignore' }); } catch {} return; }
    try { process.kill(-m.pid, 'SIGINT'); } catch {}
    setTimeout(() => { if (alive(m.pid)) { try { process.kill(-m.pid, 'SIGTERM'); } catch {} } }, 5000).unref?.();
  }
  respond() {} // no approval prompts: full access, or Claude Code's own settings when it is off

  // Announce activity (liveness) and completions to the runner, like the Codex event stream.
  poll() {
    for (const t of this.allTurns()) {
      if (this.reported.has(t.id)) continue;
      let size = 0; try { size = fs.statSync(this.turnFile(t.id, 'jsonl')).size; } catch {}
      if (size !== this.sizes.get(t.id)) { this.sizes.set(t.id, size); this.emit('notification', { method: 'thread/activity', params: { threadId: t.threadId } }); }
      const st = this.state(t);
      if (st.status !== 'inProgress') { this.reported.add(t.id); this.emit('notification', { method: 'turn/completed', params: { threadId: t.threadId, turn: st } }); }
    }
  }
}

module.exports = { ClaudeClient, toItem, contextResetDecision, windowFor, DEFAULT_RESET_RATIO, DEFAULT_RESET_TOKENS };
