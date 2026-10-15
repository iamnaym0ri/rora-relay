#!/usr/bin/env node
'use strict';
// relay — command line for platform leads and the owner.
//  Agent identity (uses ~/.config/rora-relay/config.json + token):
//    relay doctor                       check config, token permissions, board reachability, Codex daemon, worktrees
//    relay post --json file.json        publish a structured message (same fields as the MCP post_message tool)
//    relay inbox [--after N]            print recent group messages
//    relay ack <message-id> [received|processed]
//    relay check-go <action> --exec <execution-id>
//  Owner (needs --admin-token-file or RELAY_ADMIN_TOKEN, and --board URL or config):
//    relay admin status | pause [global|server|android|imac] | resume [...] | stop-batch <id>
//    relay admin start-batch <BATCH-ID> <brief.md>      post a brief; all three agents start their part
//    relay admin confirm-gate <BATCH-ID> backend-live   after YOU deployed the combined commit (or no deploy needed)
//    relay admin approve <approval-id> accept|decline|cancel | interrupt <role>
//    relay admin register-manifest <file.json> | resolve <blocker-id> | request <batch> <rev> <satisfies> <recipient> [text]
process.removeAllListeners('warning');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { loadConfig, BoardClient, expand } = require('./lib/client');
const ops = require('./ops');
const { newId, SCHEMA_VERSION } = require('./lib/contract');
const { validateManifest } = require('./lib/gates');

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
  } else add('codex transport', true, 'stdio (runner owns its app-server; Windows mode)');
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

async function main() {
  const cmd = pos[0];
  if (cmd === 'doctor') return doctor();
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
  if (cmd === 'check-go') { const r = await ops.checkGo(cfg, { action: pos[1], execution_id: opt('exec') }); print(r); process.exitCode = r.go ? 0 : 3; return; }
  console.error(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 18).join('\n').replace(/^\/\/ ?/gm, ''));
  process.exitCode = 2;
}
main().catch((e) => { console.error(`relay: ${e.message}`); process.exitCode = 1; });
