'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { esc, safeURL, runnerView, filterMessages, gateRequest } = require('../src/dashboard-model');
const { createFixture, COMMIT_B } = require('./ui/fixtures');
const { validateMessage } = require('../src/lib/contract');
const { openDb, createBoard } = require('../src/board');

test('an absent participant is unknown, not completed or working', () => {
  const { status } = createFixture('empty'); const v = runnerView(status, 'imac');
  assert.equal(v.work, 'Not registered'); assert.equal(v.freshness, 'unavailable');
  assert.equal(v.pause, 'Pause effectiveness unknown'); assert.equal(v.state.queue_length, undefined);
});
test('fresh idle contact does not imply working, or hide a runner error', () => {
  const { status } = createFixture('idle'); status.runners[0].state.last_error = 'fetch failed';
  const v = runnerView(status, 'server'); assert.equal(v.work, 'Idle'); assert.equal(v.freshness, 'fresh');
  assert.equal(v.state.last_error, 'fetch failed'); assert.equal(v.pause, 'Pause off');
});
test('an inbox contact without a heartbeat does not invent execution or pause state', () => {
  const { status } = createFixture('idle'); status.runners[0].state = {};
  const v = runnerView(status, 'server'); assert.equal(v.work, 'Work state unavailable'); assert.equal(v.pause, 'Pause effectiveness unknown');
});
test('pause requested, draining, effective, and stale connection remain independent', () => {
  const { status } = createFixture('pause');
  assert.equal(runnerView(status, 'server').pause, 'Stopping at a safe boundary');
  assert.equal(runnerView(status, 'server').work, 'Working');
  assert.equal(runnerView(status, 'android').pause, 'Paused · idle');
  assert.equal(runnerView(status, 'imac').freshness, 'stale');
  assert.equal(runnerView(status, 'imac').work, 'Last reported idle');
  assert.equal(runnerView(status, 'imac').pause, 'Pause requested · awaiting runner');
});
test('waiting detail keeps the supplied dependency and participant verbatim', () => {
  const { status } = createFixture(); const v = runnerView(status, 'imac', status.manifests[0]);
  assert.equal(v.work, 'Idle'); assert.match(v.waiting[0].detail, /combined-source from server/);
});
test('participant filter includes addressed recipients and respects batch revision, type, and task', () => {
  const { status } = createFixture(); const batch = status.manifests[0];
  const found = filterMessages([...status.messages, { ...status.messages[0], manifest_rev: 2 }], batch, { participant: 'server', type: 'review-pass', task: 'client-refinement' });
  assert.equal(found.length, 1); assert.equal(found[0].sender, 'imac'); assert.equal(found[0].source.commit, COMMIT_B);
  const all = filterMessages(status.messages, batch, {}); assert.equal(all[0].seq, 1); assert.equal(all.at(-1).seq, 7);
});
test('text/attribute escaping and safe links reject executable or credential-bearing destinations', () => {
  assert.equal(esc('<img src=x onerror="alert(1)"> & \'x\''), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;x&#39;');
  for (const url of ['javascript:alert(1)', 'data:text/html,hello', 'file:///tmp/evidence', 'https://user:password@example.invalid/']) assert.equal(safeURL(url), null);
  assert.equal(safeURL('https://example.invalid/evidence'), 'https://example.invalid/evidence');
});
test('Backend live is the same exact-source request, never a deployment operation', () => {
  const { status } = createFixture('gate'); const g = status.owner_gates[0];
  const request = gateRequest(g, '00000000-0000-4000-8000-000000000001');
  assert.equal(validateMessage(request).ok, true); assert.equal(request.source.commit, g.commit);
  assert.deepEqual(request.recipients, ['android', 'imac']); assert.equal(request.type, 'request');
  assert.equal(request.dedup_key, `gate:${g.satisfies}:${g.commit}`); assert.equal(request.satisfies, 'backend-live');
  assert.equal(request.sender, undefined);
});
test('the unchanged status contract and bundled page work without new static routes', async () => {
  const db = openDb(':memory:'); const board = createBoard({ db }); const snapshot = board.statusSnapshot();
  assert.deepEqual(snapshot.messages, []); assert.deepEqual(snapshot.runners, []);
  const response = { writeHead(code, headers) { this.code = code; this.headers = headers; }, end(value) { this.value = value; } };
  await board.handle({ method: 'GET', url: '/', headers: {} }, response);
  assert.equal(response.code, 200); assert.match(response.value, /id="feed-scroll"/);
  assert.match(response.value, /window.RelayModel/); assert.doesNotMatch(response.value, /<!-- relay:/);
  assert.doesNotMatch(response.value, /<meta name="relay-fixture"/);
  await board.handle({ method: 'GET', url: '/v1/status', headers: {} }, response);
  assert.equal(response.code, 401); db.close();
});
