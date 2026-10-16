/* Shared presentation logic; the board and runner remain the workflow authority. */
(function (root) {
  'use strict';
  const PARTICIPANTS = {
    server: { name: 'Server', monogram: 'S', platform: 'Ubuntu WSL · backend & assembly' },
    android: { name: 'Android', monogram: 'A', platform: 'Windows · shared client & Android' },
    imac: { name: 'iMac', monogram: 'iM', platform: 'macOS · review & iOS' },
    owner: { name: 'Owner', monogram: 'O', platform: 'Owner decision' },
  };
  const EVENT_TYPES = {
    request: ['Request', 'blue', '↗'], 'source-ready': ['Source ready', 'blue', '◇'],
    'review-pass': ['Review passed', 'good', '✓'], 'changes-required': ['Changes required', 'warn', '↩'],
    'build-ready': ['Build ready', 'purple', '□'], installed: ['Installed', 'good', '✓'],
    blocked: ['Blocked', 'bad', '!'], informational: ['Information', '', '·'],
  };
  const TASK_LABELS = { received: 'Received', scheduled: 'Queued', running: 'Working', completing: 'Finishing turn', awaiting_dependency: 'Waiting on dependency', awaiting_approval: 'Awaiting approval', blocked: 'Blocked', completed: 'Completed', stopped: 'Stopped' };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nameOf = role => PARTICIPANTS[role]?.name || role || 'Unknown';
  const batchKey = m => `${m.batch_id}/${m.revision}`;
  const short = hash => String(hash || '').slice(0, 12);
  const pretty = value => typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  function safeURL(value) {
    try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
  }
  function runnerView(snapshot, role, batch, clock = Date.now()) {
    const runner = snapshot.runners.find(r => r.role === role);
    const state = runner?.state || {};
    const contact = Date.parse(runner?.last_contact);
    const freshness = !Number.isFinite(contact) ? 'unavailable' : clock - contact > 120000 ? 'stale' : 'fresh';
    const tasks = snapshot.tasks.filter(t => t.role === role && (!batch || t.batch_id === batch.batch_id));
    const waiting = tasks.filter(t => ['awaiting_dependency', 'awaiting_approval', 'blocked'].includes(t.state));
    const active = state.active;
    // Runners that check turn liveness report confirmed_at; "Working" without a recent confirmation is only a claim.
    const confirmed = active && Object.hasOwn(active, 'confirmed_at') ? Date.parse(active.confirmed_at || active.started_at) : NaN;
    const unconfirmed = active && active.state === 'running' && Number.isFinite(confirmed) && clock - confirmed > 600000
      ? ` · not confirmed for ${Math.round((clock - confirmed) / 60000)} min` : '';
    const work = active ? (freshness === 'fresh' ? '' : 'Last reported: ') + (TASK_LABELS[active.state] || active.state || 'State unavailable') + unconfirmed
      : !runner ? 'Not registered' : !Object.hasOwn(state, 'active') ? 'Work state unavailable'
      : freshness !== 'fresh' ? 'Last reported idle' : 'Idle';
    const requested = Boolean(snapshot.controls.global_pause || snapshot.controls.agents[role]);
    const pause = state.effective_pause === 'draining' ? 'Stopping at a safe boundary'
      : state.effective_pause === true ? 'Paused · idle'
      : requested ? 'Pause requested · awaiting runner'
      : state.effective_pause === false ? 'Pause off' : 'Pause effectiveness unknown';
    return { runner, state, freshness, work, active, waiting, requested, pause, unconfirmed: Boolean(unconfirmed) };
  }
  function filterMessages(messages, batch, filters) {
    return messages.filter(m => (!batch || (m.batch_id === batch.batch_id && m.manifest_rev === batch.revision))
      && (!filters.participant || m.sender === filters.participant || m.recipients?.includes(filters.participant))
      && (!filters.type || m.type === filters.type) && (!filters.task || m.task_id === filters.task))
      .sort((a, b) => a.seq - b.seq);
  }
  function gateRequest(gate, id) {
    return { id, schema: 1, batch_id: gate.batch_id, manifest_rev: gate.revision, type: 'request', recipients: ['android', 'imac'],
      satisfies: gate.satisfies, source: { repo: gate.repo, ref: gate.ref || undefined, commit: gate.commit },
      requested_action: 'build and install this exact combined commit', dedup_key: 'gate:' + gate.satisfies + ':' + gate.commit,
      body: 'Owner confirmed: ' + gate.prompt };
  }
  const model = { PARTICIPANTS, EVENT_TYPES, TASK_LABELS, esc, nameOf, batchKey, short, pretty, safeURL, runnerView, filterMessages, gateRequest };
  if (typeof module !== 'undefined') module.exports = model;
  else root.RelayModel = model;
})(typeof window === 'undefined' ? globalThis : window);
