'use strict';
// Batch manifest validation and deterministic dependency-gate evaluation.
// Used by runners (task eligibility) and the board (post authority, batch completion).

const { ROLES, TYPES, SLUG, sha256 } = require('./contract');

const GATING_TYPES = TYPES.filter((t) => t !== 'informational');

function validateManifest(m) {
  const e = [];
  const need = (ok, why) => { if (!ok) e.push(why); };
  need(m && typeof m === 'object', 'manifest must be an object');
  if (!m || typeof m !== 'object') return e;
  need(!/TODO-OWNER/.test(JSON.stringify(m)), 'manifest still contains TODO-OWNER placeholders; only an owner-approved manifest can be registered');
  need(typeof m.batch_id === 'string' && SLUG.test(m.batch_id), 'batch_id slug');
  need(Number.isInteger(m.revision) && m.revision > 0, 'revision positive integer');
  for (const k of ['objectives', 'acceptance_checks', 'exclusions']) need(Array.isArray(m[k]) && m[k].length > 0, `${k}: non-empty array`);
  need(m.roles && typeof m.roles === 'object', 'roles object');
  for (const [r, def] of Object.entries(m.roles || {})) {
    need(ROLES.includes(r), `roles.${r}: unknown role`);
    need(Array.isArray(def.may_post) && def.may_post.every((t) => TYPES.includes(t)), `roles.${r}.may_post: list of types`);
    need(Array.isArray(def.capabilities), `roles.${r}.capabilities: array`);
    need(typeof def.worktree === 'string', `roles.${r}.worktree: label of the authorized worktree`);
  }
  need(m.sources && typeof m.sources === 'object', 'sources: map of source name -> authoritative role');
  for (const [s, r] of Object.entries(m.sources || {})) need(ROLES.includes(r), `sources.${s}: unknown role ${r}`);
  need(m.production && m.production.allowed === false, 'production.allowed must be false (production approvals stay separate)');
  // standing_release: the owner's standing approval for ONE role to run named production release actions (for example
  // a website deploy) in this batch's tasks that list them in allowed_side_effects; check_go enforces it.
  const sr = m.production && m.production.standing_release;
  if (sr !== undefined) {
    need(sr && ROLES.includes(sr.role), 'production.standing_release.role: a defined role');
    need(sr && Array.isArray(sr.actions) && sr.actions.length > 0 && sr.actions.every((a) => SLUG.test(String(a))), 'production.standing_release.actions: non-empty list of action slugs');
    need(sr && typeof sr.approved_by === 'string' && sr.approved_by.length >= 10, 'production.standing_release.approved_by: who approved it and when');
  }
  need(m.auto_dispatch === undefined || typeof m.auto_dispatch === 'boolean', 'auto_dispatch: boolean');
  need(m.request_dispatch === undefined || m.request_dispatch === 'each', 'request_dispatch: "each" or absent');
  need(m.owner_alerts === undefined || m.owner_alerts === 'coordinator', 'owner_alerts: "coordinator" or absent');
  const b = m.budgets || {};
  for (const k of ['max_turns_per_role', 'turn_timeout_minutes', 'max_attempts', 'max_cycles']) need(Number.isInteger(b[k]) && b[k] > 0, `budgets.${k} positive integer`);
  need(Array.isArray(m.tasks) && m.tasks.length > 0, 'tasks non-empty');
  const ids = new Set();
  for (const t of m.tasks || []) {
    need(SLUG.test(t.id || ''), `task id slug: ${t.id}`);
    need(!ids.has(t.id), `duplicate task ${t.id}`); ids.add(t.id);
    need(ROLES.includes(t.owner) && m.roles[t.owner], `task ${t.id}: owner must be a defined role`);
    need(typeof t.capability === 'string' && (m.roles[t.owner]?.capabilities || []).includes(t.capability), `task ${t.id}: capability ${t.capability} not granted to ${t.owner}`);
    need(typeof t.instructions === 'string' && t.instructions.length > 0, `task ${t.id}: instructions`);
    need(Array.isArray(t.requires) && t.requires.length > 0, `task ${t.id}: requires non-empty (informational events never trigger work)`);
    for (const rq of t.requires || []) checkReq(rq, m, `task ${t.id}`, need);
    need(Array.isArray(t.produces) && t.produces.length > 0, `task ${t.id}: produces non-empty`);
    for (const p of t.produces || []) {
      need(TYPES.includes(p.type) && p.type !== 'informational', `task ${t.id}: produces type ${p.type}`);
      need((m.roles[t.owner]?.may_post || []).includes(p.type), `task ${t.id}: owner may not post ${p.type}`);
    }
  }
  need(m.completion && Array.isArray(m.completion.requires) && m.completion.requires.length > 0, 'completion.requires non-empty');
  for (const rq of m.completion?.requires || []) checkReq(rq, m, 'completion', need);
  return e;
}

function checkReq(rq, m, where, need) {
  need(GATING_TYPES.includes(rq.type), `${where}: requirement type ${rq.type} cannot gate work`);
  need(ROLES.includes(rq.from) || (rq.from === 'owner' && rq.type === 'request'), `${where}: requirement from ${rq.from}`);
  need(SLUG.test(rq.satisfies || ''), `${where}: requirement satisfies`);
  if (rq.bind_to) need(m.sources && m.sources[rq.bind_to], `${where}: bind_to ${rq.bind_to} is not a registered source`);
  if (rq.artifact_of) checkReq(rq.artifact_of, m, `${where} artifact_of`, need);
  for (const o of rq.newer_than || []) need(rq.bind_to && m.sources && m.sources[o], `${where}: newer_than ${o} needs bind_to and a registered source`);
  if (rq.type === 'source-ready') need(m.sources && m.sources[rq.satisfies] === rq.from, `${where}: source-ready ${rq.satisfies} must come from its registered source role`);
}

// messages: board messages (already server-validated), any order. Only same batch+rev count.
function makeView(manifest, messages) {
  const ms = messages
    .filter((x) => x.batch_id === manifest.batch_id && x.manifest_rev === manifest.revision && GATING_TYPES.includes(x.type))
    .filter((x) => (x.sender === 'owner' ? x.type === 'request' : (manifest.roles[x.sender]?.may_post || []).includes(x.type))) // authority re-check
    .sort((a, b) => a.seq - b.seq);

  // Current commit of each registered source: latest source-ready from its authoritative role.
  const latestSource = (name) => {
    let c = null;
    for (const x of ms) if (x.type === 'source-ready' && x.satisfies === name && x.sender === manifest.sources[name]) c = x;
    return c;
  };
  const commitOf = (name) => { const c = latestSource(name); return c ? c.source.commit : null; };

  // Resolve one requirement. The LATEST message from `from` for `satisfies` (bound to the current
  // source commit, if bind_to) must have the required type. A newer changes-required overrides an
  // older review-pass; a review of an old commit is stale and ignored.
  const resolve = (rq) => {
    let bind = null;
    if (rq.bind_to) {
      bind = commitOf(rq.bind_to);
      if (!bind) return { ok: false, why: `awaiting ${rq.bind_to} source` };
      // newer_than: the bound source must have been published after the latest of these sources
      // (e.g. the client commit must postdate the server work it is supposed to incorporate).
      for (const other of rq.newer_than || []) {
        const o = latestSource(other); const mine = latestSource(rq.bind_to);
        if (o && mine.seq < o.seq) return { ok: false, why: `awaiting ${rq.bind_to} that incorporates the latest ${other}` };
      }
    }
    let latest = null;
    for (const x of ms) {
      if (x.sender !== rq.from || x.satisfies !== rq.satisfies) continue;
      if (rq.type === 'source-ready' && x.type !== 'source-ready') continue;
      if (bind && (!x.source || x.source.commit !== bind)) continue;
      latest = x;
    }
    if (!latest) return { ok: false, why: `awaiting ${rq.type} ${rq.satisfies} from ${rq.from}${bind ? ' @' + bind.slice(0, 10) : ''}` };
    if (latest.type !== rq.type) return { ok: false, why: `latest ${rq.satisfies} from ${rq.from} is ${latest.type}` };
    if (rq.artifact_of) {
      // artifact_of: a full requirement object, e.g. {type:'build-ready', from:'android', satisfies:'android-build', bind_to:'combined-source'}
      const src = resolve(rq.artifact_of);
      const want = src && src.msg ? new Set(src.msg.artifacts.map((a) => a.sha256)) : null;
      if (!want || !latest.artifacts.some((a) => want.has(a.sha256))) return { ok: false, why: `${rq.satisfies} does not reference the ${rq.artifact_of} artifact` };
    }
    return { ok: true, msg: latest };
  };

  return { ms, commitOf, latestSource, resolve };
}

// Owner gates whose bound source now exists but the owner has not confirmed yet (e.g. "backend live" after a
// production deploy that only the owner may do). Shown on the dashboard as a button.
function pendingOwnerGates(manifest, messages) {
  const view = makeView(manifest, messages); const out = [];
  for (const t of manifest.tasks) for (const rq of t.requires) {
    if (rq.from !== 'owner' || !rq.bind_to) continue;
    const commit = view.commitOf(rq.bind_to); if (!commit) continue;
    if (view.resolve(rq).ok) continue;
    const srcMsg = view.ms.filter((x) => x.type === 'source-ready' && x.satisfies === rq.bind_to && x.source && x.source.commit === commit).pop();
    if (!out.some((g) => g.satisfies === rq.satisfies && g.commit === commit)) out.push({ batch_id: manifest.batch_id, revision: manifest.revision, satisfies: rq.satisfies, bind_to: rq.bind_to, commit, repo: srcMsg.source.repo, ref: srcMsg.source.ref, message_id: srcMsg.id, prompt: rq.owner_prompt || `Confirm ${rq.satisfies} for ${rq.bind_to} ${commit.slice(0, 12)}` });
  }
  return out;
}

function evalReqs(view, reqs) {
  const inputs = []; const missing = [];
  for (const rq of reqs) {
    const r = view.resolve(rq);
    if (r.ok) inputs.push({ req: rq, msg: r.msg }); else missing.push(r.why);
  }
  return { ok: missing.length === 0, inputs, missing };
}

// Semantic key: same task + same satisfied inputs (by commit/artifact, not message id) => same work.
// With request_dispatch "each" (manifest), every owner/coordinator request is its own work: its message id joins the key,
// so a second request for the same task runs again instead of being skipped as done.
function semanticKey(taskId, inputs, opts = {}) {
  const parts = inputs.map(({ req, msg }) => [req.satisfies, msg.type, msg.source ? msg.source.commit : null,
    (msg.artifacts || []).map((a) => a.sha256).sort(), ...(opts.eachRequest && msg.type === 'request' ? [msg.id] : [])]);
  return `${taskId}:${sha256(JSON.stringify(parts)).slice(0, 24)}`;
}

function evaluateTasks(manifest, messages, role) {
  const view = makeView(manifest, messages);
  return manifest.tasks.filter((t) => !role || t.owner === role).map((t) => {
    const r = evalReqs(view, t.requires);
    if (!r.ok) return { task: t, eligible: false, missing: r.missing };
    const trigger = r.inputs.reduce((a, b) => (b.msg.seq > a.msg.seq ? b : a)).msg;
    return { task: t, eligible: true, inputs: r.inputs, trigger, key: semanticKey(t.id, r.inputs, { eachRequest: manifest.request_dispatch === 'each' }) };
  });
}

function evaluateCompletion(manifest, messages) {
  const view = makeView(manifest, messages);
  return evalReqs(view, manifest.completion.requires);
}

module.exports = { validateManifest, evaluateTasks, evaluateCompletion, pendingOwnerGates, semanticKey, GATING_TYPES };
