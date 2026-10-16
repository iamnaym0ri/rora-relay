#!/usr/bin/env node
'use strict';
// Per-machine helper for the acceptance checks (manifests/acceptance). Run by that machine's setup agent with the
// machine's own relay checkout and config (~/rora-relay, ~/.config/rora-relay/config.json). Read-only, except that
// `arm-d3` posts one informational message to the board. It never starts, stops or restarts Codex or the runner.
//   node acceptance-host.js arm-d3          laptop: tell the server's driver that the restart watcher is ready
//   node acceptance-host.js wait-d3-ready   laptop: return once d3-hold is running and d3-queued is queued
//   node acceptance-host.js wait-d3-done    laptop: return once both D3 laptop tasks have finished
//   node acceptance-host.js evidence        any machine: executions, managed threads and their Codex turns, log lines
process.removeAllListeners('warning');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const RELAY = process.env.RORA_RELAY_DIR || path.join(os.homedir(), 'rora-relay');
const { loadConfig, BoardClient } = require(path.join(RELAY, 'src/lib/client'));
const { CodexClient, wsEndpoint, threadAccess } = require(path.join(RELAY, 'src/lib/codex'));
const ops = require(path.join(RELAY, 'src/ops'));

const cfg = loadConfig(process.env.RELAY_CONFIG);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (o) => console.log(JSON.stringify(o, null, 1));
function state(sql, ...a) {
  const d = new DatabaseSync(path.join(cfg.state_dir, 'runner.sqlite'), { readOnly: true });
  try { return d.prepare(sql).all(...a); } finally { d.close(); }
}
const execs = (prefix) => state("SELECT id, batch_id, task_id, state, attempt, attempt_id, thread_id, turn_id, started_at, ended_at, detail FROM executions WHERE batch_id LIKE ? ORDER BY created_at", `${prefix}%`);
const d3 = () => execs('ACCEPT-D3');

async function armD3() {
  if (cfg.role !== 'android') throw new Error('arm-d3 runs on the laptop (relay role android)');
  const m = await new BoardClient(cfg).manifest('ACCEPT-D3').catch(() => null);
  if (!m || m.status !== 'active') { out({ armed: false, reason: `ACCEPT-D3 is ${m ? m.status : 'not registered'}; ask the owner to register it, then run arm-d3 again` }); process.exit(1); }
  const r = await ops.postMessage(cfg, { batch_id: 'ACCEPT-D3', manifest_rev: 1, type: 'informational', recipients: ['server'], dedup_key: 'd3-restart-watcher-armed',
    body: `android restart watcher armed on ${os.hostname()}: it restarts this runner once while d3-hold runs and d3-queued waits.` });
  out({ armed: r.status === 'published', result: r });
  process.exit(r.status === 'published' ? 0 : 1);
}

async function waitD3(done, minutes) {
  const end = Date.now() + minutes * 60e3;
  for (;;) {
    const r = d3(); const h = r.find((x) => x.task_id === 'd3-hold'); const q = r.find((x) => x.task_id === 'd3-queued');
    const fin = (x) => x && ['completed', 'blocked', 'stopped', 'superseded'].includes(x.state);
    const ok = done ? fin(h) && fin(q) : h && h.state === 'running' && h.turn_id && q && q.state === 'scheduled';
    if (ok) return out({ [done ? 'done' : 'ready']: true, at: new Date().toISOString(), executions: r });
    if (Date.now() > end) { out({ [done ? 'done' : 'ready']: false, at: new Date().toISOString(), executions: r }); process.exit(1); }
    await sleep(2000);
  }
}

// Connect read-only to the Codex app-server the runner uses; never start one.
async function codexClient() {
  const transport = cfg.codex_transport || (process.platform === 'win32' ? 'stdio' : 'daemon');
  if (transport === 'ws') {
    const ep = wsEndpoint(cfg); const c = new CodexClient(null, 'rora-relay-acceptance-evidence', '1.0.0');
    await c._open(ep.url, { headers: { authorization: `Bearer ${ep.token}` } });
    return { c, transport, where: ep.url };
  }
  if (transport === 'daemon') {
    const info = JSON.parse(execFileSync(cfg.codex_bin || 'codex', ['app-server', 'daemon', 'version'], { encoding: 'utf8', timeout: 60000 }).trim().split('\n').pop());
    if (info.status !== 'running') throw new Error(`Codex daemon is ${info.status}; not starting it`);
    const c = new CodexClient(info.socketPath, 'rora-relay-acceptance-evidence', '1.0.0'); await c.connect();
    return { c, transport, where: `daemon ${info.appServerVersion || info.cliVersion}` };
  }
  throw new Error('stdio transport: no other client can read the runner-owned app-server');
}

function logFile() {
  const c = [path.join(cfg.state_dir, 'runner.log'), path.join(os.homedir(), 'Library/Logs/rora-relay-runner.log')];
  return c.find((f) => fs.existsSync(f));
}

async function evidence() {
  const prefix = process.argv[3] || 'ACCEPT-';
  const ex = execs(prefix);
  const sessions = state('SELECT batch_id, thread_id, created_at FROM sessions WHERE batch_id LIKE ? ORDER BY created_at', `${prefix}%`);
  const report = { host: os.hostname(), role: cfg.role, relay_head: null, transport: cfg.codex_transport || null, full_access: cfg.codex_full_access === true, executions: ex, threads: [] };
  try { report.relay_head = execFileSync('git', ['-C', RELAY, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch {}
  let cc = null;
  try { cc = await codexClient(); report.codex = cc.where; } catch (e) { report.codex = `not read: ${e.message}`; }
  for (const s of sessions) {
    const t = { batch: s.batch_id, thread: s.thread_id };
    if (cc) {
      try {
        let turns;
        try { turns = await cc.c.listTurns(s.thread_id, 50); } catch (e) {
          // The app-server lists turns only for loaded threads; load it exactly as the runner does (same access settings).
          if (!/not loaded/i.test(e.message)) throw e;
          await cc.c.resumeThread(s.thread_id, threadAccess(cfg)); turns = await cc.c.listTurns(s.thread_id, 50); t.loaded_for_reading = true;
        }
        t.turns = turns.map((x) => ({ id: x.id, status: x.status, client_ids: (x.items || []).filter((i) => i.type === 'userMessage').map((i) => i.clientId),
          commands: (x.items || []).filter((i) => i.type === 'commandExecution').length,
          tools: (x.items || []).filter((i) => i.type === 'mcpToolCall').map((i) => `${i.tool}:${i.status}`) }));
        const mine = ex.filter((e) => e.batch_id === s.batch_id);
        t.one_turn_per_execution = t.turns.length === mine.length && mine.every((e) => t.turns.filter((x) => x.client_ids.includes(e.attempt_id)).length === 1);
      } catch (e) { t.turns = `not read: ${e.message}`; }
    }
    report.threads.push(t);
  }
  if (cc) cc.c.close();
  const lf = logFile();
  if (lf && sessions.length) {
    const since = Date.parse(sessions[0].created_at) - 10 * 60e3;
    report.log = fs.readFileSync(lf, 'utf8').split(/\r?\n/).filter((l) => { const ts = Date.parse(l.slice(0, 24)); return ts >= since && /\[runner\]/.test(l); }).slice(-80);
  } else report.log = lf ? [] : 'runner log file not found (Linux: journalctl --user -u rora-relay-runner)';
  out(report);
}

const cmd = process.argv[2];
const run = { 'arm-d3': armD3, 'wait-d3-ready': () => waitD3(false, 90), 'wait-d3-done': () => waitD3(true, 25), evidence }[cmd];
if (!run) { console.log('usage: node acceptance-host.js arm-d3 | wait-d3-ready | wait-d3-done | evidence [batch-prefix]'); process.exit(2); }
run().then(() => process.exit(0)).catch((e) => { console.log(JSON.stringify({ error: e.message })); process.exit(1); });
