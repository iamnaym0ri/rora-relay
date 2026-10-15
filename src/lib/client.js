'use strict';
// Board HTTP client + durable local outbox. Used by runner, CLI and MCP adapter on each machine.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { validateMessage, newId, SCHEMA_VERSION } = require('./contract');

const expand = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

function loadConfig(file) {
  const f = expand(file || process.env.RELAY_CONFIG || '~/.config/rora-relay/config.json');
  const cfg = JSON.parse(fs.readFileSync(f, 'utf8'));
  cfg._file = f;
  cfg.state_dir = expand(cfg.state_dir || '~/.local/state/rora-relay');
  fs.mkdirSync(cfg.state_dir, { recursive: true, mode: 0o700 });
  const tokFile = expand(cfg.token_file || path.join(path.dirname(f), 'token'));
  if (process.platform !== 'win32' && fs.existsSync(tokFile)) {
    const mode = fs.statSync(tokFile).mode & 0o077;
    if (mode) throw new Error(`${tokFile} is readable by group/others; run: chmod 600 ${tokFile}`);
  }
  cfg._token = (process.env.RELAY_TOKEN || (fs.existsSync(tokFile) ? fs.readFileSync(tokFile, 'utf8') : '')).trim();
  if (!cfg._token) throw new Error(`no credential: put this machine's token in ${tokFile} (chmod 600)`);
  return cfg;
}

class BoardClient {
  constructor(cfg) { this.url = cfg.board_url.replace(/\/$/, ''); this.token = cfg._token; this.cfg = cfg; }
  async req(method, p, body, timeoutMs = 15000) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch(this.url + p, { method, signal: ctl.signal,
        headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(`${r.status} ${j.error || ''} ${j.details ? JSON.stringify(j.details) : ''}`.trim()); e.status = r.status; e.body = j; throw e; }
      return j;
    } finally { clearTimeout(t); }
  }
  inbox(after, wait) { return this.req('GET', `/v1/inbox?after=${after}&wait=${wait}`, null, (wait + 15) * 1000); }
  post(msg) { return this.req('POST', '/v1/messages', msg); }
  ack(id, stage, note) { return this.req('POST', `/v1/messages/${id}/ack`, { stage, note }); }
  heartbeat(state) { return this.req('POST', '/v1/runner/heartbeat', { state }); }
  controls() { return this.req('GET', '/v1/controls'); }
  manifest(batch, revision) { return this.req('GET', `/v1/manifests?batch=${encodeURIComponent(batch)}${revision ? `&revision=${revision}` : ''}`); }
  taskStatus(s) { return this.req('POST', '/v1/tasks/status', s); }
  blocker(b) { return this.req('POST', '/v1/blockers', b); }
}

// 401 = token being rotated, 408/429 = transient: keep the message queued instead of dropping it.
const RETRYABLE = new Set([401, 408, 429]);

// ---- Outbox: a message is durable on local disk BEFORE network publication. Retries reuse the same id. ----
function outboxDir(cfg) { const d = path.join(cfg.state_dir, 'outbox'); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; }
function safeName(s) { return s.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120); }

// Build a message from friendly fields; reuse id if this dedup_key was already spooled/sent.
function prepareMessage(cfg, f) {
  const dir = outboxDir(cfg);
  const key = f.dedup_key || [f.batch_id, f.task_id, f.type, f.satisfies, f.source && f.source.commit, f.execution_id].filter(Boolean).join(':');
  const file = path.join(dir, safeName(`${f.batch_id}__${key}`) + '.json');
  if (fs.existsSync(file)) {
    const prev = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { msg: prev.msg, file, existing: prev.state };
  }
  const msg = {
    id: newId(), schema: SCHEMA_VERSION, batch_id: f.batch_id, manifest_rev: Number(f.manifest_rev), task_id: f.task_id ?? null,
    type: f.type, recipients: f.recipients, satisfies: f.satisfies ?? null, requested_action: f.requested_action ?? null,
    source: f.source ?? null, artifacts: f.artifacts ?? [], evidence: f.evidence ?? [], causation_id: f.causation_id ?? null,
    execution_id: f.execution_id ?? null, dedup_key: key, body: f.body ?? '', client_created_at: new Date().toISOString(),
  };
  return { msg, file, existing: null };
}

function spool(file, msg, state, extra) {
  // The MCP adapter and the runner are separate processes that can spool the same message at once;
  // a shared tmp path let their writes interleave into an unparsable file that wedged the runner loop.
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(Object.assign({ msg, state, updated_at: new Date().toISOString() }, extra || {})), { mode: 0o600 });
  // Windows FlushFileBuffers needs a writable handle (EPERM on 'r'); keep the verified read-only open elsewhere.
  const fd = fs.openSync(tmp, process.platform === 'win32' ? 'r+' : 'r'); fs.fsyncSync(fd); fs.closeSync(fd);
  fs.renameSync(tmp, file);
}

// Validate, spool durably, then try to publish. Returns {status:'published'|'queued'|'rejected', ...}.
async function publish(cfg, client, fields) {
  const { msg, file, existing } = prepareMessage(cfg, fields);
  if (existing === 'published') return { status: 'published', id: msg.id, note: 'already published (same dedup key)' };
  if (existing === 'rejected') return { status: 'rejected', id: msg.id, note: 'previously rejected; change the dedup key after fixing' };
  const v = validateMessage(msg);
  if (!v.ok) return { status: 'rejected', errors: v.errors };
  spool(file, msg, 'pending');
  try {
    const r = await client.post(msg);
    spool(file, msg, 'published', { seq: r.seq, duplicate: r.duplicate });
    return { status: 'published', id: r.id, seq: r.seq, duplicate: r.duplicate };
  } catch (e) {
    if (e.status && e.status >= 400 && e.status < 500 && !RETRYABLE.has(e.status)) {
      spool(file, msg, 'rejected', { error: e.message });
      return { status: 'rejected', id: msg.id, error: e.message };
    }
    return { status: 'queued', id: msg.id, note: 'board unreachable; the local runner will deliver it with the same id' };
  }
}

async function flushOutbox(cfg, client) {
  const dir = outboxDir(cfg); const results = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const file = path.join(dir, f);
    const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (rec.state !== 'pending') continue;
    try { const r = await client.post(rec.msg); spool(file, rec.msg, 'published', { seq: r.seq }); results.push({ id: rec.msg.id, ok: true }); }
    catch (e) {
      if (e.status && e.status >= 400 && e.status < 500 && !RETRYABLE.has(e.status)) { spool(file, rec.msg, 'rejected', { error: e.message }); results.push({ id: rec.msg.id, ok: false, error: e.message }); }
      else break; // still offline
    }
  }
  return results;
}

function pendingOutbox(cfg, executionId) {
  const dir = outboxDir(cfg);
  return fs.readdirSync(dir).filter((x) => x.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    .filter((r) => r.state === 'pending' && (!executionId || r.msg.execution_id === executionId));
}

module.exports = { loadConfig, BoardClient, publish, flushOutbox, pendingOutbox, prepareMessage, expand };
