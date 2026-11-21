'use strict';
// Agent-facing operations shared by the MCP adapter and the CLI.
process.removeAllListeners('warning');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { BoardClient, publish } = require('./lib/client');

function localExecution(cfg, executionId) {
  if (!executionId) return null;
  const f = path.join(cfg.state_dir, 'runner.sqlite');
  if (!fs.existsSync(f)) return null;
  const db = new DatabaseSync(f, { readOnly: true });
  try {
    const ex = db.prepare('SELECT batch_id, manifest_rev, task_id, trigger_id FROM executions WHERE id=?').get(executionId) || null;
    const rc = ex && db.prepare('SELECT v FROM kv WHERE k=?').get(`retry_context:${executionId}`);
    if (ex) ex.retry = rc ? JSON.parse(rc.v) : null;
    return ex;
  } finally { db.close(); }
}

async function postMessage(cfg, a) {
  const client = new BoardClient(cfg);
  const ex = localExecution(cfg, a.execution_id);
  const fields = Object.assign({}, a, {
    batch_id: a.batch_id || (ex && ex.batch_id),
    manifest_rev: a.manifest_rev || (ex && ex.manifest_rev),
    task_id: a.task_id || (ex && ex.task_id) || null,
    causation_id: a.causation_id || (ex && ex.trigger_id) || null,
  });
  if (!fields.batch_id || !fields.manifest_rev) return { status: 'rejected', errors: ['batch_id and manifest_rev are required (or pass the execution_id from your prompt)'] };
  return publish(cfg, client, fields);
}

async function readInbox(cfg, a) {
  const r = await new BoardClient(cfg).inbox(Number(a.after || 0), 0);
  return r.messages.slice(-(a.limit || 30)).map((m) => ({ seq: m.seq, id: m.id, sender: m.sender, type: m.type, recipients: m.recipients,
    batch_id: m.batch_id, task_id: m.task_id, satisfies: m.satisfies, source: m.source, requested_action: m.requested_action, body: m.body, created_at: m.created_at }));
}

async function acknowledge(cfg, a) {
  if (!['received', 'processed'].includes(a.stage || 'received')) throw new Error('stage must be received|processed');
  await new BoardClient(cfg).ack(a.message_id, a.stage || 'received', a.note);
  return { ok: true, note: 'acknowledgment records receipt/processing only; it is not task success' };
}

async function setTaskStatus(cfg, a) {
  const ex = localExecution(cfg, a.execution_id);
  return new BoardClient(cfg).taskStatus({ batch_id: a.batch_id || (ex && ex.batch_id), task_id: a.task_id || (ex && ex.task_id), state: a.state, execution_id: a.execution_id, detail: a.detail });
}

async function updatePinboard(cfg, a) {
  const ex = localExecution(cfg, a.execution_id);
  const batch = a.batch_id || (ex && ex.batch_id);
  if (!batch) return { status: 'rejected', errors: ['pass the execution_id from your prompt'] };
  try { return await new BoardClient(cfg).req('POST', '/v1/pinboard/progress', { batch_id: batch, execution_id: a.execution_id, items: a.items || [] }); }
  catch (e) { return { status: 'rejected', error: e.message, details: e.body && e.body.details }; }
}

// Pause/stop/board check immediately before a side effect (build, install, deploy).
async function checkGo(cfg, a) {
  const action = String(a.action || '');
  // Production-like actions are refused unless the batch manifest carries the owner's standing release approval for
  // this machine's role and this exact action (production.standing_release), and the task lists it.
  const prodLike = /prod|production|deploy/i.test(action);
  const prodDenied = { go: false, reason: 'production deployment is never authorized through rora-relay unless the batch manifest carries a standing release approval from the owner for this role and action; use the separate production approval path' };
  let standing = null;
  let c;
  try { c = await new BoardClient(cfg).controls(); } catch (e) { return { go: false, reason: `board unreachable (${e.message}); do not start new side effects` }; }
  if (c.paused) return { go: false, reason: 'owner pause is in effect; checkpoint and end your turn' };
  const ex = localExecution(cfg, a.execution_id);
  if (ex) {
    const b = (c.batches || []).find((x) => x.batch_id === ex.batch_id);
    if (!b || b.status !== 'active') return { go: false, reason: `batch ${ex.batch_id} is ${b ? b.status : 'unknown'}` };
    if (b.revision !== ex.manifest_rev) return { go: false, reason: `this execution belongs to revision ${ex.manifest_rev}; the active revision is ${b.revision}` };
    const m = (await new BoardClient(cfg).manifest(ex.batch_id, ex.manifest_rev)).manifest;
    const task = m.tasks.find((t) => t.id === ex.task_id);
    const allowed = (task && task.allowed_side_effects) || [];
    if (prodLike) {
      const sr = m.production && m.production.standing_release;
      if (!sr || sr.role !== cfg.role || !(sr.actions || []).includes(action)) return prodDenied;
      standing = sr;
    }
    if (!allowed.includes(action)) return { go: false, reason: `action "${action}" is not in task ${ex.task_id}.allowed_side_effects ${JSON.stringify(allowed)}` };
    // Owner retry after a previous attempt that may have had side effects: no blind replay of a build/install.
    if (ex.retry && ex.retry.side_effects !== 0 && String(a.state_verified || '').trim().length < 20)
      return { go: false, reason: `owner retry of an attempt with ${ex.retry.side_effects} recorded side-effect item(s): inspect the actual current state first (device installed build and app data, remote commits), then call check_go again with state_verified describing what you found; skip anything already done` };
  } else return prodLike ? prodDenied : { go: false, reason: 'pass the execution_id from your prompt so the action can be checked against the task' };
  return { go: true, reason: standing ? `the owner's standing release approval (${standing.approved_by}) covers ${action} for ${cfg.role} in this task` : 'not paused, batch active, action allowed for this task' };
}

module.exports = { postMessage, readInbox, acknowledge, setTaskStatus, checkGo, updatePinboard };
