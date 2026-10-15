'use strict';
// Synthetic, contract-shaped examples. No production messages, paths, or credentials.
const { validateMessage } = require('../../src/lib/contract');
const COMMIT_A = 'a'.repeat(40), COMMIT_B = 'b'.repeat(40), COMBINED = 'c'.repeat(40);
const REPO = 'https://example.invalid/rora-fixture';
const BATCH = 'UI-preview';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function createFixture(scene = 'coordination') {
  const now = Date.now(), at = seconds => new Date(now - seconds * 1000).toISOString();
  const source = commit => ({ repo: REPO, ref: 'batch/UI-preview/client', commit });
  const message = (n, sender, type, body, fields = {}) => {
    const data = { id: id(n), schema: 1, batch_id: BATCH, manifest_rev: 1, task_id: 'client-refinement', type,
      recipients: sender === 'android' ? ['imac'] : ['android'], body, dedup_key: `preview:${n}`, ...fields };
    const validation = validateMessage(data);
    if (!validation.ok) throw new Error(validation.errors.join('; '));
    return { ...validation.msg, seq: n, sender, created_at: at(1000 - n * 70) };
  };
  const manifest = { batch_id: BATCH, revision: 1, brief: { title: 'Refine mobile navigation and reconcile the exact shared source', text: 'Refine mobile navigation and reconcile the exact shared source.\n\nAndroid: implement the shared client changes and publish source.\niMac: independently review that exact source and provide iOS adaptations.\nServer: assemble the reviewed changes and return evidence.\n\nKeep all existing authorization gates. This is synthetic UI preview data.', sha256: 'e'.repeat(64) }, production: { allowed: false }, tasks: [], sources: { 'client-source': 'android', 'combined-source': 'server' } };
  const status = {
    server_time: at(0), controls: { global_pause: false, agents: { server: false, android: false, imac: false } },
    runners: ['server', 'android', 'imac'].map(role => ({ role, last_contact: at(4), state: { host: `${role}-fixture`, platform: role === 'imac' ? 'darwin' : role === 'android' ? 'win32' : 'linux', node: 'v24.14.1', codex_version: 'fixture', codex_connected: true, queue_length: 0, last_error: null, active: null, effective_pause: false } })),
    manifests: [{ batch_id: BATCH, revision: 1, status: 'active', registered_at: at(1100), completed_at: null, stopped_at: null, brief_title: manifest.brief.title }, { batch_id: 'UI-history', revision: 1, status: 'complete', registered_at: at(87000), completed_at: at(86000), stopped_at: null, brief_title: 'Previous fixture batch' }],
    tasks: [], blockers: [], approvals: [], interrupts: { server: null, android: null, imac: null }, owner_gates: [], messages: [], deliveries: [],
  };
  if (scene === 'empty') { status.manifests = []; status.runners.pop(); return { status, manifest }; }
  if (scene === 'idle') return { status, manifest };
  status.messages = [
    message(1, 'owner', 'request', 'Refine mobile navigation and reconcile the exact shared source.', { task_id: null, recipients: ['server', 'android', 'imac'], satisfies: 'brief', requested_action: 'Read the approved brief and start your part.' }),
    message(2, 'server', 'informational', 'Backend contract checks passed. The client review can proceed within the approved scope.', { task_id: 'backend-refinement', recipients: ['android', 'imac'], evidence: ['Fixture checks: 18 passed. No backend changes required.'] }),
    message(3, 'android', 'source-ready', 'Shared navigation changes are ready for independent review. The back action now preserves the selected tab and its scroll position.', { source: source(COMMIT_A), satisfies: 'client-source', requested_action: 'iMac: review this exact client commit.', evidence: ['Fixture client checks: 32 passed.', { check: '320px layout', result: 'No horizontal overflow' }] }),
    message(4, 'imac', 'changes-required', 'The compact header still clips the back button at the smallest width. Please keep its touch area available when the title wraps.', { source: source(COMMIT_A), satisfies: 'client-review', causation_id: id(3), requested_action: 'Android: adjust the compact header and publish a revised source.' }),
    message(5, 'android', 'source-ready', 'The compact header now wraps without shrinking the back button. Verified navigation and scroll restoration at all fixture widths.', { source: source(COMMIT_B), satisfies: 'client-source', causation_id: id(4), requested_action: 'iMac: review the updated client source.', evidence: ['Fixture navigation checks passed.', 'https://example.invalid/evidence/client-review'] }),
    message(6, 'imac', 'review-pass', 'Independent review passed for this exact client revision. The compact layout and return navigation match the brief; iOS adaptations are published separately.', { source: source(COMMIT_B), satisfies: 'client-review', causation_id: id(5), recipients: ['server'], requested_action: 'Server: assemble with the matching iOS and backend sources.', evidence: ['Fixture review: source inspected, compact layout checked.'] }),
    message(7, 'server', 'informational', 'Assembly is in progress against the reviewed client revision. The Backend live confirmation remains an owner decision.', { task_id: 'assemble', recipients: ['android', 'imac'], causation_id: id(6) }),
  ];
  status.runners[0].state.active = { execution_id: 'fixture-assemble', task_id: 'assemble', state: 'running', thread_id: 'fixture-server', turn_id: 'fixture-turn', started_at: at(100) };
  status.runners[1].state.active = { execution_id: 'fixture-publish', task_id: 'client-refinement', state: 'awaiting_approval', thread_id: 'fixture-android', turn_id: 'fixture-turn-a', started_at: at(300) };
  status.runners[1].state.queue_length = 1;
  status.tasks = [
    { batch_id: BATCH, task_id: 'assemble', role: 'server', state: 'running', execution_id: 'fixture-assemble', detail: 'Assembling the exact reviewed sources.', updated_at: at(90) },
    { batch_id: BATCH, task_id: 'client-refinement', role: 'android', state: 'awaiting_approval', execution_id: 'fixture-publish', detail: 'Awaiting owner approval to publish the source branch.', updated_at: at(100) },
    { batch_id: BATCH, task_id: 'ios-install', role: 'imac', state: 'awaiting_dependency', execution_id: null, detail: 'awaiting source-ready combined-source from server; awaiting request backend-live from owner', updated_at: at(120) },
  ];
  status.approvals = [{ id: 1, role: 'android', execution_id: 'fixture-publish', batch_id: BATCH, task_id: 'client-refinement', method: 'item/commandExecution/requestApproval', summary: { command: 'git push origin batch/UI-preview/client', cwd: 'C:\\Fixture workspace\\rora', reason: 'Publish the reviewed source branch', files: [] }, created_at: at(100), decision: null }];
  if (scene === 'attention') {
    status.approvals[0].summary.command = 'git -C "C:\\Fixture workspace\\' + 'long directory\\'.repeat(80) + 'rora" push origin batch/UI-preview/client';
    status.approvals[0].summary.reason = 'Approve the exact source publication command';
    status.blockers = [{ id: 1, role: 'server', batch_id: BATCH, key: 'fixture:blocker', text: 'The combined branch is waiting for a scoped owner decision.', required_action: 'Inspect the source receipt and resolve the documented conflict.', created_at: at(80) }];
  }
  if (scene === 'pause') {
    status.controls.global_pause = true;
    status.runners[0].state.last_error = 'fetch failed';
    status.runners[0].state.effective_pause = 'draining';
    status.runners[1].state.active = null; status.runners[1].state.effective_pause = true;
    status.runners[2].last_contact = at(400); delete status.runners[2].state.effective_pause;
  }
  if (scene === 'gate') {
    status.approvals = [];
    status.owner_gates = [{ batch_id: BATCH, revision: 1, satisfies: 'backend-live', prompt: 'Confirm that the backend for this exact combined commit is live, or that it needs no backend change.', repo: REPO, ref: 'release/UI-preview', commit: COMBINED }];
  }
  if (scene === 'completed') {
    const artifactA = { uri: 'receipt://android/fixture/client.apk', sha256: 'd'.repeat(64), kind: 'apk' };
    const artifactI = { uri: 'receipt://imac/fixture/client.app', sha256: 'f'.repeat(64), kind: 'ios-app' };
    status.messages.push(
      message(8, 'android', 'build-ready', 'Android build receipt for the combined commit.', { source: source(COMBINED), satisfies: 'android-build', artifacts: [artifactA], recipients: ['server'], task_id: 'android-install' }),
      message(9, 'android', 'installed', 'Installed the exact Android artifact. In-place upgrade and launch checks passed in this fixture.', { source: source(COMBINED), satisfies: 'android-installed', artifacts: [artifactA], recipients: ['server'], task_id: 'android-install', causation_id: id(8) }),
      message(10, 'imac', 'installed', 'Installed the matching iOS artifact. Navigation checks passed in this fixture.', { source: source(COMBINED), satisfies: 'ios-installed', artifacts: [artifactI], recipients: ['server'], task_id: 'ios-install' }),
      message(11, 'server', 'review-pass', 'Both install receipts reference the combined source. Fixture acceptance checks are complete.', { source: source(COMBINED), satisfies: 'batch-verified', recipients: ['android', 'imac'], task_id: 'verify' })
    );
    status.manifests[0].status = 'complete'; status.manifests[0].completed_at = at(20);
    status.runners.forEach(r => { r.state.active = null; r.state.queue_length = 0; });
    status.tasks.forEach(t => { t.state = 'completed'; t.detail = 'Fixture task completed.'; }); status.approvals = [];
  }
  if (scene === 'long') {
    for (let n = 8; n <= 200; n++) status.messages.push(message(n, ['server', 'android', 'imac'][n % 3], 'informational', `Fixture context note ${n}. This is recorded context, not an assigned action.`));
    // A long chronological feed with all timestamps in the past.
    status.messages.forEach((m, i) => { m.created_at = at((201 - i) * 10); });
  }
  for (const m of status.messages) for (const role of ['server', 'android', 'imac']) if (role !== m.sender) status.deliveries.push({ message_id: m.id, recipient: role, kind: m.recipients.includes(role) ? 'action' : 'cc', state: 'processed', delivered_at: m.created_at, received_at: m.created_at, processed_at: m.created_at, note: null });
  status.messages.reverse();
  return { status, manifest };
}
module.exports = { createFixture, COMMIT_A, COMMIT_B, COMBINED, BATCH, id };
