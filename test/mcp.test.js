'use strict';
// MCP adapter check: initialize, tools/list, post_message durability + retry identity, check_go denial while paused.
process.removeAllListeners('warning');
const test = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-mcp-')); const PORT = 7900 + Math.floor(Math.random() * 90);
const ROOT = path.resolve(__dirname, '..'); const node = process.execPath; const DB = path.join(T, 'b.sqlite');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let board; const tok = {};
test.before(async () => {
  for (const r of ['android', 'admin']) { execFileSync(node, ['src/board.js', 'enroll', r, '--db', DB, '--out', path.join(T, r)], { cwd: ROOT }); tok[r] = fs.readFileSync(path.join(T, r), 'utf8').trim(); }
  board = spawn(node, ['src/board.js', 'serve', '--bind', '127.0.0.1', '--allow-loopback', '--port', String(PORT), '--db', DB], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/healthz`)).ok) break; } catch {} await sleep(150); }
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifests/smoke-test.json'), 'utf8'));
  await fetch(`http://127.0.0.1:${PORT}/v1/admin/manifest`, { method: 'POST', headers: { authorization: `Bearer ${tok.admin}` }, body: JSON.stringify(m) });
  fs.writeFileSync(path.join(T, 'token'), tok.android + '\n', { mode: 0o600 });
  fs.writeFileSync(path.join(T, 'config.json'), JSON.stringify({ board_url: `http://127.0.0.1:${PORT}`, role: 'android', token_file: path.join(T, 'token'), state_dir: path.join(T, 'state') }));
});
test.after(() => board && board.kill());
function mcp(calls) {
  return new Promise((resolve) => {
    const p = spawn(node, ['src/mcp.js'], { cwd: ROOT, env: Object.assign({}, process.env, { RELAY_CONFIG: path.join(T, 'config.json') }) });
    let buf = ''; const out = [];
    p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { out.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } if (out.length >= calls.length) { p.kill(); resolve(out); } });
    for (const c of calls) p.stdin.write(JSON.stringify(Object.assign({ jsonrpc: '2.0' }, c)) + '\n');
  });
}
const post = { type: 'source-ready', recipients: ['imac'], satisfies: 'fixture-source', batch_id: 'SMOKE-1', manifest_rev: 1, task_id: 'publish-fixture',
  source: { repo: 'github.com/o/rora-relay', commit: 'd'.repeat(40), ref: 'smoke/x' }, evidence: ['sha256(fixtures/smoke.txt)=' + 'e'.repeat(64)], body: 'fixture ready', dedup_key: 'mcp-test-1' };
test('initialize + tools/list exposes the four required tools (+ check_go, update_pinboard)', async () => {
  const [init, list] = await mcp([{ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, { id: 2, method: 'tools/list' }]);
  assert.strictEqual(init.result.serverInfo.name, 'rora_relay');
  assert.deepStrictEqual(list.result.tools.map((t) => t.name).sort(), ['acknowledge_message', 'check_go', 'post_message', 'read_inbox', 'set_task_status', 'update_pinboard']);
});
test('post_message publishes, and a retry reuses the same message id', async () => {
  const [a, b] = await mcp([{ id: 1, method: 'tools/call', params: { name: 'post_message', arguments: post } }, { id: 2, method: 'tools/call', params: { name: 'post_message', arguments: post } }]);
  const ra = a.result.structuredContent, rb = b.result.structuredContent;
  assert.strictEqual(ra.status, 'published'); assert.strictEqual(rb.status, 'published'); assert.strictEqual(ra.id, rb.id);
  const spooled = fs.readdirSync(path.join(T, 'state', 'outbox')); assert.strictEqual(spooled.length, 1);
});
test('check_go denies production and requires an execution id', async () => {
  const [a, b] = await mcp([{ id: 1, method: 'tools/call', params: { name: 'check_go', arguments: { action: 'deploy-production', execution_id: 'x' } } }, { id: 2, method: 'tools/call', params: { name: 'check_go', arguments: { action: 'android-install', execution_id: 'unknown' } } }]);
  assert.strictEqual(a.result.structuredContent.go, false); assert.strictEqual(b.result.structuredContent.go, false);
});
test('post while board is unreachable is queued durably, not lost', async () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(T, 'config.json'))); cfg.board_url = 'http://127.0.0.1:1'; fs.writeFileSync(path.join(T, 'config.json'), JSON.stringify(cfg));
  const [a] = await mcp([{ id: 1, method: 'tools/call', params: { name: 'post_message', arguments: Object.assign({}, post, { dedup_key: 'mcp-test-offline' }) } }]);
  assert.strictEqual(a.result.structuredContent.status, 'queued');
  const pending = fs.readdirSync(path.join(T, 'state', 'outbox')).map((f) => JSON.parse(fs.readFileSync(path.join(T, 'state', 'outbox', f)))).filter((r) => r.state === 'pending');
  assert.strictEqual(pending.length, 1);
});
test('a running MCP process follows a config change (board moved) without a restart', async () => {
  const cfgFile = path.join(T, 'config.json'); const good = JSON.parse(fs.readFileSync(cfgFile));
  good.board_url = `http://127.0.0.1:${PORT}`; fs.writeFileSync(cfgFile, JSON.stringify(good));
  const p = spawn(node, ['src/mcp.js'], { cwd: ROOT, env: Object.assign({}, process.env, { RELAY_CONFIG: cfgFile }) });
  let buf = ''; const waiters = [];
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const o = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waiters.shift()(o); } });
  const call = (id, args) => new Promise((r) => { waiters.push(r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'post_message', arguments: args } }) + '\n'); });
  try {
    fs.writeFileSync(cfgFile, JSON.stringify(Object.assign({}, good, { board_url: 'http://127.0.0.1:1' }))); // old address, now dead
    const a = await call(1, Object.assign({}, post, { dedup_key: 'mcp-move-1' }));
    assert.strictEqual(a.result.structuredContent.status, 'queued');
    fs.writeFileSync(cfgFile, JSON.stringify(good)); // repointed while the process keeps running
    const b = await call(2, Object.assign({}, post, { dedup_key: 'mcp-move-2' }));
    assert.strictEqual(b.result.structuredContent.status, 'published');
  } finally { p.kill(); }
});
