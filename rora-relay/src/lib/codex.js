'use strict';
// Minimal client for the Codex app-server daemon (supported interface, codex-cli >= 0.162).
// Transport verified locally on 0.162.1: the daemon's control socket is a local Unix socket
// ($CODEX_HOME/app-server-control/app-server-control.sock, dir mode 0700) that speaks JSON-RPC over WebSocket.
// We never expose it to the network and never answer approval requests.
const { execFile } = require('node:child_process');
const { EventEmitter } = require('node:events');
const WebSocket = require('ws');

function run(bin, args, env) {
  return new Promise((resolve, reject) => execFile(bin, args, { env, timeout: 60000 }, (e, out, err) => (e ? reject(new Error(`${bin} ${args.join(' ')}: ${err || e.message}`)) : resolve(out))));
}

// Ensure the local daemon runs; return { socketPath, version }.
async function ensureDaemon(bin, env) {
  const parse = (out) => { const lines = out.trim().split('\n'); return JSON.parse(lines[lines.length - 1]); };
  let info;
  try { info = parse(await run(bin, ['app-server', 'daemon', 'version'], env)); } catch { info = null; }
  if (!info || info.status !== 'running') info = parse(await run(bin, ['app-server', 'daemon', 'start'], env));
  if (!info.socketPath) throw new Error('codex daemon did not report a socketPath');
  return { socketPath: info.socketPath, version: info.appServerVersion || info.cliVersion };
}

// Two supported transports:
//  - 'daemon' (macOS/Linux): shared local daemon over its Unix socket; turns survive runner restarts.
//  - 'stdio'  (Windows native, or fallback): runner owns `codex app-server --listen stdio://`; a runner restart
//    interrupts the in-flight turn, which reconciliation then handles (blocked if it had side effects).
class CodexClient extends EventEmitter {
  constructor(socketPath, clientName = 'rora-relay-runner', clientVersion = '1.0.0', opts = {}) {
    super(); this.socketPath = socketPath; this.name = clientName; this.version = clientVersion;
    this.nextId = 1; this.pending = new Map(); this.ws = null; this.opts = opts;
  }
  connect() { return this.opts.transport === 'stdio' ? this._connectStdio() : this._connectSocket(); }
  _connectStdio() {
    const { spawn } = require('node:child_process');
    const bin = this.opts.bin || 'codex';
    // On Windows, npm's codex is codex.cmd, which Node can only start through a shell; quote paths with spaces.
    const win = process.platform === 'win32';
    const cmd = win && /\s/.test(bin) && !/^".*"$/.test(bin) ? `"${bin}"` : bin;
    const child = spawn(cmd, ['app-server', '--listen', 'stdio://'], { env: this.opts.env, stdio: ['pipe', 'pipe', 'ignore'], shell: win, windowsHide: true });
    this.child = child;
    child.stdout.setEncoding('utf8'); // never split a multi-byte character across chunks
    child.stdin.on('error', (e) => this.emit('error', e)); // EPIPE after the app-server exits must not crash the runner
    let buf = '';
    child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) this._onMessage(line); } });
    child.on('exit', () => { for (const [, p] of this.pending) p.reject(new Error('codex app-server exited')); this.pending.clear(); this.emit('close'); });
    this.ws = { send: (s) => { if (!child.stdin.destroyed) child.stdin.write(s + '\n'); }, close: () => child.kill() };
    return new Promise((resolve, reject) => {
      child.on('error', reject);
      this.call('initialize', { clientInfo: { name: this.name, version: this.version } })
        .then((r) => { this.ws.send(JSON.stringify({ method: 'initialized' })); resolve(r); }, reject);
    });
  }
  _connectSocket() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws+unix://${this.socketPath}:/`);
      this.ws = ws;
      ws.on('message', (d) => this._onMessage(d));
      ws.on('close', () => { for (const [, p] of this.pending) p.reject(new Error('codex connection closed')); this.pending.clear(); this.emit('close'); });
      ws.on('error', (e) => { this.emit('error', e); reject(e); });
      ws.on('open', async () => {
        try {
          const r = await this.call('initialize', { clientInfo: { name: this.name, version: this.version } });
          ws.send(JSON.stringify({ method: 'initialized' }));
          resolve(r);
        } catch (e) { reject(e); }
      });
    });
  }
  close() { try { this.ws && this.ws.close(); } catch {} }
  call(method, params, timeoutMs = 60000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} timed out`)); }, timeoutMs);
      this.pending.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  _onMessage(d) {
    let o; try { o = JSON.parse(d); } catch { return; }
    if (o.id !== undefined && o.method === undefined) {
      const p = this.pending.get(o.id); if (!p) return; this.pending.delete(o.id);
      if (o.error) p.reject(Object.assign(new Error(o.error.message || 'rpc error'), { rpc: o.error })); else p.resolve(o.result);
    } else if (o.id !== undefined && o.method) {
      // Server-to-client request (approvals, user input, elicitations, tool calls). The runner NEVER
      // answers these: it reports them so the owner can decide through Codex's own approval path.
      this.emit('serverRequest', o);
    } else if (o.method) {
      this.emit('notification', o);
    }
  }
  // Reply to a server request. Used ONLY to relay an explicit owner decision (accept once / decline / cancel).
  respond(id, result) { this.ws.send(JSON.stringify({ id, result })); }
  interrupt(threadId, turnId) { return this.call('turn/interrupt', { threadId, turnId }); }
  // ---- thin wrappers over methods verified in the 0.162.1 schema ----
  // Deliberately no sandbox/approvalPolicy overrides: the machine's existing Codex config applies.
  startThread({ cwd, developerInstructions }) { return this.call('thread/start', { cwd, developerInstructions }); }
  resumeThread(threadId) { return this.call('thread/resume', { threadId, excludeTurns: true }); }
  startTurn({ threadId, executionId, text }) {
    return this.call('turn/start', { threadId, clientUserMessageId: executionId, input: [{ type: 'text', text }] });
  }
  async listTurns(threadId, limit = 20) {
    const r = await this.call('thread/turns/list', { threadId, limit, itemsView: 'full' });
    return r.data || [];
  }
  // Find the turn our execution created, by the clientUserMessageId we attached.
  async findExecutionTurn(threadId, executionId) {
    const turns = await this.listTurns(threadId, 50);
    for (const t of turns) if ((t.items || []).some((i) => i.type === 'userMessage' && i.clientId === executionId)) return t;
    return null;
  }
}

const SIDE_EFFECT_ITEMS = new Set(['commandExecution', 'fileChange', 'mcpToolCall', 'dynamicToolCall', 'collabAgentToolCall']);
// Relay's own tools are not product side effects.
function sideEffectItems(turn) {
  return (turn.items || []).filter((i) => SIDE_EFFECT_ITEMS.has(i.type) && !(i.type === 'mcpToolCall' && /rora[-_]relay/i.test(i.server || '')));
}

module.exports = { ensureDaemon, CodexClient, sideEffectItems };
