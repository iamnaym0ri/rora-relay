'use strict';
// Minimal client for the Codex app-server daemon (supported interface, codex-cli >= 0.162).
// Transport verified locally on 0.162.1: the daemon's control socket is a local Unix socket
// ($CODEX_HOME/app-server-control/app-server-control.sock, dir mode 0700) that speaks JSON-RPC over WebSocket.
// Nothing is exposed beyond loopback (the Windows 'ws' transport requires a capability token), and approval
// requests are answered only with an explicit owner decision.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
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

// Per-machine opt-in ("codex_full_access": true in the relay config): managed threads run with no approval
// prompts and no sandbox. Off by default, so the machine's own Codex config applies. Verified on 0.162.1:
// commands and rora_relay tool calls then run without any approval or elicitation request.
function threadAccess(cfg) {
  return cfg && cfg.codex_full_access === true ? { approvalPolicy: 'never', sandbox: 'danger-full-access' } : {};
}

// The runner-owned WebSocket app-server: loopback only, capability-token auth. The token sits next to the relay
// config (the folder bootstrap restricts to the owner) and is created once, so a restarted runner can reuse it.
function wsEndpoint(cfg) {
  const port = Number(cfg.codex_ws_port || 7319);
  const tokenFile = path.join(path.dirname(cfg._file), 'codex-ws.token');
  if (!fs.existsSync(tokenFile)) fs.writeFileSync(tokenFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  return { url: `ws://127.0.0.1:${port}`, port, tokenFile, token: fs.readFileSync(tokenFile, 'utf8').trim() };
}

// `codex resume` arguments that attach a Codex CLI to the runner's live session (read along, or steer).
// The update check is skipped for this launch only: its prompt blocks the attach, and the relay is pinned to a tested version.
function watchArgs({ transport, url, threadId, tokenEnv }) {
  const head = ['-c', 'check_for_update_on_startup=false', 'resume', '--remote'];
  if (transport === 'ws') return [...head, url, '--remote-auth-token-env', tokenEnv, threadId];
  return [...head, 'unix://', threadId];
}

// Three supported transports:
//  - 'daemon' (macOS/Linux): shared local daemon over its Unix socket; turns survive runner restarts.
//  - 'stdio'  (fallback): runner owns `codex app-server --listen stdio://`; a runner restart interrupts the
//    in-flight turn, which reconciliation then handles (blocked if it had side effects). Nothing can attach.
//  - 'ws'     (Windows native): runner reuses or starts `codex app-server --listen ws://127.0.0.1:<port>` with
//    capability-token auth, so `relay watch` can attach a Codex CLI. The server outlives a runner restart, so an
//    in-flight turn survives it; a freshly started server is reconciled like stdio.
class CodexClient extends EventEmitter {
  constructor(socketPath, clientName = 'rora-relay-runner', clientVersion = '1.0.0', opts = {}) {
    super(); this.socketPath = socketPath; this.name = clientName; this.version = clientVersion;
    this.nextId = 1; this.pending = new Map(); this.ws = null; this.opts = opts;
  }
  connect() {
    const t = this.opts.transport;
    return t === 'stdio' ? this._connectStdio() : t === 'ws' ? this._connectWs() : this._open(`ws+unix://${this.socketPath}:/`);
  }
  async _connectWs() {
    const { url, token, tokenFile } = this.opts.endpoint;
    const headers = { authorization: `Bearer ${token}` };
    try { const r = await this._open(url, { headers }); this.reused = true; return r; } catch {} // a previous runner's server
    const { spawn } = require('node:child_process');
    const win = process.platform === 'win32';
    const q = (s) => (win && /\s/.test(s) && !/^".*"$/.test(s) ? `"${s}"` : s);
    const child = spawn(q(this.opts.bin || 'codex'), ['app-server', '--listen', url, '--ws-auth', 'capability-token', '--ws-token-file', q(tokenFile)],
      { env: this.opts.env, stdio: 'ignore', shell: win, windowsHide: true, detached: true });
    let exited = false; child.on('exit', () => { exited = true; }); child.on('error', () => { exited = true; });
    child.unref(); // keep serving (and keep any running turn alive) if the runner restarts
    for (let i = 0; i < 60 && !exited; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try { const r = await this._open(url, { headers }); this.reused = false; return r; } catch {}
    }
    throw new Error(`could not start codex app-server on ${url}${exited ? ' (it exited; is the port in use?)' : ''}`);
  }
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
  _open(address, options) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(address, options);
      ws.on('unexpected-response', (req, res) => { req.destroy(); reject(new Error(`codex app-server refused the connection (HTTP ${res.statusCode})`)); });
      ws.on('error', (e) => { if (this.ws === ws) this.emit('error', e); reject(e); });
      ws.on('open', async () => {
        this.ws = ws;
        ws.on('message', (d) => this._onMessage(d));
        ws.on('close', () => { for (const [, p] of this.pending) p.reject(new Error('codex connection closed')); this.pending.clear(); this.emit('close'); });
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
  // `access` is empty unless the machine opted in to full access (threadAccess); otherwise its Codex config applies.
  startThread({ cwd, developerInstructions, access }) { return this.call('thread/start', { cwd, developerInstructions, ...(access || {}) }); }
  resumeThread(threadId, access) { return this.call('thread/resume', { threadId, excludeTurns: true, ...(access || {}) }); }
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

module.exports = { ensureDaemon, CodexClient, sideEffectItems, threadAccess, wsEndpoint, watchArgs };
