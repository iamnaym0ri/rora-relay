/* No framework or external assets. All remote text is escaped at the render boundary. */
'use strict';
(() => {
  const { PARTICIPANTS, EVENT_TYPES, TASK_LABELS, esc, nameOf, batchKey, short, pretty, safeURL, runnerView, filterMessages, gateRequest } = window.RelayModel;
  const $ = selector => document.querySelector(selector);
  const setText = (element, value) => { const text = String(value ?? ''); if (element.textContent !== text) element.textContent = text; };
  // Only the isolated test server injects this marker; the production page has no fixture switch.
  const fixture = Boolean(document.querySelector('meta[name="relay-fixture"]'));
  let token = null;
  try { token = sessionStorage.getItem('rr_admin'); } catch {}
  let snapshot = null, selected = null, taskFilter = '', loading = false, loadPromise, lastSuccess = 0, failure = '', toastTimer, contextMode = null;
  const messageCache = new Map(), deliveryCache = new Map(), batchHistory = new Map(), manifestCache = new Map(), pending = new Set(), confirmed = new Set();
  let visibleIds = new Set(), currentBatchKeys = new Set(), unseen = 0, feedScope = '', forceLatest = true;

  function ago(value) {
    const t = Date.parse(value); if (!Number.isFinite(t)) return 'time unavailable';
    const seconds = Math.max(0, Math.round((Date.now() - t) / 1000));
    return seconds < 60 ? `${seconds}s ago` : seconds < 3600 ? `${Math.floor(seconds / 60)}m ago` : seconds < 86400 ? `${Math.floor(seconds / 3600)}h ago` : `${Math.floor(seconds / 86400)}d ago`;
  }
  const time = value => `<time datetime="${esc(value)}" title="${esc(value)}">${esc(ago(value))}</time>`;
  function avatar(role) { const p = PARTICIPANTS[role]; return `<span class="avatar ${p ? role : ''}" aria-hidden="true">${esc(p?.monogram || '·')}</span>`; }
  function badge(text, tone = '', icon = '') { return `<span class="badge ${tone}">${icon ? `<span aria-hidden="true">${icon}</span>` : ''}${esc(text)}</span>`; }
  function link(value) { const href = safeURL(value); return href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(value)}</a>` : esc(value); }
  const copy = (value, label = 'Copy') => `<button class="small quiet" data-copy="${esc(value)}" aria-label="${esc(label)}">Copy</button>`;
  const hash = value => `<div class="hash-row"><code>${esc(value)}</code>${copy(value, 'Copy full hash')}</div>`;
  const empty = (title, body, icon = '↔') => `<div class="empty"><span class="empty-icon" aria-hidden="true">${icon}</span><h3>${esc(title)}</h3><p>${esc(body)}</p></div>`;
  function action(label, path, body, confirmation, tone = '', key = path) {
    const busy = pending.has(key) || confirmed.has(key);
    return `<button class="${tone}" data-action="${esc(key)}" data-path="${esc(path)}" data-body="${esc(JSON.stringify(body))}"${confirmation ? ` data-confirm="${esc(confirmation)}"` : ''}${busy ? ' disabled' : ''}>${esc(pending.has(key) ? 'Sending…' : confirmed.has(key) ? 'Confirmed · refreshing…' : label)}</button>`;
  }

  // Patch existing nodes in place. Stable keys retain focus, text selection, open
  // details, and local scroll positions. Forms live outside all polling regions.
  function patch(node, next) {
    if (node.nodeType !== next.nodeType || node.nodeName !== next.nodeName) { node.replaceWith(next); return; }
    if (node.nodeType === Node.TEXT_NODE) { if (node.data !== next.data) node.data = next.data; return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    for (const a of [...node.attributes]) if (!next.hasAttribute(a.name) && !(node.tagName === 'DETAILS' && a.name === 'open')) node.removeAttribute(a.name);
    for (const a of [...next.attributes]) if (node.getAttribute(a.name) !== a.value) node.setAttribute(a.name, a.value);
    const wanted = [...next.childNodes];
    for (let i = 0; i < wanted.length; i++) {
      const child = wanted[i], key = child.nodeType === 1 && child.getAttribute('data-key');
      let current = node.childNodes[i];
      if (key && current?.getAttribute?.('data-key') !== key) {
        const match = [...node.children].find(c => c.getAttribute('data-key') === key);
        if (match) { node.insertBefore(match, current || null); current = match; }
        else { node.insertBefore(child, current || null); continue; }
      }
      if (!current) node.append(child); else patch(current, child);
    }
    while (node.childNodes.length > wanted.length) node.lastChild.remove();
  }
  function renderInto(element, html) {
    if (element._html === html) return;
    const template = document.createElement('template'); template.innerHTML = html;
    const next = element.cloneNode(false); next.append(template.content); patch(element, next); element._html = html;
  }
  function toast(message, error = false) {
    clearTimeout(toastTimer); $('#toast').textContent = message; $('#toast').className = 'toast' + (error ? ' error' : ''); $('#toast').hidden = false;
    const feedback = document.querySelector('dialog[open] .dialog-feedback');
    if (feedback) { feedback.textContent = message; feedback.hidden = false; feedback.classList.toggle('error', error); }
    toastTimer = setTimeout(() => { $('#toast').hidden = true; if (feedback) feedback.hidden = true; }, error ? 12000 : 5000);
  }
  async function api(path, body) {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', ...(!fixture ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
      if (response.status === 401) { lock('Session unavailable. Open the board with your current admin token.'); throw new Error('Unauthorized'); }
      const data = await response.json();
      if (!response.ok || data.error || data.ok === false) throw new Error([data.error || data.note || `Request failed (${response.status})`, data.details ? pretty(data.details) : ''].filter(Boolean).join('\n'));
      return data;
    } catch (error) { if (error.name === 'AbortError') throw new Error('Request timed out. Its outcome is unknown; refresh before retrying.'); throw error; }
    finally { clearTimeout(timeout); }
  }
  function lock(message = '') {
    token = null; try { sessionStorage.removeItem('rr_admin'); } catch {}
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    $('#app').hidden = true; $('#login').hidden = false; $('#login-error').textContent = message; $('#token-input').value = '';
  }
  const currentBatch = () => snapshot?.manifests.find(m => batchKey(m) === selected) || null;
  const batchStatus = m => (m.status === 'complete' ? 'Complete' : m.status) + (currentBatchKeys.has(batchKey(m)) ? '' : ' · last received');
  function syncState() {
    const stale = lastSuccess && Date.now() - lastSuccess > 30000;
    $('#sync').className = 'sync ' + (failure || stale ? 'error' : 'ok');
    renderInto($('#sync'), `<span class="dot" aria-hidden="true"></span>${esc(failure ? 'Connection lost · retrying' : !lastSuccess ? 'Loading board…' : `Updated ${ago(new Date(lastSuccess).toISOString())}`)}`);
    $('#connection-notice').hidden = !failure && !stale;
    $('#connection-text').textContent = failure ? `${snapshot ? 'Showing last received data. ' : ''}${failure} Retrying every 10 seconds.` : stale ? 'Board data is stale. Retrying every 10 seconds.' : '';
  }
  function refresh() {
    if (loading) return loadPromise;
    if (!token && !fixture) return Promise.resolve();
    loading = true; syncState();
    loadPromise = (async () => {
      try {
        const next = await api('/v1/status');
        if (!Array.isArray(next.messages) || !Array.isArray(next.runners) || !Array.isArray(next.manifests)) throw new Error('Unexpected board response');
        snapshot = next; failure = ''; lastSuccess = Date.now(); confirmed.clear();
        currentBatchKeys = new Set(snapshot.manifests.map(batchKey));
        for (const m of snapshot.messages) messageCache.set(m.id, m);
        for (const d of snapshot.deliveries) deliveryCache.set(`${d.message_id}:${d.recipient}`, d);
        for (const m of snapshot.manifests) batchHistory.set(batchKey(m), m);
        snapshot.manifests = [...batchHistory.values()].sort((a, b) => Date.parse(b.registered_at) - Date.parse(a.registered_at));
        if (!selected || !snapshot.manifests.some(m => batchKey(m) === selected)) selected = snapshot.manifests.length ? batchKey(snapshot.manifests.find(m => m.status === 'active') || snapshot.manifests[0]) : null;
        render();
      } catch (error) { failure = error.message; render(); }
      finally { loading = false; syncState(); }
    })();
    return loadPromise;
  }
  function render() {
    if (!snapshot) return;
    const batch = currentBatch();
    renderInto($('#batch-nav'), snapshot.manifests.map(m => `<button class="batch-link" data-key="${esc(batchKey(m))}" data-batch="${esc(batchKey(m))}" aria-current="${batchKey(m) === selected}"><strong>${esc(m.batch_id)}</strong><span>${esc(batchStatus(m))} · revision ${esc(m.revision)}</span></button>`).join('') || '<div class="nav-empty">Your batches will appear here.</div>');
    setText($('#batch-count'), snapshot.manifests.length);
    setText($('#batch-title'), batch?.batch_id || 'No batch started');
    setText($('#batch-goal'), batch?.brief_title || (batch ? 'No brief title supplied. Open batch details to inspect its scope.' : 'Start with an approved brief. Your three agents coordinate here.'));
    renderInto($('#batch-state'), batch ? badge(batchStatus(batch), batch.status === 'active' && currentBatchKeys.has(selected) ? 'good' : '', batch.status === 'complete' ? '✓' : '') : '');
    renderInto($('#header-controls'), `${batch ? '<button class="quiet" data-ui="brief">Batch details ↗</button>' : ''}${action(snapshot.controls.global_pause ? 'Resume all' : 'Ⅱ Pause all', '/v1/admin/pause', { scope: 'global', paused: !snapshot.controls.global_pause }, null, 'quiet', 'pause:global')}`);
    renderInto($('#mobile-pause'), action(snapshot.controls.global_pause ? 'Resume all' : 'Pause all', '/v1/admin/pause', { scope: 'global', paused: !snapshot.controls.global_pause }, null, 'quiet', 'pause:global'));
    renderInto($('#participants'), ['server', 'android', 'imac'].map(role => participantCard(role, batch)).join(''));
    renderAttention(); renderFeed(batch); renderContext();
  }
  function participantCard(role, batch) {
    const v = runnerView(snapshot, role, batch), p = PARTICIPANTS[role];
    const activeTask = snapshot.tasks.find(t => t.execution_id && t.execution_id === v.active?.execution_id);
    const task = v.active ? `${v.active.task_id}${activeTask ? ` · ${activeTask.batch_id}` : ''}` : v.runner ? 'No active task reported' : 'No runner has contacted the board';
    const connection = v.freshness === 'fresh' ? 'Connected' : v.freshness === 'stale' ? 'Stale' : 'Unavailable';
    const pauseScope = snapshot.controls.agents[role];
    // The active approval is already named in work state and the owner rail.
    const waiting = v.waiting.filter(t => !(t.execution_id && t.execution_id === v.active?.execution_id && t.state === v.active?.state));
    return `<article class="participant" data-key="${role}" aria-label="${p.name} participant">
      <div class="identity">${avatar(role)}<div class="identity-main"><div class="identity-name">${p.name}</div><div class="identity-sub">${p.platform}</div></div><span class="connection ${v.freshness}" title="${esc(v.runner?.last_contact || 'No contact recorded')}"><span class="dot" aria-hidden="true"></span>${connection}</span></div>
      <div class="work-line"><span class="work-state">${esc(v.work)}</span><span class="queue">${Number.isInteger(v.state.queue_length) ? v.state.queue_length + ' queued' : 'Queue unknown'}</span></div>
      ${v.active || !waiting.length ? `<div class="current-task" data-key="current-task">${esc(task)}</div>` : ''}
      ${waiting.length ? `<div class="wait-reason" data-key="waiting" title="${esc(waiting.map(t => `${t.task_id}: ${t.detail || TASK_LABELS[t.state]}`).join('\n'))}">${esc(waiting[0].detail || TASK_LABELS[waiting[0].state])}${waiting.length > 1 ? ` · +${waiting.length - 1} waiting tasks` : ''}</div>` : ''}
      ${v.state.last_error ? `<div class="runner-error" data-key="runner-error">${esc(v.state.last_error)}</div>` : ''}
      <div class="participant-footer" data-key="footer"><span class="pause-state ${v.requested ? 'requested' : ''}">${esc(v.pause)}<br>${esc(ago(v.runner?.last_contact))} · ${connection}</span><div class="participant-tools"><button class="small quiet" data-runner="${role}" aria-label="Inspect ${p.name}">Details</button>${action(pauseScope ? 'Resume' : 'Pause', '/v1/admin/pause', { scope: role, paused: !pauseScope }, null, 'small quiet', 'pause:' + role)}</div></div>
    </article>`;
  }
  function approvalCard(a) {
    const summary = a.summary || {}, key = '/v1/admin/approvals/' + Number(a.id);
    const method = a.method.includes('commandExecution') ? 'Command execution' : a.method.includes('fileChange') ? 'File change' : a.method;
    return `<article class="attention-card" data-key="approval:${a.id}"><div class="card-type">◇ Approval request</div><div class="row">${avatar(a.role)}<b>${esc(nameOf(a.role))}</b></div><h3>${esc(summary.reason || 'Permission needed to continue')}</h3><p class="card-context">${esc(a.batch_id || 'No batch')} · ${esc(a.task_id || 'Task unavailable')}</p><p>${esc(method)}</p>
      ${summary.command ? `<pre tabindex="0" aria-label="Exact approval command">${esc(summary.command)}</pre>` : ''}${summary.cwd ? `<p class="card-context">Working directory<br><code>${esc(summary.cwd)}</code></p>` : ''}
      ${summary.files?.length ? `<pre tabindex="0" aria-label="Approval files">${esc(pretty(summary.files))}</pre>` : ''}
      <details data-key="request-details"><summary>Full request details</summary><pre tabindex="0" aria-label="Complete approval request">${esc(pretty(a))}</pre></details>
      ${a.decision ? `<p class="card-context" data-key="decision">Decision: ${esc(a.decision)} · waiting for runner</p>` : `<div class="attention-actions" data-key="actions">${action('Approve once', key, { decision: 'accept' }, 'Approve this one action once?', 'primary')}${action('Decline', key, { decision: 'decline' }, null, 'quiet')}${action('Decline + stop turn', key, { decision: 'cancel' }, 'Decline and stop this turn?', 'quiet danger')}</div>`}
    </article>`;
  }
  function renderAttention() {
    const actionable = snapshot.approvals.filter(a => !a.decision).length + snapshot.blockers.length + snapshot.owner_gates.length;
    for (const id of ['#owner-count', '#mobile-count']) { setText($(id), actionable); $(id).className = 'count' + (actionable ? ' needed' : ''); }
    $('[data-ui="attention"]').setAttribute('aria-label', `Open owner attention, ${actionable} actions needed`);
    const gates = snapshot.owner_gates.map(g => {
      const key = `gate:${g.batch_id}:${g.revision}:${g.satisfies}:${g.commit}`;
      return `<article class="attention-card" data-key="${esc(key)}"><div class="card-type">◇ Owner confirmation gate</div><h3>Backend live</h3><p>${esc(g.prompt)}</p><p class="card-context">${esc(g.batch_id)} · revision ${g.revision}</p><div class="detail-value">${link(g.repo)}<br><code>${esc(g.ref || '')}</code></div><details><summary>Exact combined source · ${esc(short(g.commit))}</summary>${hash(g.commit)}</details><p class="card-context">Confirms backend readiness for this commit and permits the registered next steps. This button does not deploy.</p><div class="attention-actions"><button class="primary" data-gate="${esc(JSON.stringify(g))}" data-action="${esc(key)}"${pending.has(key) || confirmed.has(key) ? ' disabled' : ''}>${pending.has(key) ? 'Sending…' : confirmed.has(key) ? 'Confirmed · refreshing…' : 'Confirm Backend live'}</button></div></article>`;
    });
    // Owner actions offered on the blocker itself: re-run one failed execution (the runner reconciles first and tells the
    // agent what the earlier attempt did), or allow more revision cycles for one task without a new manifest revision.
    const blockerActions = b => {
      const m = /^(server|android|imac):(failed|nohandoff|reconcile):([A-Za-z0-9._:-]+)$/.exec(b.key || '');
      if (m) return action('Retry', '/v1/admin/retry', { role: m[1], execution_id: m[3] }, `Re-run ${m[3]} on ${nameOf(m[1])} with the same inputs? The runner first checks Codex and the board, and the agent is told what the earlier attempt already did.`, 'quiet', 'retry:' + b.id);
      const c = /^(server|android|imac):cycles:([^:]+):(.+)$/.exec(b.key || '');
      if (c) { const cur = Number((snapshot.cycle_allowances || {})[c[2] + ':' + c[3]] || 0); return action('Allow 4 more cycles', '/v1/admin/cycles', { batch_id: c[2], task_id: c[3], extra: cur + 4 }, `Allow ${c[3]} 4 more revision cycles in ${c[2]} (total extra ${cur + 4})? The batch keeps its current revision and history.`, 'quiet', 'cycles:' + b.id); }
      return '';
    };
    const blockers = snapshot.blockers.map(b => `<article class="attention-card" data-key="blocker:${b.id}"><div class="card-type">! Open blocker</div><h3>${esc(nameOf(b.role))} needs your help</h3><p>${esc(b.text)}</p><p class="card-context">${esc(b.batch_id || 'Workspace')} · ${esc(ago(b.created_at))}</p><div class="next-action"><b>Action</b><span>${esc(b.required_action)}</span></div><div class="attention-actions">${blockerActions(b)}${action('Mark resolved', '/v1/admin/blockers/' + Number(b.id) + '/resolve', {}, 'Mark resolved?', 'quiet')}</div></article>`);
    const cleared = snapshot.cleared_blockers || [];
    const clearedNote = cleared.length ? `<details class="attention-card" data-key="cleared-blockers"><summary class="card-context">${cleared.length} blocker${cleared.length === 1 ? '' : 's'} cleared automatically in the last 24 h</summary>${cleared.map(b => `<p class="card-context">#${Number(b.id)} ${esc(nameOf(b.role))} · ${esc(String(b.resolved_reason || '').replace(/^auto: /, ''))} · ${esc(ago(b.resolved_at))}</p>`).join('')}</details>` : '';
    // Batch progress from the pinboard, the coordinator's presence and the standing directives (read-only here).
    const progress = (snapshot.pinboards || []).filter(pb => pb.total).map(pb => {
      const c = pb.counts || {}; const done = (c.done || 0) + (c.deferred || 0); const pct = Math.round(100 * done / pb.total);
      const parts = ['done', 'verified', 'implemented', 'in_progress', 'open', 'deferred'].filter(k => c[k]).map(k => `${esc(k.replace('_', ' '))} ${c[k]}`).join(' · ');
      const roles = Object.entries(pb.open_by_role || {}).map(([r, n]) => `${esc(nameOf(r))} ${n}`).join(' · ');
      return `<article class="attention-card" data-key="pinboard:${esc(pb.batch_id)}"><div class="card-type">◇ Pinboard</div><h3>${esc(pb.batch_id)}: ${done} of ${pb.total} done (${pct}%)</h3>
        <div role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" style="height:6px;border-radius:3px;background:rgba(127,127,127,.25);overflow:hidden"><div style="height:100%;width:${pct}%;background:currentColor"></div></div>
        <p class="card-context">${parts}</p><p class="card-context">Not done, by owner: ${roles}</p></article>`;
    }).join('');
    const co = snapshot.coordinator;
    const dirs = snapshot.directives || [];
    const coordCard = co ? `<details class="attention-card" data-key="coordinator"><summary class="card-context">Coordinator ${co.live ? 'active' : 'offline'}${co.last_contact ? ` · ${esc(ago(co.last_contact))}` : ''} · ${dirs.length} standing directive${dirs.length === 1 ? '' : 's'}</summary>${dirs.map(d => `<p class="card-context">#${Number(d.id)} ${esc(d.role ? nameOf(d.role) : 'All agents')}: ${esc(d.text)}</p>`).join('')}${(snapshot.dispatch_reviews || []).slice(0, 5).map(r => `<p class="card-context">${esc(r.task_id)} (${esc(nameOf(r.role))}): ${esc(r.decision || 'awaiting review')}${r.note ? ` · ${esc(r.note.slice(0, 160))}` : ''}</p>`).join('')}</details>` : '';
    renderInto($('#owner-cards'), progress + ([...snapshot.approvals.map(approvalCard), ...gates, ...blockers].join('') || empty('No action needed', 'Approvals, blockers, and owner decisions will appear here.', '✓')) + coordCard + clearedNote);
  }
  function messageDetails(m) {
    const deliveries = [...deliveryCache.values()].filter(d => d.message_id === m.id);
    return `<div class="detail-box">
      ${m.source ? `<div><span class="detail-label">Exact source revision</span><div class="detail-value">${link(m.source.repo)}<br><code>${esc(m.source.ref || '')}</code></div>${hash(m.source.commit)}</div>` : ''}
      ${m.satisfies ? `<div><span class="detail-label">Dependency supplied</span><code>${esc(m.satisfies)}</code><p class="delivery-note">Eligibility is evaluated by the registered workflow.</p></div>` : ''}
      ${m.evidence?.length ? `<div><span class="detail-label">Evidence</span>${m.evidence.map(e => `<pre>${typeof e === 'string' && safeURL(e) ? link(e) : esc(pretty(e))}</pre>`).join('')}</div>` : ''}
      ${(m.artifacts || []).map(a => `<div class="receipt"><span class="detail-label">Artifact · ${esc(a.kind || 'kind unspecified')}</span><div class="detail-value">${link(a.uri)}</div><span class="detail-label">SHA-256</span>${hash(a.sha256)}</div>`).join('')}
      ${m.causation_id ? `<div><span class="detail-label">In reply to</span><code>${esc(m.causation_id)}</code>${messageCache.has(m.causation_id) ? `<button class="link-button" data-related="${esc(m.causation_id)}">Inspect linked message ↗</button>` : '<p class="delivery-note">Parent is outside the messages received in this tab.</p>'}</div>` : ''}
      <div><span class="detail-label">Delivery receipts</span><p class="delivery-note">${deliveries.length ? deliveries.map(d => `${esc(nameOf(d.recipient))} · ${d.kind === 'cc' ? 'context' : 'addressed'} · ${esc(d.state)}`).join('<br>') : 'No delivery receipt supplied.'}</p><p class="delivery-note">Processed means evaluated by the runner, not task completion.</p></div>
      <details><summary>Complete message &amp; metadata</summary><pre>${esc(pretty(m))}</pre></details>
    </div>`;
  }
  function messagePost(m, standalone = false) {
    const type = EVENT_TYPES[m.type] || [m.type, '', '·'];
    const body = String(m.body || ''); const lengthy = body.length > 700;
    return `<article class="post" data-key="message:${esc(m.id)}" id="${standalone ? 'context-' : ''}message-${esc(m.id)}" aria-label="${esc(nameOf(m.sender))}: ${esc(type[0])}">${avatar(m.sender)}<div class="post-main">
      <div class="post-heading"><span class="sender">${esc(nameOf(m.sender))}</span><span class="recipients">→ ${esc(m.recipients.map(nameOf).join(', '))}</span>${time(m.created_at)}</div>
      <div class="post-meta">${badge(type[0], type[1], type[2])}${m.task_id ? `<button class="task-link" data-task="${esc(m.task_id)}" title="Filter messages for this task">${esc(m.task_id)}</button>` : ''}${m.type === 'informational' ? '<span class="muted message-kind">Context only · no scheduling</span>' : '<span class="muted message-kind">Addressed handoff</span>'}</div>
      <div class="message-body">${esc(lengthy ? body.slice(0, 700) + '…' : body || 'No message body supplied.')}</div>
      ${lengthy ? `<details class="post-details" data-key="body"><summary>Read complete message · ${body.length} characters</summary><div class="message-body">${esc(body)}</div></details>` : ''}
      ${m.requested_action ? `<div class="next-action" data-key="next"><b>${m.type === 'informational' ? 'Context' : 'Next'}</b><span>${esc(m.requested_action)}</span></div>` : ''}
      <details class="post-details" data-key="evidence:${esc(m.id)}"><summary>${m.source ? `<code title="${esc(m.source.commit)}">${esc(short(m.source.commit))}</code><span>·</span>` : ''}${m.satisfies ? `<span>${esc(m.satisfies)}</span><span>·</span>` : ''}<span>Source, evidence &amp; details</span></summary>${messageDetails(m)}</details>
    </div></article>`;
  }
  function atEnd() {
    if (matchMedia('(max-width:760px)').matches) return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 100;
    const el = $('#feed-scroll'); return el.scrollHeight - el.clientHeight - el.scrollTop < 75;
  }
  function latest() {
    if (matchMedia('(max-width:760px)').matches) window.scrollTo({ top: document.documentElement.scrollHeight });
    else $('#feed-scroll').scrollTop = $('#feed-scroll').scrollHeight;
    unseen = 0; $('#new-activity').hidden = true;
  }
  function renderFeed(batch) {
    const filters = { participant: $('#participant-filter').value, type: $('#type-filter').value, task: taskFilter };
    const messages = filterMessages([...messageCache.values()], batch, filters);
    const scope = JSON.stringify([selected, filters]), switched = feedScope !== scope;
    // On mobile, a fresh visit opens at the batch and participants, not the page bottom.
    const mobile = matchMedia('(max-width:760px)').matches;
    const follow = (forceLatest ? !mobile : atEnd()) && !document.querySelector('dialog[open]') && !window.getSelection()?.toString();
    const scroll = $('#feed-scroll'), oldTop = scroll.scrollTop;
    const viewportTop = mobile ? 0 : scroll.getBoundingClientRect().top;
    const anchor = [...$('#feed-list').children].find(el => el.getBoundingClientRect().bottom > viewportTop);
    const anchorTop = anchor?.getBoundingClientRect().top, oldWindowY = window.scrollY;
    const posts = messages.map(m => ({ id: m.id, at: m.created_at, seq: m.seq, html: messagePost(m) }));
    if (batch && !filters.participant && !filters.task && (!filters.type || filters.type === 'system')) {
      for (const [field, label] of [['registered_at', 'Batch registered'], ['completed_at', 'Batch complete · scheduling stopped'], ['stopped_at', 'Batch stopped']]) {
        if (batch[field]) posts.push({ id: `system:${selected}:${field}`, at: batch[field], seq: 0, html: `<div class="system-post" data-key="system:${field}"><span aria-hidden="true">◇</span><span class="system-label">Board event</span><span>${label} · revision ${batch.revision}</span>${time(batch[field])}</div>` });
      }
    }
    posts.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.seq - b.seq);
    if (!switched) unseen += posts.filter(p => !visibleIds.has(p.id)).length; else unseen = 0;
    visibleIds = new Set(posts.map(p => p.id)); feedScope = scope;
    renderInto($('#feed-list'), posts.map(p => p.html).join('') || empty(batch ? 'No matching messages yet' : 'A shared place for the next handoff', batch ? 'Handoffs will appear here as agents post them. Try another filter to see more.' : 'Start a batch to see real requests, reviews, and receipts from your agents.'));
    setText($('#message-count'), messages.length);
    $('#task-filter').hidden = !taskFilter; setText($('#task-filter'), taskFilter ? `Task: ${taskFilter} ×` : '');
    if (follow) requestAnimationFrame(() => { if (!document.querySelector('dialog[open]')) latest(); });
    else if (!switched && anchor?.isConnected) {
      const delta = anchor.getBoundingClientRect().top - anchorTop;
      if (mobile && oldWindowY > scroll.offsetTop) window.scrollTo({ top: oldWindowY + delta });
      else if (!mobile) scroll.scrollTop = oldTop + delta;
    }
    $('#new-activity').hidden = !unseen; $('#new-activity').textContent = `${unseen} new ${unseen === 1 ? 'event' : 'events'} ↓`;
    forceLatest = false;
  }

  function showDialog(id) { const dialog = $(id); dialog.querySelector('.dialog-feedback').hidden = true; if (!dialog.open) dialog.showModal(); }
  async function showContext(mode) {
    contextMode = mode; renderContext(); showDialog('#context');
    if (mode.kind === 'brief') {
      const batch = currentBatch();
      if (batch && !manifestCache.has(batchKey(batch))) {
        try { const data = await api(`/v1/manifests?batch=${encodeURIComponent(batch.batch_id)}&revision=${batch.revision}`); manifestCache.set(batchKey(batch), data.manifest); if (contextMode === mode) renderContext(); }
        catch (e) { if (contextMode === mode) { mode.error = e.message; renderContext(); } }
      }
    }
  }
  function renderContext() {
    if (!contextMode || !snapshot) return;
    const batch = currentBatch(), manifest = batch && manifestCache.get(batchKey(batch));
    let title = 'Board details', html = '';
    if (contextMode.kind === 'runner') {
      const role = contextMode.role, v = runnerView(snapshot, role, batch); title = nameOf(role) + ' · runner details';
      html = `<div class="identity">${avatar(role)}<div><h3>${esc(nameOf(role))}</h3><p class="muted">${esc(PARTICIPANTS[role].platform)}</p></div></div><dl class="context-table"><dt>Work</dt><dd>${esc(v.work)}</dd><dt>Last contact</dt><dd>${esc(v.runner?.last_contact || 'Unavailable')} · ${v.freshness}</dd><dt>Effective pause</dt><dd>${esc(v.pause)}</dd><dt>Pause request</dt><dd>Global: ${snapshot.controls.global_pause ? 'on' : 'off'} · agent: ${snapshot.controls.agents[role] ? 'on' : 'off'}</dd><dt>Codex connection</dt><dd>${v.state.codex_connected === true ? 'Connected' : v.state.codex_connected === false ? 'Disconnected' : 'Unknown'}</dd><dt>Host</dt><dd>${esc(v.state.host || 'Unavailable')}</dd><dt>Codex version</dt><dd>${esc(v.state.codex_version || 'Unavailable')}</dd><dt>Queued work</dt><dd>${esc(v.state.queue_length ?? 'Unknown')}</dd></dl>
      ${snapshot.controls.global_pause ? '<p class="dialog-intro">Global pause remains in effect even when this agent’s own pause is off.</p>' : ''}
      ${v.state.last_error ? `<div class="runner-error" data-key="runner-error">${esc(v.state.last_error)}</div>` : ''}
      ${v.waiting.length ? `<section class="context-section" data-key="waiting"><h3>Reported waiting tasks · ${esc(batch?.batch_id || 'all batches')}</h3>${v.waiting.map(taskCard).join('')}</section>` : ''}
      ${v.active ? `<section class="context-section" data-key="active"><h3>Active turn</h3><pre>${esc(pretty(v.active))}</pre>${snapshot.interrupts[role] ? '<p class="dialog-intro">Interrupt requested · waiting for runner acknowledgement.</p>' : action('Interrupt turn', '/v1/admin/interrupt', { role }, 'Interrupt the running Codex turn on ' + role + '? Use only if it is stuck; it may leave work half-done.', 'danger')}</section>` : ''}
      <details data-key="snapshot"><summary>Complete runner snapshot</summary><pre>${esc(pretty(v.runner || {}))}</pre></details>`;
    } else if (contextMode.kind === 'message') {
      const message = messageCache.get(contextMode.id); title = 'Linked handoff'; html = message ? messagePost(message, true) : empty('Message unavailable', 'This message has not been received in this tab.');
    } else if (['brief', 'tasks'].includes(contextMode.kind)) {
      title = contextMode.kind === 'brief' ? 'Batch details' : 'Task history';
      html = batch ? `<div><span class="eyebrow">${esc(batch.batch_id)} · revision ${batch.revision}</span><h2>${esc(batch.brief_title || 'Registered batch')}</h2></div>` : empty('No batch started', 'There is no registered brief or task history.');
      if (batch && contextMode.kind === 'brief') {
        html += manifest ? `<section class="context-section" data-key="brief"><h3>Approved brief</h3><div class="context-brief">${esc(manifest.brief?.text || 'No full brief supplied by this manifest.')}</div>${manifest.brief?.sha256 ? `<span class="detail-label">Brief SHA-256</span>${hash(manifest.brief.sha256)}` : ''}</section><details data-key="manifest"><summary>Registered scope &amp; workflow</summary><pre>${esc(pretty(manifest))}</pre></details>` : `<p class="dialog-intro">${esc(contextMode.error || 'Loading the registered brief…')}</p>`;
        if (batch.status === 'active') html += `<section class="context-section" data-key="stop"><h3>Batch control</h3><p class="dialog-intro">Stop ends scheduling for this batch. Runners finish their current step.</p>${action('Stop batch', '/v1/admin/batch/' + encodeURIComponent(batch.batch_id) + '/stop', {}, 'Stop batch ' + batch.batch_id + '? Runners finish the current step, then schedule nothing more.', 'danger')}</section>`;
      }
      if (batch && contextMode.kind === 'tasks') {
        const tasks = snapshot.tasks.filter(t => t.batch_id === batch.batch_id);
        html += '<p class="dialog-intro">Latest reported state per task, up to 100 across the board. Task statuses are informational and are not revision scoped.</p>' + (tasks.map(taskCard).join('') || empty('No task reports', 'Agents have not reported task states for this batch.'));
      }
      if (contextMode.error) html += '<button class="quiet" data-ui="retry-context">Retry details</button>';
    } else {
      html = `<section class="context-section"><h3>Private coordination board</h3><p class="dialog-intro">Three independent agents, one approved brief. Requests and handoffs follow the registered workflow.</p><dl class="context-table"><dt>Board time</dt><dd>${esc(snapshot.server_time)}</dd><dt>Updates</dt><dd>Every 10 seconds</dd><dt>Available history</dt><dd>Latest 20 batch revisions, 100 task states, and 200 messages per snapshot. Previously received batches, messages, and delivery receipts stay in this tab until it is reloaded; older entries reflect their last received state.</dd><dt>Global pause</dt><dd>${snapshot.controls.global_pause ? 'Requested' : 'Off'}</dd></dl></section><section class="context-section"><h3>Reading the board</h3><p class="dialog-intro">Connection freshness, Codex connection, execution, queue, and effective pause are separate signals. A recent contact does not clear a runner error.</p><p class="dialog-intro">Source ready, review passed, build ready, and installed are separate events. Each review or receipt keeps its exact source and artifact. A message is not production authorization.</p></section>`;
    }
    setText($('#context-title'), title); renderInto($('#context-body'), html);
  }
  function taskCard(t) { return `<div class="context-task" data-key="task:${esc(t.batch_id)}:${esc(t.task_id)}:${esc(t.role)}"><div class="row between"><b>${esc(t.task_id)}</b>${badge(TASK_LABELS[t.state] || t.state, t.state === 'blocked' ? 'bad' : t.state.startsWith('awaiting') ? 'warn' : '')}</div><span class="muted">${esc(nameOf(t.role))} · ${esc(t.updated_at)}</span><p>${esc(t.detail || 'No detail supplied.')}</p><button class="link-button" data-task="${esc(t.task_id)}">Inspect task messages ↗</button></div>`; }
  async function dispatch(key, path, body, confirmation, button) {
    if (pending.has(key) || confirmed.has(key) || (confirmation && !confirm(confirmation))) return;
    pending.add(key); render();
    try {
      const result = await api(path, body);
      toast(result.note || 'Confirmed by the board.');
      // A poll already in flight may predate this mutation. Always read again.
      if (loading) await loadPromise;
      confirmed.add(key);
      await refresh();
    } catch (e) { toast(e.message, true); button?.focus({ preventScroll: true }); }
    finally { pending.delete(key); render(); }
  }
  async function copyText(value) {
    const focused = document.activeElement;
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(value);
      else {
        const field = document.createElement('textarea'); field.value = value; field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;width:1px;height:1px';
        (document.querySelector('dialog[open]') || document.body).append(field); field.select();
        const copied = document.execCommand('copy'); field.remove(); focused?.focus({ preventScroll: true });
        if (!copied) throw new Error('Clipboard unavailable. Select and copy the full value in details.');
      }
      toast('Copied full value.');
    } catch (e) { toast(e.message, true); }
  }
  function uuid() {
    const bytes = crypto.getRandomValues(new Uint8Array(16)); bytes[6] = bytes[6] & 15 | 64; bytes[8] = bytes[8] & 63 | 128;
    const h = [...bytes].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  }
  document.addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-close')) { b.closest('dialog').close(); return; }
    if (b.dataset.copy !== undefined) { copyText(b.dataset.copy); return; }
    if (b.dataset.gate) { const g = JSON.parse(b.dataset.gate); dispatch(b.dataset.action, '/v1/messages', gateRequest(g, uuid()), g.prompt + '\n\nCommit ' + g.commit, b); return; }
    if (b.dataset.path) { dispatch(b.dataset.action, b.dataset.path, JSON.parse(b.dataset.body), b.dataset.confirm, b); return; }
    if (b.dataset.batch) { selected = b.dataset.batch; taskFilter = ''; forceLatest = true; $('#navigation-dialog').close(); contextMode = null; render(); return; }
    if (b.dataset.runner) { showContext({ kind: 'runner', role: b.dataset.runner }); return; }
    if (b.dataset.related) { showContext({ kind: 'message', id: b.dataset.related }); return; }
    if (b.dataset.task) { taskFilter = b.dataset.task; forceLatest = true; $('#context').close(); render(); return; }
    switch (b.dataset.ui) {
      case 'compose': showDialog('#composer'); break;
      case 'navigation': $('#navigation-body').append($('#sidebar')); showDialog('#navigation-dialog'); break;
      case 'attention': $('#attention-body').append($('#attention')); showDialog('#attention-dialog'); break;
      case 'brief': case 'tasks': case 'system': showContext({ kind: b.dataset.ui }); break;
      case 'refresh': refresh(); break;
      case 'retry-context': showContext({ kind: contextMode.kind }); break;
      case 'latest': latest(); break;
      case 'signout': if (!fixture) lock(); else toast('Fixture preview has no owner session.'); break;
    }
  });
  $('#navigation-dialog').addEventListener('close', () => $('#sidebar-slot').append($('#sidebar')));
  $('#attention-dialog').addEventListener('close', () => $('#attention-slot').append($('#attention')));
  $('#context').addEventListener('close', () => { contextMode = null; });
  window.addEventListener('resize', () => { if (innerWidth > 1000) $('#navigation-dialog').close(); if (innerWidth > 760) $('#attention-dialog').close(); });
  for (const id of ['#participant-filter', '#type-filter']) $(id).addEventListener('change', () => { forceLatest = true; render(); });
  $('#task-filter').addEventListener('click', () => { taskFilter = ''; forceLatest = true; render(); });
  function readScroll() { if (atEnd()) { unseen = 0; $('#new-activity').hidden = true; } }
  $('#feed-scroll').addEventListener('scroll', readScroll, { passive: true }); window.addEventListener('scroll', readScroll, { passive: true });
  $('#batch-form').addEventListener('submit', async event => {
    event.preventDefault(); const id = $('#batch-id').value.trim(), brief = $('#batch-brief').value;
    if (pending.has('start-batch')) return;
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(id) || brief.trim().length < 20) { $('#batch-error').textContent = 'Use a valid batch ID and a brief of at least 20 characters.'; return; }
    if (!confirm('Start ' + id + ' and wake all three agents?')) return;
    pending.add('start-batch'); $('#start-batch').disabled = true; $('#start-batch').textContent = 'Starting…'; $('#batch-error').textContent = '';
    try {
      const result = await api('/v1/admin/start-batch', { batch_id: id, brief });
      $('#batch-id').value = ''; $('#batch-brief').value = ''; $('#composer').close(); forceLatest = true; toast(`Batch started · revision ${result.revision}`);
      if (loading) await loadPromise;
      selected = `${result.batch_id}/${result.revision}`;
      await refresh();
    } catch (e) { $('#batch-error').textContent = e.message; }
    finally { pending.delete('start-batch'); $('#start-batch').disabled = false; $('#start-batch').textContent = 'Post brief & start all three →'; }
  });
  $('#login-form').addEventListener('submit', event => {
    event.preventDefault(); token = $('#token-input').value.trim(); if (!token) return;
    try { sessionStorage.setItem('rr_admin', token); } catch {}
    $('#token-input').value = ''; $('#login').hidden = true; $('#app').hidden = false; refresh();
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    const feedback = document.createElement('p'); feedback.className = 'dialog-feedback'; feedback.setAttribute('role', 'status'); feedback.hidden = true;
    dialog.querySelector('.dialog-header').after(feedback);
    if (fixture) { const marker = document.createElement('div'); marker.className = 'fixture'; marker.textContent = 'FIXTURE PREVIEW · No live actions'; dialog.prepend(marker); }
  }
  document.body.classList.toggle('fixture-mode', fixture);
  $('#fixture-banner').hidden = !fixture;
  if (token || fixture) { $('#app').hidden = false; refresh(); } else lock();
  setInterval(() => { if (token || fixture) refresh(); }, 10000);
})();
