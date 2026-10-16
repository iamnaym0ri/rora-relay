#!/usr/bin/env node
'use strict';
// Board migration helper: a consistent copy of the board database and a fingerprint to verify it on the new host.
//   node tools/board-snapshot.js snapshot --db <board.sqlite> --out <copy.sqlite>      (board STOPPED first)
//   node tools/board-snapshot.js fingerprint --db <file>                                 (read-only)
//   node tools/board-snapshot.js verify --db <copy.sqlite> --expect <fingerprint.json>   (exit 1 on any difference)
// The copy is made with VACUUM INTO: one transaction, so it includes every committed transaction, also those still
// in the -wal file. The source is opened read-only and is never modified. The fingerprint holds counts, sequence
// numbers, ids and states only: no token hashes, message bodies or blocker text, so it can be printed and shared.
process.removeAllListeners('warning');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const digest = (rows) => sha(JSON.stringify(rows));
const TABLES = ['identities', 'messages', 'deliveries', 'manifests', 'controls', 'runners', 'task_status', 'blockers', 'approvals', 'audit', 'notifications'];

function fingerprint(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  const has = (t) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t));
  const all = (sql, ...a) => db.prepare(sql).all(...a).map((r) => ({ ...r }));
  const fp = {
    integrity: db.prepare('PRAGMA integrity_check').get().integrity_check,
    counts: Object.fromEntries(TABLES.filter(has).map((t) => [t, db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n])),
    sqlite_sequence: has('sqlite_sequence') ? all('SELECT name, seq FROM sqlite_sequence ORDER BY name') : [],
    messages: { max_seq: db.prepare('SELECT MAX(seq) s FROM messages').get().s, ids_digest: digest(all('SELECT seq, id, content_hash FROM messages ORDER BY seq')) },
    // identities: role and lifecycle only; the digest covers the hashes without revealing them
    identities: all('SELECT id, role, created_at, expires_at, revoked_at FROM identities ORDER BY id'),
    identities_hash_digest: digest(all('SELECT id, token_hash FROM identities ORDER BY id')),
    deliveries_by_state: all('SELECT recipient, kind, state, COUNT(*) n FROM deliveries GROUP BY 1,2,3 ORDER BY 1,2,3'),
    deliveries_digest: digest(all('SELECT message_id, recipient, kind, state, delivered_at, received_at, processed_at FROM deliveries ORDER BY message_id, recipient')),
    pending_delivery_max_seq: all("SELECT d.recipient, MIN(m.seq) min_seq, MAX(m.seq) max_seq, COUNT(*) n FROM deliveries d JOIN messages m ON m.id=d.message_id WHERE d.state='pending' GROUP BY 1 ORDER BY 1"),
    manifests: all('SELECT batch_id, revision, status, registered_at, completed_at, stopped_at FROM manifests ORDER BY batch_id, revision'),
    controls: all('SELECT key, value FROM controls ORDER BY key'),
    task_status: all('SELECT batch_id, task_id, role, state, execution_id, updated_at FROM task_status ORDER BY batch_id, task_id, role'),
    blockers: all('SELECT id, key, batch_id, role, created_at, resolved_at FROM blockers ORDER BY id'),
    approvals: all('SELECT id, role, execution_id, decision, delivered_at, closed_at FROM approvals ORDER BY id'),
    notifications: { max_rowid: db.prepare('SELECT MAX(rowid) r FROM notifications').get().r, keys_digest: digest(all('SELECT rowid, key, sent_at FROM notifications ORDER BY rowid')) },
    audit: { max_id: db.prepare('SELECT MAX(id) i FROM audit').get().i },
    runners: all('SELECT role, last_contact FROM runners ORDER BY role'),
  };
  db.close();
  return fp;
}

function compare(a, b, p = '') {
  const diffs = [];
  if (JSON.stringify(a) === JSON.stringify(b)) return diffs;
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffs.push(...compare(a[k], b[k], p ? `${p}.${k}` : k));
    return diffs;
  }
  return [`${p}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`.slice(0, 400)];
}

const cmd = require.main === module ? process.argv[2] : null;
if (cmd === null) {
  // required as a module
} else if (cmd === 'snapshot') {
  const src = arg('db'); const out = arg('out');
  if (!src || !out) throw new Error('snapshot --db <board.sqlite> --out <copy.sqlite>');
  if (fs.existsSync(out)) throw new Error(`${out} exists; refusing to overwrite`);
  const db = new DatabaseSync(src, { readOnly: true });
  db.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
  db.close();
  try { fs.chmodSync(out, 0o600); } catch {}
  const fp = fingerprint(out);
  const res = { snapshot: out, bytes: fs.statSync(out).size, sha256: sha(fs.readFileSync(out)), fingerprint: fp, source_fingerprint_matches: compare(fp, fingerprint(src)) };
  process.stdout.write(JSON.stringify(res, null, 2) + '\n');
  if (fp.integrity !== 'ok' || res.source_fingerprint_matches.length) process.exit(1);
} else if (cmd === 'fingerprint') {
  process.stdout.write(JSON.stringify(fingerprint(arg('db')), null, 2) + '\n');
} else if (cmd === 'verify') {
  const exp = JSON.parse(fs.readFileSync(arg('expect'), 'utf8'));
  const want = exp.fingerprint || exp;
  const got = fingerprint(arg('db'));
  const diffs = compare(got, want);
  process.stdout.write(JSON.stringify({ db: arg('db'), sha256: sha(fs.readFileSync(arg('db'))), integrity: got.integrity, differences: diffs }, null, 2) + '\n');
  process.exit(diffs.length || got.integrity !== 'ok' ? 1 : 0);
} else {
  console.error('usage: board-snapshot.js snapshot|fingerprint|verify ...'); process.exit(2);
}

module.exports = { fingerprint, compare };
