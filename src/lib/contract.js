'use strict';
// Message contract shared by board, runner, CLI and MCP adapter.
// Scheduling relies ONLY on the validated structured fields here; `body` is context.

const crypto = require('node:crypto');

const SCHEMA_VERSION = 1;
const ROLES = ['server', 'android', 'imac'];
const TYPES = ['request', 'source-ready', 'review-pass', 'changes-required',
  'build-ready', 'installed', 'blocked', 'informational'];
const TASK_STATES = ['received', 'scheduled', 'running', 'awaiting_dependency',
  'awaiting_approval', 'blocked', 'completed', 'stopped'];

const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;

// Crude secret detector: refuse to store things that look like credentials.
const SECRET_PATTERNS = [
  /gh[pousr]_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/, /\bsk-[A-Za-z0-9_-]{20,}/,
  /xox[abpr]-[A-Za-z0-9-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\brr_[a-f0-9]{48,}\b/,
  /AKIA[0-9A-Z]{16}/, /(password|passwd|secret|token)\s*[:=]\s*\S{8,}/i,
];

function looksSecret(s) {
  return typeof s === 'string' && SECRET_PATTERNS.some((re) => re.test(s));
}

function newId() { return crypto.randomUUID(); }
function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex'); }

function isLocalPath(uri) {
  return /^(\/|~|\.\.?\/|file:|[A-Za-z]:\\)/.test(uri);
}

// Validate a message as submitted by a client. `sender` is NOT accepted from the client.
// Returns { ok, errors, msg } where msg is the normalized message (without server fields).
function validateMessage(input) {
  const errors = [];
  const m = input && typeof input === 'object' ? input : {};
  const out = {};
  const req = (k, ok, why) => { if (!ok) errors.push(`${k}: ${why}`); };

  if ('sender' in m) errors.push('sender: must not be supplied; it is derived from credentials');
  out.id = m.id; req('id', typeof m.id === 'string' && UUID.test(m.id), 'UUID required');
  out.schema = m.schema; req('schema', m.schema === SCHEMA_VERSION, `must be ${SCHEMA_VERSION}`);
  out.batch_id = m.batch_id; req('batch_id', typeof m.batch_id === 'string' && SLUG.test(m.batch_id), 'slug required');
  out.manifest_rev = m.manifest_rev; req('manifest_rev', Number.isInteger(m.manifest_rev) && m.manifest_rev > 0, 'positive integer');
  out.task_id = m.task_id ?? null; req('task_id', out.task_id === null || SLUG.test(out.task_id), 'slug or null');
  out.type = m.type; req('type', TYPES.includes(m.type), `one of ${TYPES.join(',')}`);
  out.recipients = m.recipients;
  req('recipients', Array.isArray(m.recipients) && m.recipients.length > 0 &&
    m.recipients.every((r) => ROLES.includes(r)) && new Set(m.recipients).size === m.recipients.length,
    `non-empty list of ${ROLES.join(',')}`);
  out.satisfies = m.satisfies ?? null; req('satisfies', out.satisfies === null || SLUG.test(out.satisfies), 'slug or null');
  out.requested_action = m.requested_action ?? null;
  req('requested_action', out.requested_action === null || (typeof out.requested_action === 'string' && out.requested_action.length <= 500), '<=500 chars');
  out.source = m.source ?? null;
  if (out.source !== null) {
    req('source', typeof out.source === 'object', 'object');
    req('source.repo', typeof out.source.repo === 'string' && out.source.repo.length > 0 && !isLocalPath(out.source.repo), 'remote repo id, not a local path');
    req('source.commit', typeof out.source.commit === 'string' && HEX40.test(out.source.commit), 'full 40-hex commit');
    req('source.ref', out.source.ref === undefined || typeof out.source.ref === 'string', 'string');
    out.source = { repo: out.source.repo, ref: out.source.ref ?? null, commit: out.source.commit };
  }
  out.artifacts = m.artifacts ?? [];
  req('artifacts', Array.isArray(out.artifacts), 'array');
  if (Array.isArray(out.artifacts)) {
    out.artifacts.forEach((a, i) => {
      req(`artifacts[${i}].uri`, a && typeof a.uri === 'string' && !isLocalPath(a.uri), 'retrievable URI, not a local path');
      req(`artifacts[${i}].sha256`, a && typeof a.sha256 === 'string' && HEX64.test(a.sha256), '64-hex sha256');
    });
    out.artifacts = out.artifacts.map((a) => ({ uri: a.uri, sha256: a.sha256, kind: a.kind ?? null }));
  }
  out.evidence = m.evidence ?? [];
  req('evidence', Array.isArray(out.evidence) && out.evidence.length <= 20, 'array (<=20)');
  out.causation_id = m.causation_id ?? null;
  req('causation_id', out.causation_id === null || UUID.test(out.causation_id), 'UUID or null');
  out.execution_id = m.execution_id ?? null;
  req('execution_id', out.execution_id === null || SLUG.test(out.execution_id), 'slug or null');
  out.dedup_key = m.dedup_key; req('dedup_key', typeof m.dedup_key === 'string' && m.dedup_key.length >= 3 && m.dedup_key.length <= 200, '3..200 chars');
  out.body = m.body ?? '';
  req('body', typeof out.body === 'string' && out.body.length <= 4000, 'string <=4000 chars');
  out.client_created_at = m.client_created_at ?? null;

  // Type-specific requirements.
  if (['source-ready', 'review-pass', 'changes-required'].includes(m.type)) {
    req('source', out.source !== null, `required for ${m.type}`);
    req('satisfies', out.satisfies !== null, `required for ${m.type}`);
  }
  if (['build-ready', 'installed'].includes(m.type)) {
    req('artifacts', Array.isArray(out.artifacts) && out.artifacts.length > 0, `required for ${m.type}`);
    req('satisfies', out.satisfies !== null, `required for ${m.type}`);
  }
  const blob = JSON.stringify([out.body, out.evidence, out.requested_action, out.artifacts]);
  if (looksSecret(blob)) errors.push('content looks like it contains a credential; remove it');

  return { ok: errors.length === 0, errors, msg: out };
}

// Content hash used to detect "same id, different content" retries.
function contentHash(msg) {
  const { id, schema, batch_id, manifest_rev, task_id, type, recipients, satisfies, requested_action,
    source, artifacts, evidence, causation_id, execution_id, dedup_key, body } = msg;
  return sha256(JSON.stringify([id, schema, batch_id, manifest_rev, task_id, type, recipients,
    satisfies, requested_action, source, artifacts, evidence, causation_id, execution_id, dedup_key, body]));
}

module.exports = { SCHEMA_VERSION, ROLES, TYPES, TASK_STATES, validateMessage, contentHash,
  newId, sha256, looksSecret, HEX40, UUID, SLUG };
