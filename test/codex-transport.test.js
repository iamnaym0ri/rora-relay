'use strict';
// Full-access opt-in, watch arguments, and the authenticated loopback WebSocket transport (without a real Codex).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const WebSocket = require('ws');
const { threadAccess, watchArgs, wsEndpoint, CodexClient } = require('../src/lib/codex');

test('full access is strictly opt-in per machine', () => {
  assert.deepStrictEqual(threadAccess({}), {});
  assert.deepStrictEqual(threadAccess({ codex_full_access: 'true' }), {});
  assert.deepStrictEqual(threadAccess({ codex_full_access: 1 }), {});
  assert.deepStrictEqual(threadAccess({ codex_full_access: true }), { approvalPolicy: 'never', sandbox: 'danger-full-access' });
});

test('watch attaches to the shared daemon, or to the runner-owned ws server by token env name only', () => {
  const head = ['-c', 'check_for_update_on_startup=false', 'resume', '--remote'];
  assert.deepStrictEqual(watchArgs({ transport: 'daemon', threadId: 't1' }), [...head, 'unix://', 't1']);
  const a = watchArgs({ transport: 'ws', url: 'ws://127.0.0.1:7319', threadId: 't1', tokenEnv: 'TOKEN_ENV' });
  assert.deepStrictEqual(a, [...head, 'ws://127.0.0.1:7319', '--remote-auth-token-env', 'TOKEN_ENV', 't1']);
  assert.ok(!a.some((x) => /^[0-9a-f]{64}$/.test(x)), 'the token itself is never an argument');
});

test('ws endpoint is loopback, and its token is created once with owner-only permissions', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-ws-'));
  try {
    const cfg = { _file: path.join(dir, 'config.json') };
    const a = wsEndpoint(cfg); const b = wsEndpoint(cfg);
    assert.strictEqual(a.url, 'ws://127.0.0.1:7319');
    assert.strictEqual(wsEndpoint(Object.assign({ codex_ws_port: 7420 }, cfg)).url, 'ws://127.0.0.1:7420');
    assert.match(a.token, /^[0-9a-f]{64}$/);
    assert.strictEqual(a.token, b.token);
    if (process.platform !== 'win32') assert.strictEqual(fs.statSync(a.tokenFile).mode & 0o077, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

function tokenServer(token) {
  const server = http.createServer();
  const wss = new WebSocket.Server({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (req.headers.authorization !== `Bearer ${token}`) { socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, (ws) => ws.on('message', (d) => {
      const o = JSON.parse(d);
      if (o.method === 'initialize') ws.send(JSON.stringify({ id: o.id, result: { userAgent: 'codex_cli_rs/0.162.1 (test)' } }));
    }));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, wss, port: server.address().port })));
}

test('ws client reuses a running server with the right token, and is refused without it', async () => {
  const token = 'a'.repeat(64);
  const { server, wss, port } = await tokenServer(token);
  try {
    const url = `ws://127.0.0.1:${port}`;
    const ok = new CodexClient(null, 'test', '1', { transport: 'ws', endpoint: { url, token, tokenFile: '/nonexistent' } });
    const init = await ok.connect();
    assert.strictEqual(ok.reused, true);
    assert.match(init.userAgent, /0\.162\.1/);
    ok.close();
    // Wrong token: the reuse attempt is refused, and starting a server fails fast here because the binary is missing.
    const bad = new CodexClient(null, 'test', '1', { transport: 'ws', bin: path.join(os.tmpdir(), 'no-such-codex-binary'), endpoint: { url, token: 'b'.repeat(64), tokenFile: '/nonexistent' } });
    await assert.rejects(bad.connect(), /could not start codex app-server/);
  } finally { wss.close(); server.close(); }
});
