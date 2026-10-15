'use strict';
const { test, expect } = require('@playwright/test');
const { createFixture, COMMIT_A, COMMIT_B, COMBINED, id } = require('./fixtures');
const path = require('node:path');
const evidence = name => path.resolve(__dirname, '../../docs/evidence/ui-refinement', name);
async function open(page, scene = 'coordination') {
  await page.clock.install();
  await page.goto('/?scene=' + scene);
  await expect(page.locator('#participants .participant')).toHaveCount(3);
  await expect(page.locator('#fixture-banner')).toBeVisible();
}
async function poll(page) {
  const response = page.waitForResponse(r => r.url().endsWith('/v1/status'));
  await page.clock.fastForward(10000); await response;
  // Allow the keyed render and optional next-frame follow to complete.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
}
async function setStatus(request, status) { await request.post('/__fixture/state', { data: status }); }
async function requests(request) { return (await request.get('/__fixture/requests')).json(); }

test('empty, missing, and connected idle participants remain truthful', async ({ page }) => {
  await open(page, 'empty');
  await expect(page.locator('#batch-title')).toHaveText('No batch started');
  await expect(page.locator('[data-key="imac"]')).toContainText('Not registered');
  await expect(page.locator('[data-key="imac"]')).toContainText('Pause effectiveness unknown');
  await expect(page.locator('#owner-cards')).toContainText('No action needed');
  await page.screenshot({ path: evidence('empty-desktop.png') });
  await page.goto('/?scene=idle');
  await expect(page.locator('.work-state')).toHaveText(['Idle', 'Idle', 'Idle']);
  await expect(page.locator('.connection.fresh')).toHaveCount(3);
  await page.screenshot({ path: evidence('idle-desktop.png') });
});

test('coordination, exact revisions, filters, reply links, and safe evidence', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await open(page);
  await expect(page.locator('#message-count')).toHaveText('7');
  await expect(page.locator('[data-key="imac"] .wait-reason')).toContainText('combined-source from server');
  await page.screenshot({ path: evidence('coordination-desktop.png') });
  await page.locator('#type-filter').selectOption('changes-required');
  await expect(page.locator('#feed-list .post')).toHaveCount(1);
  const changed = page.locator('#feed-list .post');
  await changed.locator('summary').first().click();
  await expect(changed).toContainText(COMMIT_A);
  await changed.getByRole('button', { name: 'Inspect linked message' }).click();
  await expect(page.locator('#context')).toContainText('Shared navigation changes');
  await page.keyboard.press('Escape');
  await page.locator('#type-filter').selectOption('review-pass');
  await page.locator('#participant-filter').selectOption('server');
  await expect(page.locator('#feed-list .post')).toHaveCount(1);
  await page.locator('#feed-list .post summary').first().click();
  await expect(page.locator('#feed-list')).toContainText(COMMIT_B);
  await expect(page.locator('#feed-list')).toContainText('context · processed');
  await page.locator('#feed-list [data-task]').click();
  await expect(page.locator('#task-filter')).toContainText('client-refinement');
  expect(errors).toEqual([]);
});

test('a very long approval stays complete, escaped and actionable with once-only dispatch', async ({ page, request }) => {
  await open(page, 'attention');
  const data = createFixture('attention');
  data.status.approvals[0].summary.command += ' <img src=x onerror="window.injected=true">';
  await setStatus(request, data.status); await poll(page);
  await expect(page.getByLabel('Exact approval command')).toHaveText(data.status.approvals[0].summary.command);
  expect(await page.evaluate(() => Boolean(window.injected))).toBe(false);
  expect(await page.locator('#owner-cards img').count()).toBe(0);
  await page.screenshot({ path: evidence('long-approval-desktop.png') });
  let release; const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/v1/admin/approvals/1', async route => { await hold; await route.continue(); });
  page.on('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Approve once', exact: true }).click();
  await expect(page.locator('[data-path="/v1/admin/approvals/1"]')).toHaveCount(3);
  for (const b of await page.locator('[data-path="/v1/admin/approvals/1"]').all()) await expect(b).toBeDisabled();
  await poll(page); // An update must not re-enable or redispatch the decision.
  await page.locator('[data-path="/v1/admin/approvals/1"]').first().evaluate(b => b.click());
  release();
  await expect(page.locator('#owner-cards')).toContainText('Decision: accept');
  expect((await requests(request)).filter(r => r.path.includes('/approvals/'))).toEqual([{ path: '/v1/admin/approvals/1', body: { decision: 'accept' } }]);
  await expect(page.locator('#owner-count')).toHaveText('1');
});

for (const [label, decision] of [['Decline', 'decline'], ['Decline + stop turn', 'cancel']]) {
  test(`approval ${decision} retains exact decision and confirmation behavior`, async ({ page, request }) => {
    await open(page); let confirmations = 0;
    page.on('dialog', dialog => { confirmations++; dialog.accept(); });
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('#owner-cards')).toContainText(`Decision: ${decision}`);
    expect((await requests(request))[0].body).toEqual({ decision });
    expect(confirmations).toBe(decision === 'cancel' ? 1 : 0);
  });
}

test('pause/resume, interrupt, blocker resolve, stop and Backend live use original endpoints', async ({ page, request }) => {
  await open(page, 'attention'); page.on('dialog', d => d.accept());
  await page.locator('#header-controls [data-action="pause:global"]').click();
  await expect(page.locator('#header-controls [data-action="pause:global"]')).toHaveText('Resume all');
  await page.locator('#header-controls [data-action="pause:global"]').click();
  await expect(page.locator('#header-controls [data-action="pause:global"]')).toContainText('Pause all');
  await page.locator('[data-action="pause:android"]').click();
  await expect(page.locator('[data-action="pause:android"]')).toHaveText('Resume');
  await page.locator('[data-action="pause:android"]').click();
  await expect(page.locator('[data-action="pause:android"]')).toHaveText('Pause');
  await page.getByRole('button', { name: 'Inspect Server', exact: true }).click();
  await page.getByRole('button', { name: 'Interrupt turn', exact: true }).click();
  await expect(page.locator('#context')).toContainText('Interrupt requested'); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Mark resolved' }).click();
  await expect(page.locator('#owner-count')).toHaveText('1');
  await page.getByRole('button', { name: 'Batch details' }).click();
  await expect(page.locator('#context')).toContainText('Android: implement');
  await page.getByRole('button', { name: 'Stop batch', exact: true }).click();
  await expect(page.locator('#batch-state')).toContainText('stopped'); await page.keyboard.press('Escape');
  const sent = await requests(request);
  expect(sent.map(r => r.path)).toEqual(['/v1/admin/pause', '/v1/admin/pause', '/v1/admin/pause', '/v1/admin/pause', '/v1/admin/interrupt', '/v1/admin/blockers/1/resolve', '/v1/admin/batch/UI-preview/stop']);
  expect(sent.slice(0, 5).map(r => r.body)).toEqual([{ scope: 'global', paused: true }, { scope: 'global', paused: false }, { scope: 'android', paused: true }, { scope: 'android', paused: false }, { role: 'server' }]);
  await page.goto('/?scene=gate');
  await page.getByRole('button', { name: 'Confirm Backend live' }).click();
  await expect(page.locator('#owner-count')).toHaveText('0');
  const [gate] = await requests(request); expect(gate.path).toBe('/v1/messages');
  expect(gate.body.source.commit).toBe(COMBINED); expect(gate.body.recipients).toEqual(['android', 'imac']);
  expect(gate.body.satisfies).toBe('backend-live'); expect(gate.body.dedup_key).toBe(`gate:backend-live:${COMBINED}`);
  expect(gate.body.type).toBe('request');
});

test('errors never imply success and retrying status retains the last known board', async ({ page }) => {
  await open(page);
  await page.route('**/v1/admin/pause', route => route.fulfill({ status: 409, json: { error: 'Fixture pause rejected' } }));
  await page.locator('#header-controls [data-action="pause:global"]').click();
  await expect(page.locator('#toast')).toHaveText('Fixture pause rejected');
  await expect(page.locator('#header-controls [data-action="pause:global"]')).toContainText('Pause all');
  await page.route('**/v1/status', route => route.fulfill({ status: 503, json: { error: 'Fixture connection unavailable' } }));
  await poll(page);
  await expect(page.locator('#connection-notice')).toContainText('Showing last received data');
  await expect(page.locator('#connection-notice')).toContainText('Fixture connection unavailable');
  await expect(page.locator('#feed-list .post')).toHaveCount(7);
  await page.clock.fastForward(130000);
  await expect(page.locator('[data-key="server"] .work-state')).toContainText('Last reported: Working');
  await page.unroute('**/v1/status'); await page.getByRole('button', { name: 'Retry now' }).click();
  await expect(page.locator('#connection-notice')).toBeHidden();
});

test('stale contact, runner error, draining and effective pause render independently', async ({ page }) => {
  await open(page, 'pause');
  await expect(page.locator('[data-key="server"]')).toContainText('fetch failed');
  await expect(page.locator('[data-key="server"]')).toContainText('Connected');
  await expect(page.locator('[data-key="server"]')).toContainText('Stopping at a safe boundary');
  await expect(page.locator('[data-key="android"]')).toContainText('Paused · idle');
  await expect(page.locator('[data-key="imac"]')).toContainText('Stale');
  await expect(page.locator('[data-key="imac"]')).toContainText('Pause requested · awaiting runner');
  await page.screenshot({ path: evidence('pause-and-error-desktop.png') });
});

test('build and install receipts retain full artifact hashes and completion stays distinct', async ({ page }) => {
  await open(page, 'completed');
  await expect(page.locator('#batch-state')).toContainText('Complete');
  await expect(page.locator('#feed-list')).toContainText('Batch complete · scheduling stopped');
  await page.locator('#type-filter').selectOption('installed');
  await expect(page.locator('#feed-list .post')).toHaveCount(2);
  await page.locator('#feed-list .post summary').first().click();
  await expect(page.locator('#feed-list')).toContainText('d'.repeat(64));
  await expect(page.locator('#feed-list')).toContainText(COMBINED);
  await expect(page.locator('#feed-list a[href^="receipt:"]')).toHaveCount(0);
  await page.screenshot({ path: evidence('installed-desktop.png') });
});

test('polling retains older posts, scroll, selection, open details, focus, filters and a batch draft', async ({ page, request }) => {
  await open(page, 'long');
  const data = createFixture('long').status;
  await page.locator('#feed-scroll').evaluate(el => { el.scrollTop = 100; });
  const first = page.locator('#feed-list .post').first();
  await first.locator('summary').first().click();
  await first.locator('summary').first().focus();
  const before = await page.locator('#feed-scroll').evaluate(el => el.scrollTop);
  await first.locator('.message-body').evaluate(el => { const r = document.createRange(); r.selectNodeContents(el); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); window.originalBody = el; });
  const selection = await page.evaluate(() => window.getSelection().toString());
  const added = { ...data.messages[0], id: id(201), seq: 201, body: 'New fixture activity', created_at: new Date().toISOString() };
  data.messages = [added, ...data.messages.slice(0, 199)]; // Oldest post is no longer in the snapshot.
  await setStatus(request, data); await poll(page);
  expect(await page.locator('#feed-scroll').evaluate(el => el.scrollTop)).toBeCloseTo(before, 0);
  expect(await page.evaluate(() => window.getSelection().toString())).toBe(selection);
  expect(await page.evaluate(() => window.originalBody.isConnected)).toBe(true);
  await expect(first.locator('details').first()).toHaveAttribute('open', '');
  await expect(first.locator('summary').first()).toBeFocused();
  await expect(page.locator('#new-activity')).toContainText('1 new event');
  await page.evaluate(() => window.getSelection().removeAllRanges());
  await page.getByRole('button', { name: 'New batch', exact: false }).click();
  await page.getByLabel('Batch ID', { exact: true }).fill('UI-draft');
  await page.getByLabel('Approved brief', { exact: true }).fill('Keep this unfinished approved brief exactly as typed.');
  await page.locator('#batch-brief').evaluate(el => el.setSelectionRange(5, 12));
  await poll(page);
  await expect(page.locator('#batch-brief')).toBeFocused();
  expect(await page.locator('#batch-brief').evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([5, 12]);
  await page.screenshot({ path: evidence('draft-desktop.png') });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'New batch', exact: false }).click();
  await expect(page.locator('#batch-brief')).toHaveValue('Keep this unfinished approved brief exactly as typed.');
  await page.keyboard.press('Escape');
  await page.locator('#new-activity').click();
  const last = { ...added, id: id(202), seq: 202, body: 'Followed fixture activity' }; data.messages.unshift(last);
  await setStatus(request, data); await poll(page);
  expect(await page.locator('#feed-scroll').evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(3);
  await page.locator('#participant-filter').selectOption('imac'); await poll(page);
  await expect(page.locator('#participant-filter')).toHaveValue('imac');
  expect((await requests(request)).length).toBe(0);
});

test('batch creation validates, keeps failed drafts and sends once only after confirmation', async ({ page, request }) => {
  await open(page, 'empty'); await page.getByRole('button', { name: 'New batch', exact: false }).click();
  await page.getByLabel('Batch ID', { exact: true }).fill('invalid id');
  await page.getByLabel('Approved brief', { exact: true }).fill('An approved fixture brief with enough detail.');
  await page.getByRole('button', { name: 'Post brief & start all three' }).click();
  await expect(page.locator('#batch-error')).toContainText('valid batch ID');
  expect((await requests(request)).length).toBe(0);
  await page.locator('#batch-id').fill('UI-new');
  page.once('dialog', d => d.dismiss()); await page.locator('#start-batch').click();
  expect((await requests(request)).length).toBe(0);
  await page.route('**/v1/admin/start-batch', route => route.fulfill({ status: 409, json: { error: 'Fixture batch already exists' } }));
  page.on('dialog', d => d.accept()); await page.locator('#start-batch').click();
  await expect(page.locator('#batch-error')).toHaveText('Fixture batch already exists');
  await expect(page.locator('#batch-brief')).toHaveValue('An approved fixture brief with enough detail.');
  await page.unroute('**/v1/admin/start-batch'); await page.locator('#start-batch').click();
  await expect(page.locator('#composer')).not.toBeVisible();
  await expect(page.locator('#batch-title')).toHaveText('UI-new');
  expect((await requests(request))).toEqual([{ path: '/v1/admin/start-batch', body: { batch_id: 'UI-new', brief: 'An approved fixture brief with enough detail.' } }]);
});

test('mobile drawers, keyboard focus, reduced motion and width remain usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: evidence('coordination-mobile.png') });
  await page.locator('.feed-panel').evaluate(el => el.scrollIntoView({block: 'start'}));
  await page.screenshot({ path: evidence('feed-mobile.png') });
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole('button', { name: 'Open owner attention, 1 actions needed' }).click();
  await expect(page.locator('#attention-dialog')).toBeVisible();
  await page.screenshot({ path: evidence('attention-mobile.png') });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open owner attention, 1 actions needed' })).toBeFocused();
  await page.getByRole('button', { name: 'Open batch navigation' }).click();
  await page.locator('#navigation-dialog [data-batch="UI-history/1"]').click();
  await expect(page.locator('#batch-title')).toHaveText('UI-history');
  await page.getByRole('button', { name: 'New batch', exact: false }).click();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.closest('dialog')?.id)).toBe('composer');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New batch', exact: false })).toBeFocused();
  expect(await page.locator('[data-ui="compose"]').evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('auth still uses session storage and bearer headers, and 401 locks the view', async ({ page }) => {
  await page.goto('/?login'); await expect(page.locator('#login')).toBeVisible();
  let auth;
  await page.route('**/v1/status', route => { auth = route.request().headers().authorization; return route.fulfill({ status: 401, json: { error: 'unauthorized' } }); });
  // This is deliberately invalid placeholder text, not a relay credential.
  await page.getByLabel('Admin token').fill('invalid-fixture-value'); await page.getByRole('button', { name: 'Open Relay' }).click();
  await expect(page.locator('#login-error')).toContainText('Session unavailable');
  expect(auth).toBe('Bearer invalid-fixture-value');
  expect(await page.evaluate(() => sessionStorage.getItem('rr_admin'))).toBeNull();
  expect(page.url()).not.toContain('invalid-fixture-value');
  await expect(page.locator('#app')).toBeHidden();
});

test('long message expansion and evidence stay inert, with full-copy fallback on private HTTP', async ({ page, request }) => {
  await open(page);
  const data = createFixture().status;
  const target = data.messages.find(m => m.id === id(5));
  target.body = 'An exact long handoff. '.repeat(100) + '<script>window.injected=true</script>';
  target.evidence = ['javascript:window.injected=true', { text: '<img src=x onerror="window.injected=true">' }, 'https://example.invalid/check'];
  await setStatus(request, data); await poll(page);
  await page.locator('#type-filter').selectOption('source-ready');
  const post = page.locator('[id="message-' + id(5) + '"]');
  await post.getByText('Read complete message', { exact: false }).click();
  await expect(post.locator('.message-body').last()).toHaveText(target.body);
  await post.locator('details[data-key^="evidence:"] > summary').click();
  await expect(post.locator('img, script, a[href^="javascript:"]')).toHaveCount(0);
  expect(await page.evaluate(() => Boolean(window.injected))).toBe(false);
  const external = post.locator('a[href="https://example.invalid/check"]');
  await expect(external).toHaveAttribute('rel', 'noopener noreferrer');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.execCommand = command => { window.copied = document.activeElement.value; return command === 'copy'; };
  });
  await post.getByRole('button', { name: 'Copy full hash', exact: true }).click();
  expect(await page.evaluate(() => window.copied)).toBe(COMMIT_B);
  await expect(post.getByRole('button', { name: 'Copy full hash', exact: true })).toBeFocused();
});

test('mobile reading keeps position and exposes new activity without jumping', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await open(page, 'long');
  await page.locator('.feed-panel').evaluate(el => el.scrollIntoView({ block: 'start' }));
  const top = await page.evaluate(() => scrollY);
  const data = createFixture('long').status;
  data.messages.unshift({ ...data.messages[0], id: id(201), seq: 201, body: 'New mobile fixture activity', created_at: new Date().toISOString() });
  await setStatus(request, data); await poll(page);
  expect(await page.evaluate(() => scrollY)).toBeCloseTo(top, 0);
  await expect(page.locator('#new-activity')).toBeInViewport();
  await expect(page.locator('#mobile-count')).toBeInViewport();
  await expect(page.locator('#mobile-pause')).toBeInViewport();
  await expect(page.locator('#fixture-banner')).toBeInViewport();
  await page.screenshot({ path: evidence('new-activity-mobile.png') });
  await page.locator('#new-activity').click();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - scrollY - innerHeight)).toBeLessThan(3);
});

test('failed dialog actions are visible inside the modal and long commands support keyboard scrolling', async ({ page }) => {
  await open(page, 'attention');
  const command = page.getByLabel('Exact approval command'); await command.focus(); await page.keyboard.press('End');
  await expect.poll(() => command.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Inspect Server', exact: true }).click();
  await page.route('**/v1/admin/interrupt', route => route.fulfill({ status: 409, json: { error: 'Fixture interrupt rejected' } }));
  page.on('dialog', d => d.accept()); await page.getByRole('button', { name: 'Interrupt turn', exact: true }).click();
  await expect(page.locator('#context .dialog-feedback')).toHaveText('Fixture interrupt rejected');
  await expect(page.locator('#context .dialog-feedback')).toBeVisible();
});

test('a retained batch keeps selection and labels its last-received state outside the API window', async ({ page, request }) => {
  await open(page);
  const data = createFixture().status; data.manifests = []; data.messages = []; data.deliveries = [];
  await setStatus(request, data); await poll(page);
  await expect(page.locator('#batch-title')).toHaveText('UI-preview');
  await expect(page.locator('#batch-state')).toHaveText('active · last received');
  await expect(page.locator('#batch-nav [aria-current="true"]')).toContainText('last received');
  await expect(page.locator('#feed-list .post')).toHaveCount(7);
  await page.locator('#feed-list .post').first().locator('summary').first().click();
  await expect(page.locator('#feed-list .post').first()).toContainText('addressed · processed');
});

test('an acknowledged command stays disabled when its follow-up refresh fails', async ({ page, request }) => {
  await open(page);
  await page.route('**/v1/status', route => route.fulfill({ status: 503, json: { error: 'Fixture follow-up unavailable' } }));
  const pause = page.locator('#header-controls [data-action="pause:global"]');
  await pause.click();
  await expect(pause).toHaveText('Confirmed · refreshing…');
  await expect(pause).toBeDisabled();
  await poll(page);
  expect((await requests(request)).filter(r => r.path === '/v1/admin/pause').length).toBe(1);
  await expect(pause).toBeDisabled();
  await page.unroute('**/v1/status'); await page.getByRole('button', { name: 'Retry now' }).click();
  await expect(pause).toHaveText('Resume all'); await expect(pause).toBeEnabled();
});
