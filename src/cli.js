#!/usr/bin/env node
'use strict';
// relay — command line for platform leads and the owner.
//  Agent identity (uses ~/.config/rora-relay/config.json + token):
//    relay doctor                       check config, token permissions, board reachability, Codex daemon, worktrees
//    relay post --json file.json        publish a structured message (same fields as the MCP post_message tool)
//    relay inbox [--after N]            print recent group messages
//    relay ack <message-id> [received|processed]
//    relay check-go <action> --exec <execution-id>
//    relay watch [--batch ID] [--wait] [--print]   open the Codex CLI on this machine's live managed session
//  Owner (needs --admin-token-file or RELAY_ADMIN_TOKEN, and --board URL or config):
//    relay admin status | pause [global|server|android|imac] | resume [...] | stop-batch <id>
//    relay admin start-batch <BATCH-ID> <brief.md>      post a brief; all three agents start their part
//    relay admin confirm-gate <BATCH-ID> backend-live   after YOU deployed the combined commit (or no deploy needed)
//    relay admin approve <approval-id> accept|decline|cancel | interrupt <role> | retry <role> <execution-id>
//    relay admin allow-cycles <batch> <task> <extra>
//    relay admin register-manifest <file.json> | resolve <blocker-id> | request <batch> <rev> <satisfies> <recipient> [text]
process.removeAllListeners('warning');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { loadConfig, BoardClient, expand } = require('./lib/client');
const ops = require('./ops');
const { newId, SCHEMA_VERSION } = require('./lib/contract');
const { validateManifest } = require('./lib/gates');
const { watchArgs, wsEndpoint } = require('./lib/codex');

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const print = (o) => console.log(typeof o === 'string' ? o : JSON.stringify(o, null, 2));

function adminClient() {
  let board = opt('board'); let token = process.env.RELAY_ADMIN_TOKEN;
  if (!board) { try { board = JSON.parse(fs.readFileSync(expand(process.env.RELAY_CONFIG || '~/.config/rora-relay/config.json'), 'utf8')).board_url; } catch {} }
  const tf = opt('admin-token-file') || '~/.config/rora-relay/admin-token';
  if (!token && fs.existsSync(expand(tf))) {
    if ((fs.statSync(expand(tf)).mode & 0o077) && process.platform !== 'win32') throw new Error(`${tf} must be chmod 600`);
    token = fs.readFileSync(expand(tf), 'utf8').trim();
  }
  if (!board || !token) throw new Error('admin commands need --board URL (or config) and an admin token (--admin-token-file / RELAY_ADMIN_TOKEN)');
  return new BoardClient({ board_url: board, _token: token });
}

async function doctor() {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ check: name, ok, detail });
  let cfg;
  try { cfg = loadConfig(opt('config')); add('config + token file permissions', true, cfg._file); } catch (e) { add('config + token', false, e.message); return print(checks); }
  add('role', ['server', 'android', 'imac'].includes(cfg.role), cfg.role);
  try { const c = await new BoardClient(cfg).controls(); add('board reachable + credential valid', true, `${cfg.board_url} paused=${c.paused}`); }
  catch (e) { add('board reachable + credential valid', false, `${cfg.board_url}: ${e.message}`); }
  // On Windows, npm installs codex as codex.cmd, which Node can only launch through a shell.
  const sh = (bin, args) => { try { return execFileSync(bin, args, { encoding: 'utf8', timeout: 30000, shell: process.platform === 'win32' }).trim(); } catch (e) { return null; } };
  const ver = sh(cfg.codex_bin || 'codex', ['--version']);
  add('codex installed', Boolean(ver), ver || 'not found on PATH (set codex_bin)');
  const transport = cfg.codex_transport || (process.platform === 'win32' ? 'stdio' : 'daemon');
  if (transport === 'daemon') {
    const d = sh(cfg.codex_bin || 'codex', ['app-server', 'daemon', 'version']);
    add('codex app-server daemon', Boolean(d && /"status":"running"/.test(d)), d ? d.split('\n').pop() : 'not running (the runner starts it)');
  } else add('codex transport', true, transport === 'ws' ? `ws (runner-owned app-server on ${wsEndpoint(cfg).url}; "relay watch" attaches)` : 'stdio (runner owns its app-server; nothing can attach)');
  add('managed-thread access', true, cfg.codex_full_access === true ? 'full access: no approval prompts, no sandbox' : "this machine's Codex config (approval prompts may appear)");
  const ts = sh('tailscale', ['status', '--self', '--json']);
  add('tailscale', Boolean(ts), ts ? `self ${(JSON.parse(ts).Self || {}).HostName || ''} online=${(JSON.parse(ts).Self || {}).Online}` : 'tailscale CLI not found or not logged in');
  for (const [label, p] of Object.entries(cfg.worktrees || {})) {
    const head = sh('git', ['-C', p, 'rev-parse', 'HEAD']); const st = sh('git', ['-C', p, 'status', '--porcelain']);
    add(`worktree ${label}`, Boolean(head), head ? `${p} HEAD ${head} dirty_files=${st ? st.split('\n').filter(Boolean).length : 0}` : `${p} is not a git worktree`);
  }
  const mcp = sh(cfg.codex_bin || 'codex', ['mcp', 'list']);
  add('codex MCP rora_relay registered', Boolean(mcp && /rora_relay/.test(mcp)), mcp ? 'see `codex mcp list`' : 'codex mcp list failed');
  print(checks);
  process.exitCode = checks.every((c) => c.ok) ? 0 : 1;
}

// Attach a Codex CLI to the runner's managed session on this machine, so the owner can watch each turn live
// (and steer it if needed). It does not start work; the runner still decides when a turn starts.
async function watch() {
  const cfg = loadConfig(opt('config'));
  const transport = cfg.codex_transport || (process.platform === 'win32' ? 'stdio' : 'daemon');
  if (transport === 'stdio') throw new Error('this runner uses the stdio transport, which a Codex CLI cannot attach to; set "codex_transport": "ws" in the relay config and restart the runner');
  const { DatabaseSync } = require('node:sqlite');
  const file = path.join(cfg.state_dir, 'runner.sqlite');
  const find = () => {
    if (!fs.existsSync(file)) return null;
    const db = new DatabaseSync(file, { readOnly: true });
    try { // a session is attachable once its first turn has started (Codex has written it to disk)
      return db.prepare(`SELECT s.batch_id, s.thread_id FROM sessions s WHERE (? IS NULL OR s.batch_id = ?)
        AND EXISTS (SELECT 1 FROM executions e WHERE e.thread_id = s.thread_id AND e.turn_id IS NOT NULL) ORDER BY s.created_at DESC LIMIT 1`).get(opt('batch') ?? null, opt('batch') ?? null) || null;
    } finally { db.close(); }
  };
  let s = find();
  if (!s && argv.includes('--wait')) {
    console.error('Waiting for this runner to start its first turn' + (opt('batch') ? ` in ${opt('batch')}` : '') + '…');
    while (!(s = find())) await new Promise((r) => setTimeout(r, 3000));
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!s) { console.error('No managed session yet: it is created when this machine starts its first task. Use --wait to open it as soon as it exists.'); process.exitCode = 3; return; }
  const env = Object.assign({}, process.env, cfg.codex_home ? { CODEX_HOME: expand(cfg.codex_home) } : {});
  for (const k of ['RELAY_TOKEN', 'RELAY_ADMIN_TOKEN', 'RELAY_OWNER_WEBHOOK']) delete env[k];
  const tokenEnv = 'RORA_RELAY_CODEX_WS_TOKEN';
  const ep = transport === 'ws' ? wsEndpoint(cfg) : null;
  if (ep) env[tokenEnv] = ep.token;
  const args = watchArgs({ transport, url: ep && ep.url, threadId: s.thread_id, tokenEnv });
  const bin = cfg.codex_bin || 'codex';
  console.error(`Batch ${s.batch_id}, thread ${s.thread_id}. Turns the runner starts appear here live. Typing here steers the agent; leave it to the board unless you mean to.`);
  if (argv.includes('--print')) return print([bin, ...args].join(' '));
  const win = process.platform === 'win32';
  const q = (x) => (win && /\s/.test(x) && !/^".*"$/.test(x) ? `"${x}"` : x);
  const { spawn } = require('node:child_process');
  const child = spawn(q(bin), args, { stdio: 'inherit', env, shell: win });
  await new Promise((r) => child.on('exit', (code) => { process.exitCode = code ?? 0; r(); }));
}

async function main() {
  const cmd = pos[0];
  if (cmd === 'doctor') return doctor();
  if (cmd === 'watch') return watch();
  if (cmd === 'admin') {
    const a = adminClient(); const sub = pos[1];
    if (sub === 'status') return print(await a.req('GET', '/v1/status'));
    if (sub === 'pause' || sub === 'resume') return print(await a.req('POST', '/v1/admin/pause', { scope: pos[2] || 'global', paused: sub === 'pause' }));
    if (sub === 'stop-batch') return print(await a.req('POST', `/v1/admin/batch/${encodeURIComponent(pos[2])}/stop`, {}));
    if (sub === 'resolve') return print(await a.req('POST', `/v1/admin/blockers/${pos[2]}/resolve`, {}));
    if (sub === 'register-manifest') {
      const m = JSON.parse(fs.readFileSync(pos[2], 'utf8'));
      const errs = validateManifest(m); if (errs.length) { print({ ok: false, errors: errs }); process.exitCode = 1; return; }
      return print(await a.req('POST', '/v1/admin/manifest', m));
    }
    if (sub === 'request') {
      const [, , batch, rev, satisfies, recipient, ...text] = pos;
      return print(await a.req('POST', '/v1/messages', { id: newId(), schema: SCHEMA_VERSION, batch_id: batch, manifest_rev: Number(rev), type: 'request',
        recipients: [recipient], satisfies, requested_action: text.join(' ') || `start ${satisfies}`, dedup_key: opt('dedup') || `owner-request:${satisfies}:${Date.now()}`, body: text.join(' ') }));
    }
    if (sub === 'start-batch') { // relay admin start-batch <BATCH-ID> <brief.md>
      return print(await a.req('POST', '/v1/admin/start-batch', { batch_id: pos[2], brief: fs.readFileSync(pos[3], 'utf8') }));
    }
    if (sub === 'approve') { // relay admin approve <approval-id> accept|decline|cancel
      if (!['accept', 'decline', 'cancel'].includes(pos[3])) throw new Error('say explicitly: accept, decline or cancel');
      return print(await a.req('POST', `/v1/admin/approvals/${pos[2]}`, { decision: pos[3] }));
    }
    if (sub === 'interrupt') return print(await a.req('POST', '/v1/admin/interrupt', { role: pos[2] }));
    if (sub === 'allow-cycles') { // relay admin allow-cycles <batch> <task> <extra>   total extra cycles for one task, same revision
      if (!pos[2] || !pos[3] || pos[4] === undefined) throw new Error('usage: relay admin allow-cycles <batch> <task> <extra>');
      return print(await a.req('POST', '/v1/admin/cycles', { batch_id: pos[2], task_id: pos[3], extra: Number(pos[4]) }));
    }
    if (sub === 'retry') { // relay admin retry <role> <execution-id>   re-run one blocked task with the same inputs
      if (!pos[2] || !pos[3]) throw new Error('usage: relay admin retry <server|android|imac> <execution-id>');
      return print(await a.req('POST', '/v1/admin/retry', { role: pos[2], execution_id: pos[3] }));
    }
    if (sub === 'confirm-gate') { // relay admin confirm-gate <BATCH-ID> <satisfies>   (e.g. backend-live)
      const st = await a.req('GET', '/v1/status');
      const g = st.owner_gates.find((x) => x.batch_id === pos[2] && x.satisfies === pos[3]);
      if (!g) throw new Error('no such pending owner gate');
      return print(await a.req('POST', '/v1/messages', { id: newId(), schema: SCHEMA_VERSION, batch_id: g.batch_id, manifest_rev: g.revision, type: 'request', recipients: ['android', 'imac'],
        satisfies: g.satisfies, source: { repo: g.repo, ref: g.ref || undefined, commit: g.commit }, requested_action: 'build and install this exact combined commit', dedup_key: `gate:${g.satisfies}:${g.commit}`, body: `Owner confirmed: ${g.prompt}` }));
    }
    if (sub === 'say') {
      const [, , batch, rev, ...text] = pos;
      return print(await a.req('POST', '/v1/messages', { id: newId(), schema: SCHEMA_VERSION, batch_id: batch, manifest_rev: Number(rev), type: 'informational',
        recipients: ['server', 'android', 'imac'], dedup_key: `owner-say:${Date.now()}`, body: text.join(' ') }));
    }
    throw new Error('unknown admin command');
  }
  const cfg = loadConfig(opt('config'));
  if (cmd === 'post') return print(await ops.postMessage(cfg, JSON.parse(fs.readFileSync(opt('json'), 'utf8'))));
  if (cmd === 'inbox') return print(await ops.readInbox(cfg, { after: Number(opt('after') || 0), limit: Number(opt('limit') || 30) }));
  if (cmd === 'ack') return print(await ops.acknowledge(cfg, { message_id: pos[1], stage: pos[2] || 'received' }));
  if (cmd === 'check-go') { const r = await ops.checkGo(cfg, { action: pos[1], execution_id: opt('exec'), state_verified: opt('state-verified') }); print(r); process.exitCode = r.go ? 0 : 3; return; }
  const lines = fs.readFileSync(__filename, 'utf8').split('\n').slice(2);
  console.error(lines.slice(0, lines.findIndex((l) => !l.startsWith('//'))).join('\n').replace(/^\/\/ ?/gm, ''));
  process.exitCode = 2;
}
main().catch((e) => { console.error(`relay: ${e.message}`); process.exitCode = 1; });
