'use strict';
// Loopback-only, synthetic in-memory preview. Never opens the board DB or starts runners.
const http = require('node:http');
const dashboardPage = require('../../src/dashboard-page');
const { createFixture } = require('./fixtures');
function createPreviewServer() {
  let fixture = createFixture(), requests = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const send = (status, data, type = 'application/json') => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(data) : data); };
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    let body; try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}; } catch { return send(400, { error: 'Invalid fixture JSON' }); }
    if (url.pathname === '/') {
      fixture = createFixture(url.searchParams.get('scene') || 'coordination'); requests = [];
      const html = dashboardPage();
      return send(200, url.searchParams.has('login') ? html : html.replace('<head>', '<head><meta name="relay-fixture" content="synthetic preview">'), 'text/html');
    }
    if (url.pathname === '/__fixture/state' && req.method === 'POST') { fixture.status = body; return send(200, { ok: true }); }
    if (url.pathname === '/__fixture/requests') return send(200, requests);
    if (url.pathname === '/v1/status') return send(200, fixture.status);
    if (url.pathname === '/v1/manifests') return send(200, { manifest: fixture.manifest, status: fixture.status.manifests[0]?.status });
    if (req.method === 'POST') {
      requests.push({ path: url.pathname, body });
      const s = fixture.status;
      if (url.pathname === '/v1/admin/pause') { if (body.scope === 'global') s.controls.global_pause = body.paused; else s.controls.agents[body.scope] = body.paused; }
      else if (/^\/v1\/admin\/approvals\/\d+$/.test(url.pathname)) { const a = s.approvals.find(a => a.id === Number(url.pathname.split('/').pop())); if (a.decision) return send(200, { ok: false, note: 'already decided or closed' }); a.decision = body.decision; }
      else if (url.pathname.endsWith('/resolve')) s.blockers = [];
      else if (url.pathname.endsWith('/stop')) { s.manifests[0].status = 'stopped'; s.manifests[0].stopped_at = new Date().toISOString(); }
      else if (url.pathname === '/v1/admin/interrupt') s.interrupts[body.role] = { requested_at: new Date().toISOString() };
      else if (url.pathname === '/v1/messages') s.owner_gates = [];
      else if (url.pathname === '/v1/admin/start-batch') {
        s.manifests.unshift({ batch_id: body.batch_id, revision: 1, status: 'active', registered_at: new Date().toISOString(), brief_title: body.brief.split('\n')[0] });
        return send(200, { ok: true, batch_id: body.batch_id, revision: 1 });
      } else return send(404, { error: 'No fixture handler for this action' });
      return send(200, { ok: true });
    }
    send(404, { error: 'Not found' });
  });
  return server;
}
if (require.main === module) {
  const i = process.argv.indexOf('--port'); const port = i >= 0 ? Number(process.argv[i + 1]) : 7461;
  createPreviewServer().listen(port, '127.0.0.1', () => console.log(`Fixture preview only: http://127.0.0.1:${port}`));
}
module.exports = { createPreviewServer };
