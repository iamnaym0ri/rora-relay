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
//  Batch coordinator (needs --coord-token-file or RELAY_COORD_TOKEN; default ~/.config/rora-relay-coordinator/token):
//    relay coord summary | pending | watch                       compact state, dispatches awaiting review, live event stream
//    relay coord approve <execution-id> [--note TEXT] | defer <execution-id> [--note TEXT] | hold <execution-id> --minutes N --note TEXT
//    relay coord directive <batch> <all|server|android|imac> <text...> | retire <directive-id>
//    relay coord pinboard <batch> [--role R] | pin <batch> <item> <state> [note...] | seed <batch> <items.json>
//    relay coord messages [--after SEQ]                          full recent messages (newest 200) as JSON lines
//    relay coord fresh-session <server|android|imac> <batch> [reason]   next turn of that role starts in a new Codex thread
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

function coordClient() {
  let board = opt('board') || process.env.RELAY_BOARD; let token = process.env.RELAY_COORD_TOKEN;
  if (!board) { try { board = JSON.parse(fs.readFileSync(expand(process.env.RELAY_CONFIG || '~/.config/rora-relay/config.json'), 'utf8')).board_url; } catch {} }
  const tf = expand(opt('coord-token-file') || '~/.config/rora-relay-coordinator/token');
  if (!token && fs.existsSync(tf)) token = fs.readFileSync(tf, 'utf8').trim();
  if (!board || !token) throw new Error('coordinator commands need --board URL (or config) and the coordinator token (--coord-token-file / RELAY_COORD_TOKEN)');
  return new BoardClient({ board_url: board, _token: token });
}
const oneLine = (m) => `#${m.seq} ${String(m.created_at || '').slice(11, 19)}Z ${m.sender} ${m.type}${m.task_id ? ` [${m.task_id}]` : ''}${m.satisfies ? ` satisfies=${m.satisfies}` : ''}${m.source ? ` commit=${String(m.source.commit).slice(0, 12)}` : ''} -> ${(m.recipients || []).join(',')}: ${String(m.body || '').replace(/\s+/g, ' ').slice(0, 300)}`;
async function coord() {
  const c = coordClient(); const sub = pos[1];
  if (sub === 'summary') {
    const st = await c.req('GET', '/v1/status'); const t = Date.now();
    print({ server_time: st.server_time, pause: st.controls.global_pause, coordinator: st.coordinator,
      runners: st.runners.map((r) => ({ role: r.role, contact_s: Math.round((t - Date.parse(r.last_contact)) / 1000), active: r.state.active ? `${r.state.active.task_id} ${r.state.active.state} since ${r.state.active.started_at}` : null, queue: r.state.queue_length, error: r.state.last_error || null })),
      batches: st.manifests.filter((m) => m.status === 'active').map((m) => `${m.batch_id} r${m.revision}`), pinboards: st.pinboards, directives: st.directives,
      open_blockers: st.blockers.map((b) => `#${b.id} ${b.role}: ${b.text.slice(0, 140)}`), owner_gates: st.owner_gates.map((g) => `${g.satisfies} ${g.commit.slice(0, 12)}`),
      recent_reviews: st.dispatch_reviews.slice(0, 8), recent_messages: st.messages.slice(0, 15).map(oneLine) });
    return;
  }
  if (sub === 'pending') return print(await c.req('GET', '/v1/dispatch/pending'));
  if (sub === 'approve') return print(await c.req('POST', `/v1/dispatch/${encodeURIComponent(pos[2])}/decide`, { decision: 'approve', note: opt('note') }));
  if (sub === 'defer') return print(await c.req('POST', `/v1/dispatch/${encodeURIComponent(pos[2])}/decide`, { decision: 'defer', note: opt('note') }));
  if (sub === 'hold') return print(await c.req('POST', `/v1/dispatch/${encodeURIComponent(pos[2])}/decide`, { decision: 'hold', note: opt('note'), hold_minutes: Number(opt('minutes') || 30) }));
  if (sub === 'directive') { const [, , batch, who, ...text] = pos; return print(await c.req('POST', '/v1/directives', { batch_id: batch, role: who === 'all' ? null : who, text: text.join(' ') })); }
  if (sub === 'retire') return print(await c.req('POST', `/v1/directives/${Number(pos[2])}/retire`, {}));
  if (sub === 'fresh-session') return print(await c.req('POST', '/v1/session/fresh', { role: pos[2], batch_id: pos[3], reason: pos.slice(4).join(' ') }));
  if (sub === 'pinboard') {
    const pb = await c.req('GET', `/v1/pinboard?batch=${encodeURIComponent(pos[2])}${opt('role') ? `&role=${opt('role')}` : ''}`);
    print(`${pb.batch_id}: ${pb.total} items ${JSON.stringify(pb.counts)}`); for (const i of pb.items) print(`${i.item_id.padEnd(10)} ${i.state.padEnd(12)} ${i.owners.join('+').padEnd(20)} ${String(i.title).slice(0, 90)}${i.note ? ` | ${i.note.slice(0, 80)}` : ''}`); return;
  }
  if (sub === 'pin') { const [, , batch, item, state, ...note] = pos; return print(await c.req('POST', '/v1/pinboard/progress', { batch_id: batch, items: [{ id: item, state, note: note.join(' ') || undefined }] })); }
  if (sub === 'seed') return print(await c.req('POST', '/v1/pinboard/seed', { batch_id: pos[2], items: JSON.parse(fs.readFileSync(pos[3], 'utf8')) }));
  if (sub === 'messages') { const st = await c.req('GET', '/v1/status'); const after = Number(opt('after') || 0); for (const m of st.messages.filter((x) => x.seq > after).reverse()) console.log(JSON.stringify(m)); return; }
  if (sub === 'watch') {
    // One line per event, for a supervising session's monitor: new dispatch reviews, messages, blockers, owner gates.
    const seen = new Set(); let lastSeq = Number(opt('after') || -1); let first = true;
    for (;;) {
      try {
        const st = await c.req('GET', '/v1/status');
        if (lastSeq < 0) lastSeq = st.messages.length ? st.messages[0].seq : 0;
        for (const m of st.messages.filter((x) => x.seq > lastSeq).reverse()) { console.log(`MESSAGE ${oneLine(m)}`); lastSeq = Math.max(lastSeq, m.seq); }
        for (const r of (await c.req('GET', '/v1/dispatch/pending')).reviews) { const k = `review:${r.execution_id}:${r.decision || 'pending'}`; if (!seen.has(k)) { seen.add(k); console.log(`DISPATCH ${r.decision ? r.decision.toUpperCase() : 'PENDING'} ${r.execution_id} ${r.role} ${r.task_id} requested ${r.requested_at} ${r.summary || ''}`); } }
        for (const b of st.blockers) { const k = `blocker:${b.id}:${b.created_at}`; if (!seen.has(k)) { seen.add(k); if (!first) console.log(`BLOCKER #${b.id} ${b.role}: ${b.text.replace(/\s+/g, ' ').slice(0, 200)}`); } }
        for (const g of st.owner_gates) { const k = `gate:${g.satisfies}:${g.commit}`; if (!seen.has(k)) { seen.add(k); console.log(`OWNER-GATE ${g.batch_id} ${g.satisfies} ${g.commit.slice(0, 12)} (owner decision; not the coordinator's)`); } }
        first = false;
      } catch (e) { console.log(`WATCH-ERROR ${e.message}`); }
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  throw new Error('unknown coord command');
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
  const transport = cfg.codex_transport || (process.platform === 'win32' ? 'stdio' : 'daemon');
  if (transport === 'claude') {
    const cv = sh(cfg.claude_bin || 'claude', ['--version']);
    add('claude code installed', Boolean(cv), cv || 'not found on PATH (set claude_bin)');
    add('agent engine', true, `Claude Code headless turns, model ${cfg.claude_model || 'opus'}${cfg.claude_full_access !== false ? ', full access (bypassPermissions)' : ''}; sub-agent tools disallowed; "relay watch" follows the live turn`);
  } else {
  const ver = sh(cfg.codex_bin || 'codex', ['--version']);
  add('codex installed', Boolean(ver), ver || 'not found on PATH (set codex_bin)');
  if (transport === 'daemon') {
    const d = sh(cfg.codex_bin || 'codex', ['app-server', 'daemon', 'version']);
    add('codex app-server daemon', Boolean(d && /"status":"running"/.test(d)), d ? d.split('\n').pop() : 'not running (the runner starts it)');
  } else add('codex transport', true, transport === 'ws' ? `ws (runner-owned app-server on ${wsEndpoint(cfg).url}; "relay watch" attaches)` : 'stdio (runner owns its app-server; nothing can attach)');
  add('managed-thread access', true, cfg.codex_full_access === true ? 'full access: no approval prompts, no sandbox' : "this machine's Codex config (approval prompts may appear)");
  }
  const ts = sh('tailscale', ['status', '--self', '--json']);
  add('tailscale', Boolean(ts), ts ? `self ${(JSON.parse(ts).Self || {}).HostName || ''} online=${(JSON.parse(ts).Self || {}).Online}` : 'tailscale CLI not found or not logged in');
  for (const [label, p] of Object.entries(cfg.worktrees || {})) {
    const head = sh('git', ['-C', p, 'rev-parse', 'HEAD']); const st = sh('git', ['-C', p, 'status', '--porcelain']);
    add(`worktree ${label}`, Boolean(head), head ? `${p} HEAD ${head} dirty_files=${st ? st.split('\n').filter(Boolean).length : 0}` : `${p} is not a git worktree`);
  }
  if (transport !== 'claude') {
    const mcp = sh(cfg.codex_bin || 'codex', ['mcp', 'list']);
    add('codex MCP rora_relay registered', Boolean(mcp && /rora_relay/.test(mcp)), mcp ? 'see `codex mcp list`' : 'codex mcp list failed');
  } else add('rora_relay tools', fs.existsSync(path.join(__dirname, 'mcp.js')), 'provided to each Claude turn by the runner (--mcp-config, strict)');
  print(checks);
  process.exitCode = checks.every((c) => c.ok) ? 0 : 1;
}

// Attach a Codex CLI to the runner's managed session on this machine, so the owner can watch each turn live
// (and steer it if needed). It does not start work; the runner still decides when a turn starts.
async function watch() {
  const cfg = loadConfig(opt('config'));
  const transport = cfg.codex_transport || (process.platform === 'win32' ? 'stdio' : 'daemon');
  if (transport === 'claude') return watchClaude(cfg);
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

// Follow this machine's Claude engine live: the newest turn of the managed session, rendered as text and tool calls.
async function watchClaude(cfg) {
  const dir = path.join(cfg.state_dir, 'claude', 'turns');
  // One readable line per tool call: what it is for, then what it does (not the raw JSON input).
  const short = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const tool = (c) => {
    const i = c.input || {}; const n = c.name || '';
    if (n === 'Bash') return `  $ ${i.description ? `# ${short(i.description, 100)}\n    ` : ''}${short(i.command, 180)}`;
    if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(n)) return `  ✎ ${n.toLowerCase()} ${i.file_path || i.notebook_path || ''}`;
    if (n === 'Read') return `  · read ${i.file_path || ''}${i.offset ? ` (from line ${i.offset})` : ''}`;
    if (n === 'Grep' || n === 'Glob') return `  · ${n.toLowerCase()} ${short(i.pattern, 100)}${i.path ? ` in ${i.path}` : ''}`;
    if (n.startsWith('mcp__')) return `  ◆ relay ${n.split('__').slice(2).join('__')}${i.type ? ` (${i.type})` : ''}`;
    if (n === 'TodoWrite') return `  ☐ plan: ${(i.todos || []).map((t) => `${t.status === 'completed' ? '✓' : t.status === 'in_progress' ? '…' : '·'} ${short(t.content, 50)}`).join(' | ').slice(0, 200)}`;
    return `  · ${n} ${short(JSON.stringify(i), 120)}`;
  };
  const render = (ev) => {
    if (ev.type === 'system' && ev.subtype === 'init') return `── session ${ev.session_id} (${ev.model || ''}) ──`;
    if (ev.type === 'assistant') return (ev.message.content || []).map((c) => (c.type === 'text' ? `\n${c.text}` : c.type === 'tool_use' ? tool(c) : '')).filter(Boolean).join('\n');
    if (ev.type === 'user') return (ev.message.content || []).filter((c) => c.type === 'tool_result').map((c) => {
      const lines = String(Array.isArray(c.content) ? c.content.map((x) => x.text || '').join('\n') : c.content || '').split('\n').map((l) => l.trim()).filter(Boolean);
      return lines.length ? `    ↳ ${lines[0].slice(0, 150)}${lines.length > 1 ? ` … (+${lines.length - 1} lines)` : ''}` : '';
    }).filter(Boolean).join('\n');
    if (ev.type === 'result') return `── turn ${ev.subtype}${ev.total_cost_usd != null ? ` · $${Number(ev.total_cost_usd).toFixed(2)}` : ''} ──`;
    return '';
  };
  // Default view: Claude's own messages in full, with the tool calls between them folded into one summary line.
  // --detail shows every tool call and the first line of its result.
  const detail = argv.includes('--detail');
  let acts = [];
  const flush = () => {
    if (!acts.length) return '';
    const groups = new Map();
    for (const c of acts) {
      const i = c.input || {}; const n = c.name || '';
      const [k, what] = n === 'Bash' ? ['command', i.description || short(i.command, 60)]
        : ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(n) ? ['edit', path.basename(i.file_path || i.notebook_path || '')]
        : n === 'Read' ? ['read', path.basename(i.file_path || '')]
        : n === 'Grep' || n === 'Glob' ? ['search', short(i.pattern, 40)]
        : n.startsWith('mcp__') ? ['relay', n.split('__').slice(2).join('__')]
        : n === 'TodoWrite' ? ['plan', '']
        : [n, ''];
      if (!groups.has(k)) groups.set(k, []); if (what) groups.get(k).push(short(what, 60));
    }
    acts = [];
    const label = { command: ['command', 'commands'], edit: ['edit', 'edits'], read: ['read', 'reads'], search: ['search', 'searches'], relay: ['relay call', 'relay calls'], plan: ['plan update', 'plan updates'] };
    return '  ⋯ ' + [...groups].map(([k, w]) => {
      const [one, many] = label[k] || [k, k];
      const uniq = [...new Set(w)]; const shown = uniq.slice(0, 3).join(', ') + (uniq.length > 3 ? `, +${uniq.length - 3}` : '');
      return `${w.length > 1 ? `${w.length} ${many}` : one}${shown ? `: ${shown}` : ''}`;
    }).join(' · ');
  };
  const story = (ev) => {
    if (ev.type === 'system' && ev.subtype === 'init') return render(ev);
    if (ev.type === 'assistant') {
      const out = [];
      for (const c of ev.message.content || []) {
        if (c.type === 'tool_use') { acts.push(c); if (acts.length >= 5) out.push(flush()); }
        else if (c.type === 'text' && c.text.trim()) { const f = flush(); if (f) out.push(f); out.push(`\n${c.text.trim()}`); }
      }
      return out.join('\n');
    }
    if (ev.type === 'result') return [flush(), render(ev)].filter(Boolean).join('\n');
    return '';
  };
  console.error(`Following the Claude engine on this machine (read-only${detail ? ', detailed' : '; --detail shows every tool call'}). Ctrl+C to stop.`);
  let cur = null; let off = 0;
  for (;;) {
    const metas = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^[0-9a-f-]{36}\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).sort((a, b) => (a.started_at < b.started_at ? 1 : -1)) : [];
    if (metas[0] && metas[0].id !== cur) { cur = metas[0].id; off = 0; console.log(`\n=== turn ${cur} (${metas[0].clientId}) started ${metas[0].started_at} ===`); }
    if (cur) {
      const f = path.join(dir, `${cur}.jsonl`);
      if (fs.existsSync(f) && fs.statSync(f).size > off) {
        // offsets are bytes: slicing the decoded string would drift past the end after any non-ASCII text (✓, —)
        const chunk = fs.readFileSync(f).subarray(off); const last = chunk.lastIndexOf(0x0a);
        if (last >= 0) { off += last + 1; for (const l of chunk.subarray(0, last + 1).toString('utf8').split('\n')) { if (!l.trim()) continue; try { const t = (detail ? render : story)(JSON.parse(l)); if (t) console.log(t); } catch {} } }
      }
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

async function main() {
  const cmd = pos[0];
  if (cmd === 'doctor') return doctor();
  if (cmd === 'watch') return watch();
  if (cmd === 'coord') return coord();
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
