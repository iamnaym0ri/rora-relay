#!/usr/bin/env node
'use strict';
// rora-relay board: one small private HTTP service + one SQLite file.
// Usage:
//   node src/board.js serve  --db <path> --bind <tailscale-ip> [--port 7311]
//   node src/board.js enroll <server|android|imac|admin> --db <path> [--days N]   (prints token ONCE)
//   node src/board.js revoke <role> --db <path>
//   node src/board.js identities --db <path>
process.removeAllListeners('warning');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { ROLES, TASK_STATES, validateMessage, contentHash, sha256, looksSecret, SLUG } = require('./lib/contract');
const { validateManifest, evaluateCompletion, pendingOwnerGates } = require('./lib/gates');

const OWNER = 'owner';
// The batch coordinator (a separate supervising session): reads everything, keeps the pinboard, sets standing
// directives and reviews dispatches (approve, hold for a bounded time, attach a note). Since 21 Nov 2026 it also acts
// for the owner: every admin endpoint (manifests, pause, retry, cycles, approvals, blockers, start/stop) and posting
// request/informational messages in the owner's name. It never posts another agent's message types.
const COORD = 'coordinator';
const PIN_STATES = ['open', 'in_progress', 'implemented', 'verified', 'done', 'deferred'];
const AGENT_PIN_STATES = ['in_progress', 'implemented', 'verified']; // 'done'/'deferred'/'open' are the owner's or coordinator's call
const REVIEW_WINDOW_S = 120;   // how long a runner keeps asking for a quick decision before moving on to other work
const COORD_LIVE_MS = 5 * 60e3; // with no coordinator contact for this long, pending and deferred dispatches proceed (fail open)
// The coordinator decides WHEN work runs: while it is live, a dispatch starts only on its approval. "defer" keeps the
// execution queued (a newer input supersedes it, so a later run takes all inputs together); "hold" is a timed defer.

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
}
function flag(name) { return process.argv.includes(`--${name}`); }
const now = () => new Date().toISOString();

function openDb(file) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  // The identity CLI (enroll/revoke) writes while the board service is live; wait for its lock instead of failing.
  db.exec('PRAGMA busy_timeout=5000');
  db.exec(`
    PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS identities (
      id INTEGER PRIMARY KEY, role TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL, expires_at TEXT, revoked_at TEXT);
    CREATE TABLE IF NOT EXISTS messages (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, content_hash TEXT NOT NULL,
      sender TEXT NOT NULL, batch_id TEXT NOT NULL, manifest_rev INTEGER NOT NULL, task_id TEXT,
      type TEXT NOT NULL, satisfies TEXT, dedup_key TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL,
      UNIQUE(sender, batch_id, manifest_rev, dedup_key));
    CREATE TABLE IF NOT EXISTS deliveries (
      message_id TEXT NOT NULL, recipient TEXT NOT NULL, kind TEXT NOT NULL,
      state TEXT NOT NULL, delivered_at TEXT, received_at TEXT, processed_at TEXT, note TEXT,
      PRIMARY KEY (message_id, recipient));
    CREATE TABLE IF NOT EXISTS manifests (
      batch_id TEXT NOT NULL, revision INTEGER NOT NULL, json TEXT NOT NULL, status TEXT NOT NULL,
      registered_at TEXT NOT NULL, completed_at TEXT, stopped_at TEXT, PRIMARY KEY (batch_id, revision));
    CREATE TABLE IF NOT EXISTS controls (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS runners (role TEXT PRIMARY KEY, last_contact TEXT NOT NULL, state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS task_status (
      batch_id TEXT NOT NULL, task_id TEXT NOT NULL, role TEXT NOT NULL, state TEXT NOT NULL,
      execution_id TEXT, detail TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (batch_id, task_id, role));
    CREATE TABLE IF NOT EXISTS blockers (
      id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, batch_id TEXT, role TEXT NOT NULL, text TEXT NOT NULL,
      required_action TEXT NOT NULL, created_at TEXT NOT NULL, resolved_at TEXT, notified_at TEXT);
    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY, role TEXT NOT NULL, request_key TEXT NOT NULL UNIQUE, request_id TEXT NOT NULL,
      execution_id TEXT NOT NULL, batch_id TEXT, task_id TEXT, method TEXT NOT NULL, summary TEXT NOT NULL,
      created_at TEXT NOT NULL, decision TEXT, decided_at TEXT, delivered_at TEXT, closed_at TEXT, closed_reason TEXT);
    CREATE TABLE IF NOT EXISTS pin_items (batch_id TEXT NOT NULL, item_id TEXT NOT NULL, section TEXT, title TEXT NOT NULL,
      owners TEXT NOT NULL, state TEXT NOT NULL, note TEXT, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL, PRIMARY KEY (batch_id, item_id));
    CREATE TABLE IF NOT EXISTS pin_history (id INTEGER PRIMARY KEY, batch_id TEXT NOT NULL, item_id TEXT NOT NULL, state TEXT NOT NULL,
      note TEXT, by TEXT NOT NULL, execution_id TEXT, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS directives (id INTEGER PRIMARY KEY, batch_id TEXT NOT NULL, role TEXT, text TEXT NOT NULL,
      created_by TEXT NOT NULL, created_at TEXT NOT NULL, retired_at TEXT);
    CREATE TABLE IF NOT EXISTS dispatch_reviews (execution_id TEXT PRIMARY KEY, role TEXT NOT NULL, batch_id TEXT NOT NULL, task_id TEXT NOT NULL,
      summary TEXT, requested_at TEXT NOT NULL, decision TEXT, note TEXT, hold_until TEXT, decided_by TEXT, decided_at TEXT);
    CREATE TABLE IF NOT EXISTS exec_tasks (role TEXT NOT NULL, execution_id TEXT NOT NULL, batch_id TEXT NOT NULL, task_id TEXT NOT NULL,
      PRIMARY KEY (role, execution_id));
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT);
    CREATE TABLE IF NOT EXISTS notifications (key TEXT PRIMARY KEY, kind TEXT NOT NULL, alarm INTEGER NOT NULL, batch_id TEXT, title TEXT NOT NULL,
      short TEXT NOT NULL, full TEXT NOT NULL, ref TEXT, blocker_id INTEGER, created_at TEXT NOT NULL, sent_at TEXT, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT);
  `);
  // Additive column for automatic resolution (older board files gain it on first open; NULL for manual resolution).
  if (!db.prepare('PRAGMA table_info(blockers)').all().some((c) => c.name === 'resolved_reason')) db.exec('ALTER TABLE blockers ADD COLUMN resolved_reason TEXT');
  return db;
}

// ---------------- identity CLI (run locally on the server; requires shell access = owner) ----------------
function cliIdentity(cmd) {
  const db = openDb(arg('db', './data/board.sqlite'));
  if (cmd === 'enroll') {
    const role = process.argv[3];
    if (![...ROLES, 'admin', COORD].includes(role)) throw new Error(`role must be one of ${[...ROLES, 'admin', COORD]}`);
    const days = arg('days');
    const token = 'rr_' + crypto.randomBytes(32).toString('hex');
    db.prepare('UPDATE identities SET revoked_at=? WHERE role=? AND revoked_at IS NULL').run(now(), role); // rotation
    db.prepare('INSERT INTO identities(role, token_hash, created_at, expires_at) VALUES (?,?,?,?)')
      .run(role, sha256(token), now(), days ? new Date(Date.now() + Number(days) * 864e5).toISOString() : null);
    db.prepare('INSERT INTO audit(at,actor,action,detail) VALUES (?,?,?,?)').run(now(), 'local-shell', 'enroll', role);
    const out = arg('out');
    if (out) { fs.writeFileSync(out, token + '\n', { mode: 0o600 }); console.log(`token for ${role} written to ${out} (mode 600). Previous ${role} token revoked.`); }
    else { process.stdout.write(token + '\n'); console.error(`(token for ${role} shown once; previous ${role} token revoked)`); }
  } else if (cmd === 'revoke') {
    const role = process.argv[3];
    const r = db.prepare('UPDATE identities SET revoked_at=? WHERE role=? AND revoked_at IS NULL').run(now(), role);
    db.prepare('INSERT INTO audit(at,actor,action,detail) VALUES (?,?,?,?)').run(now(), 'local-shell', 'revoke', role);
    console.log(`revoked ${r.changes} active token(s) for ${role}`);
  } else if (cmd === 'identities') {
    for (const r of db.prepare('SELECT role, created_at, expires_at, revoked_at FROM identities ORDER BY id').all()) console.log(JSON.stringify(r));
  }
}

// ---------------- board service ----------------
// notify: { detail: 'minimal' | 'full', dashboardUrl, fetch } — owner alerts go to `webhook` (ntfy-style plain-text POST).
function createBoard({ db, webhook, notify: notifyOpts }) {
  const N = Object.assign({ detail: 'minimal', dashboardUrl: null, fetch: (...a) => fetch(...a) }, notifyOpts || {});
  const waiters = new Set();
  const audit = (actor, action, detail) => db.prepare('INSERT INTO audit(at,actor,action,detail) VALUES (?,?,?,?)').run(now(), actor, action, JSON.stringify(detail ?? null));
  const getControl = (k, d) => { const r = db.prepare('SELECT value FROM controls WHERE key=?').get(k); return r ? JSON.parse(r.value) : d; };
  const setControl = (k, v) => db.prepare('INSERT INTO controls(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at').run(k, JSON.stringify(v), now());

  function authenticate(req) {
    const h = req.headers.authorization || '';
    const m = /^Bearer (\S+)$/.exec(h);
    if (!m) return null;
    const row = db.prepare('SELECT role, expires_at, revoked_at FROM identities WHERE token_hash=?').get(sha256(m[1]));
    if (!row || row.revoked_at) return null;
    if (row.expires_at && Date.parse(row.expires_at) < Date.now()) return null;
    return row.role; // 'server' | 'android' | 'imac' | 'admin'
  }

  const activeManifest = (batch) => {
    const r = db.prepare("SELECT json, status FROM manifests WHERE batch_id=? ORDER BY revision DESC LIMIT 1").get(batch);
    return r ? { manifest: JSON.parse(r.json), status: r.status } : null;
  };
  const allMessages = (batch) => db.prepare('SELECT seq, json FROM messages WHERE batch_id=? ORDER BY seq').all(batch)
    .map((r) => Object.assign(JSON.parse(r.json), { seq: r.seq }));

  function raiseBlocker({ key, batch_id, role, text, required_action }) {
    if (looksSecret(text) || looksSecret(required_action)) throw httpErr(400, 'blocker text looks like it contains a credential');
    const ex = db.prepare('SELECT * FROM blockers WHERE key=?').get(key);
    if (ex && !ex.resolved_at) return { id: ex.id, duplicate: true };
    // A late re-delivery (runner outbox after an outage) of a blocker the state has already made irrelevant stays cleared.
    if (ex && ex.resolved_reason && ex.resolved_reason !== 'owner' && blockerIrrelevant(Object.assign({}, ex, { text }))) return { id: ex.id, duplicate: true, auto_resolved: ex.resolved_reason };
    if (ex) db.prepare('UPDATE blockers SET resolved_at=NULL, resolved_reason=NULL, created_at=?, text=?, required_action=?, notified_at=NULL WHERE id=?').run(now(), text, required_action, ex.id);
    else db.prepare('INSERT INTO blockers(key,batch_id,role,text,required_action,created_at) VALUES (?,?,?,?,?,?)').run(key, batch_id ?? null, role, text, required_action, now());
    const row = db.prepare('SELECT id, created_at FROM blockers WHERE key=?').get(key);
    const task = taskRef(batch_id, text);
    const sub = key.startsWith('msg:') ? 'agent reported blocked' : (key.split(':')[1] || 'blocker');
    // A turn running past its budget is a notice on the dashboard, not an alarm; twice the budget raises "stalled", which is.
    notify({ key: `blocker:${row.id}:${row.created_at}`, kind: sub === 'timeout' ? 'notice' : 'blocker', batch_id, blockerId: row.id,
      short: `${batch_id || 'relay'}: action needed, blocker #${row.id} (${role}${task ? `, task ${task}` : ''}, ${sub})`,
      full: `${role} blocked${task ? ` in ${task}` : ''}: ${text}\nAction: ${required_action}` });
    return { id: row.id, duplicate: false };
  }

  // ---- automatic blocker resolution ----
  // A blocker asks the owner to act on a specific situation. Once the development state shows that situation is over,
  // the blocker is resolved automatically (resolved_reason says why, the audit log records it, and the notifier stops
  // ringing because the event is no longer open). Only facts the board holds are used; anything uncertain stays open.
  //   - its batch is no longer active (complete, stopped or superseded);
  //   - execution failures (failed/nohandoff/notask/reconcile): the same task has since moved on for that role
  //     (a later execution is running or completed it, or the owner retry re-ran this one);
  //   - turn budget notices (timeout/stalled) and approval waits: that role's runner, recently in contact, no longer
  //     reports that execution as active (or no longer awaiting approval);
  //   - "agent reported blocked" messages: the same agent has since published a handoff for that task;
  //   - configuration blockers (worktree/brief/session-busy): that role has since dispatched work in the batch;
  //     budget blockers (turns/cycles): a newer manifest revision was registered.
  const RUNNER_FRESH_MS = 3 * 60e3;
  const latestManifestRow = (batch) => db.prepare('SELECT revision, status, registered_at FROM manifests WHERE batch_id=? ORDER BY revision DESC LIMIT 1').get(batch);
  // Which task an execution belonged to (task_status keeps only the latest execution per task). Blockers raised before
  // this mapping existed fall back to the agent's own messages, then to the task id the runner puts first in the text.
  function execTask(role, execId, b) {
    const t = db.prepare('SELECT batch_id, task_id FROM exec_tasks WHERE role=? AND execution_id=?').get(role, execId)
      || db.prepare('SELECT batch_id, task_id FROM task_status WHERE role=? AND execution_id=?').get(role, execId)
      || db.prepare("SELECT batch_id, task_id FROM messages WHERE sender=? AND json_extract(json,'$.execution_id')=? AND task_id IS NOT NULL ORDER BY seq LIMIT 1").get(role, execId);
    if (t) return t;
    const task = b && b.batch_id ? taskRef(b.batch_id, String(b.text).replace(/^Could not determine the outcome of /, '')) : null;
    return task ? { batch_id: b.batch_id, task_id: task } : null;
  }
  // The runner's reported work, only if it was reported AFTER `since` (the blocker's creation) and recently: an earlier
  // heartbeat (e.g. sent just before a turn started waiting for approval) says nothing about the blocker.
  function runnerActive(role, since) {
    const r = db.prepare('SELECT last_contact, state FROM runners WHERE role=?').get(role);
    if (!r) return { fresh: false };
    const st = parseJson(r.state || '{}', {});
    if (!st._received_at || !(st._received_at > since) || Date.now() - Date.parse(st._received_at) > RUNNER_FRESH_MS) return { fresh: false };
    if (!Object.hasOwn(st, 'active')) return { fresh: false }; // a runner that does not report its work cannot clear anything
    return { fresh: true, active: st.active || null };
  }
  function blockerIrrelevant(b) {
    if (b.key === 'coordinator-offline') return coordLive() ? 'the coordinator is back' : null;
    if (b.batch_id) { const lm = latestManifestRow(b.batch_id); if (lm && lm.status !== 'active') return `batch ${b.batch_id} is ${lm.status}`; }
    if (b.key.startsWith('msg:')) {
      const m = db.prepare('SELECT seq, sender, batch_id, task_id FROM messages WHERE id=?').get(b.key.slice(4));
      if (!m) return null;
      const later = db.prepare(`SELECT type, seq FROM messages WHERE sender=? AND batch_id=? AND seq>? AND type NOT IN ('blocked','informational')
        AND ((? IS NULL) OR task_id=?) ORDER BY seq LIMIT 1`).get(m.sender, m.batch_id, m.seq, m.task_id, m.task_id);
      return later ? `${m.sender} published ${later.type} #${later.seq}${m.task_id ? ` for ${m.task_id}` : ''} after reporting blocked` : null;
    }
    if (!b.key.startsWith(`${b.role}:`)) return null;
    const [kind, ref] = b.key.slice(b.role.length + 1).split(':');
    if (['failed', 'nohandoff', 'notask', 'reconcile'].includes(kind)) {
      const t = execTask(b.role, ref, b); if (!t) return null;
      const row = db.prepare('SELECT state, execution_id, updated_at FROM task_status WHERE batch_id=? AND task_id=? AND role=?').get(t.batch_id, t.task_id, b.role);
      if (!row || !(row.updated_at > b.created_at)) return null; // only a change after the blocker counts as moving on
      if (row.execution_id === ref && ['running', 'completed', 'scheduled'].includes(row.state)) return `${t.task_id} execution ${ref} is now ${row.state}`;
      if (row.execution_id && row.execution_id !== ref && ['running', 'completing', 'completed'].includes(row.state)) return `${t.task_id} moved on: execution ${row.execution_id} is ${row.state}`;
      return null;
    }
    if (['timeout', 'stalled', 'approval', 'unrelayable'].includes(kind)) {
      const ra = runnerActive(b.role, b.created_at); if (!ra.fresh) return null;
      if (!ra.active || ra.active.execution_id !== ref) return `${b.role} no longer runs execution ${ref}`;
      if ((kind === 'approval' || kind === 'unrelayable') && ra.active.state !== 'awaiting_approval') return `${b.role} is no longer waiting for approval in ${ref}`;
      return null;
    }
    if (['worktree', 'brief', 'session-busy'].includes(kind) && b.batch_id) {
      const r = db.prepare("SELECT task_id FROM task_status WHERE batch_id=? AND role=? AND state IN ('running','completed') AND updated_at > ? LIMIT 1").get(b.batch_id, b.role, b.created_at);
      return r ? `${b.role} has dispatched work in ${b.batch_id} since (${r.task_id})` : null;
    }
    if (kind === 'cycles' && b.batch_id) {
      const task = b.key.slice(b.role.length + 1).split(':').slice(2).join(':');
      const am = activeManifest(b.batch_id); const t = am && am.manifest.tasks.find((x) => x.id === task);
      const used = Number((/cycle limit \((\d+)\)/.exec(b.text) || [])[1]);
      const extra = getControl(`cycles:${b.batch_id}:${task}`, 0);
      if (t && Number.isFinite(used) && (t.max_cycles || am.manifest.budgets.max_cycles) + extra > used) return `owner allowed ${extra} more cycle(s) for ${task}`;
    }
    if (['turns', 'cycles'].includes(kind) && b.batch_id) {
      const lm = latestManifestRow(b.batch_id);
      return lm && lm.registered_at > b.created_at ? `manifest revision ${lm.revision} registered since` : null;
    }
    return null;
  }
  function sweepBlockers() {
    let n = 0;
    for (const b of db.prepare('SELECT * FROM blockers WHERE resolved_at IS NULL').all()) {
      let why = null; try { why = blockerIrrelevant(b); } catch (e) { console.error('[board] blocker rule failed', b.id, e && e.message); }
      if (!why) continue;
      db.prepare('UPDATE blockers SET resolved_at=?, resolved_reason=? WHERE id=? AND resolved_at IS NULL').run(now(), `auto: ${why}`.slice(0, 300), b.id);
      audit('board', 'auto-resolve-blocker', { id: b.id, key: b.key, reason: why }); n++;
    }
    if (n) for (const w of waiters) w();
    return n;
  }

  // Owner attention events. Every event is recorded once per key (before anything is sent, so restarts and repeated
  // evaluation never repeat one) and served to the owner's notifier through GET /v1/owner/attention. Kinds:
  //   blocker (actionable) | decision (owner gate waiting, e.g. Backend live) | delivered (batch complete) | approval
  //   are alarms; notice (a turn past its budget, still running) is not.
  // The optional webhook gets alarms only, with minimal detail by default (refs and a dashboard link, no task text).
  const ALARM_KINDS = new Set(['blocker', 'decision', 'delivered', 'approval']);
  function notify({ key, kind, batch_id, short, full, blockerId, ref }) {
    if (db.prepare('SELECT 1 FROM notifications WHERE key=?').get(key)) return;
    const title = `rora-relay ${kind}${batch_id ? ` ${batch_id}` : ''}`.replace(/[^\x20-\x7e]/g, '?');
    // owner_alerts "coordinator" (manifest): the coordinator handles blockers, approvals and gates in that batch, so they
    // reach the owner as notices, not alarms, while the coordinator is live. When it is gone, the owner is alarmed.
    let alarm = ALARM_KINDS.has(kind);
    if (alarm && batch_id && coordLive()) { const am = activeManifest(batch_id); if (am && am.status === 'active' && am.manifest.owner_alerts === 'coordinator') alarm = false; }
    db.prepare('INSERT INTO notifications(key,kind,alarm,batch_id,title,short,full,ref,blocker_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(key, kind, alarm ? 1 : 0, batch_id ?? null, title, short, full, ref ? JSON.stringify(ref) : null, blockerId ?? null, now());
    for (const w of waiters) w();
    if (webhook && alarm) deliver(key);
  }
  function deliver(key) {
    const n = db.prepare('SELECT * FROM notifications WHERE key=? AND sent_at IS NULL').get(key); if (!n) return Promise.resolve();
    db.prepare('UPDATE notifications SET attempts=attempts+1 WHERE key=?').run(key);
    const headers = { Title: n.title }; if (N.dashboardUrl) headers.Click = N.dashboardUrl;
    const body = `${N.detail === 'full' ? n.full : n.short}${N.dashboardUrl ? `\nOpen the dashboard: ${N.dashboardUrl}` : ''}`;
    return Promise.resolve().then(() => N.fetch(webhook, { method: 'POST', body, headers }))
      .then((r) => {
        if (r && r.ok === false) throw new Error(`HTTP ${r.status}`);
        db.prepare('UPDATE notifications SET sent_at=?, last_error=NULL WHERE key=?').run(now(), key);
        if (n.blocker_id) db.prepare('UPDATE blockers SET notified_at=? WHERE id=?').run(now(), n.blocker_id);
      })
      .catch((e) => { db.prepare('UPDATE notifications SET last_error=? WHERE key=?').run(String(e.message).slice(0, 200), key); }); // dashboard remains the source of truth
  }
  // Retry undelivered webhook alerts (bounded: at most 20 attempts, within 24 h).
  function retryNotifications() {
    if (!webhook) return Promise.resolve([]);
    const since = new Date(Date.now() - 24 * 3600e3).toISOString();
    return Promise.all(db.prepare('SELECT key FROM notifications WHERE alarm=1 AND sent_at IS NULL AND attempts < 20 AND created_at > ?').all(since).map((r) => deliver(r.key)));
  }
  // Is an attention event still actionable? (blocker unresolved, gate still pending, approval undecided; delivery stays open
  // until the owner acknowledges it on the notifier.) Used by the notifier to stop alarming for things handled elsewhere.
  function attentionOpen(n, gateCache) {
    if (n.kind === 'blocker' || n.kind === 'notice') { const b = db.prepare('SELECT resolved_at, created_at FROM blockers WHERE id=?').get(n.blocker_id); return Boolean(b && !b.resolved_at && n.key.endsWith(`:${b.created_at}`)); }
    if (n.kind === 'approval') { const a = db.prepare('SELECT decision, closed_at FROM approvals WHERE id=?').get(Number(n.key.split(':')[1])); return Boolean(a && !a.decision && !a.closed_at); }
    if (n.kind === 'decision') {
      const r = JSON.parse(n.ref || '{}'); const am = activeManifest(r.batch_id);
      if (!am || am.status !== 'active' || am.manifest.revision !== r.revision) return false;
      if (!gateCache.has(r.batch_id)) gateCache.set(r.batch_id, pendingOwnerGates(am.manifest, allMessages(r.batch_id)));
      return gateCache.get(r.batch_id).some((g) => g.satisfies === r.satisfies && g.commit === r.commit);
    }
    return true;
  }
  function attentionFeed(after) {
    const cols = 'rowid AS seq, key, kind, alarm, batch_id, title, short, full, blocker_id, created_at, ref';
    const gateCache = new Map();
    const items = db.prepare(`SELECT ${cols} FROM notifications WHERE rowid > ? ORDER BY rowid LIMIT 200`).all(after)
      .map((n) => Object.assign(n, { alarm: Boolean(n.alarm), open: attentionOpen(n, gateCache), ref: undefined }));
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const open = db.prepare(`SELECT ${cols} FROM notifications WHERE alarm=1 AND created_at > ? ORDER BY rowid DESC LIMIT 300`).all(since).filter((n) => attentionOpen(n, gateCache)).map((n) => n.key);
    return { items, open, dashboard_url: N.dashboardUrl, server_time: now() };
  }
  // A task id at the start of a blocker text, if it is one of the batch's tasks (references only, never free text).
  function taskRef(batch, text) {
    const am = batch ? activeManifest(batch) : null; const m = /^([A-Za-z0-9][A-Za-z0-9._:-]{0,79}?)[: ]/.exec(String(text || ''));
    return am && m && am.manifest.tasks.some((t) => t.id === m[1]) ? m[1] : null;
  }
  function notifyOwnerGates(batch) {
    const am = activeManifest(batch); if (!am || am.status !== 'active') return;
    for (const g of pendingOwnerGates(am.manifest, allMessages(batch))) {
      notify({ key: `gate:${batch}:${am.manifest.revision}:${g.satisfies}:${g.commit}`, kind: 'decision', batch_id: batch,
        ref: { batch_id: batch, revision: am.manifest.revision, satisfies: g.satisfies, commit: g.commit },
        short: `${batch}: owner decision needed, ${g.satisfies} for ${g.commit.slice(0, 12)}`, full: `${batch}: decision needed. ${g.prompt} Combined commit ${g.commit}.` });
    }
  }

  function checkCompletion(batch) {
    const am = activeManifest(batch);
    if (!am || am.status !== 'active') return;
    const c = evaluateCompletion(am.manifest, allMessages(batch));
    if (c.ok) {
      db.prepare("UPDATE manifests SET status='complete', completed_at=? WHERE batch_id=? AND revision=?").run(now(), batch, am.manifest.revision);
      audit('board', 'batch-complete', { batch, revision: am.manifest.revision });
      notify({ key: `complete:${batch}:${am.manifest.revision}`, kind: 'delivered', batch_id: batch,
        short: `${batch}: batch complete (revision ${am.manifest.revision}); the final report is on the board`, full: `${batch} revision ${am.manifest.revision} is complete: the final report is on the board. Recheck the installed apps when convenient.` });
    }
  }

  function postMessage(role, body) {
    const sender = role === 'admin' ? OWNER : role;
    const v = validateMessage(body);
    if (!v.ok) throw httpErr(400, 'invalid message', v.errors);
    const m = v.msg;
    // Idempotent retry first: a message already accepted stays accepted even if the batch has since moved on.
    const hash = contentHash(m);
    const byId = db.prepare('SELECT seq, content_hash, sender FROM messages WHERE id=?').get(m.id);
    if (byId) {
      if (byId.content_hash !== hash || byId.sender !== sender) throw httpErr(409, 'message id reused with different content or sender');
      return { seq: byId.seq, id: m.id, duplicate: 'same-id' };
    }
    const am = activeManifest(m.batch_id);
    if (!am) throw httpErr(409, `batch ${m.batch_id} is not registered`);
    if (am.manifest.revision !== m.manifest_rev) throw httpErr(409, `stale manifest revision ${m.manifest_rev}; current is ${am.manifest.revision}`);
    if (am.status !== 'active' && m.type !== 'informational') throw httpErr(409, `batch ${m.batch_id} is ${am.status}`);
    const allowed = sender === OWNER ? ['request', 'informational'] : (am.manifest.roles[sender]?.may_post || []);
    if (!allowed.includes(m.type)) throw httpErr(403, `${sender} may not post ${m.type} in ${m.batch_id}`);
    if (m.recipients.includes(sender)) throw httpErr(400, 'recipients must not include the sender');
    if (m.type === 'source-ready' && am.manifest.sources[m.satisfies] !== sender) throw httpErr(403, `${sender} is not the registered source for ${m.satisfies}`);
    if (m.causation_id && !db.prepare('SELECT 1 FROM messages WHERE id=?').get(m.causation_id)) throw httpErr(400, 'causation_id refers to an unknown message');

    const byKey = db.prepare('SELECT seq, id FROM messages WHERE sender=? AND batch_id=? AND manifest_rev=? AND dedup_key=?').get(sender, m.batch_id, m.manifest_rev, m.dedup_key);
    if (byKey) return { seq: byKey.seq, id: byKey.id, duplicate: 'same-dedup-key' };

    const full = Object.assign({}, m, { sender, created_at: now() });
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = db.prepare('INSERT INTO messages(id,content_hash,sender,batch_id,manifest_rev,task_id,type,satisfies,dedup_key,json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(m.id, hash, sender, m.batch_id, m.manifest_rev, m.task_id, m.type, m.satisfies, m.dedup_key, JSON.stringify(full), full.created_at);
      // Group chat: every role sees every message. `action` rows are addressed recipients; `cc` rows are context.
      for (const r2 of ROLES) if (r2 !== sender) {
        db.prepare('INSERT INTO deliveries(message_id,recipient,kind,state) VALUES (?,?,?,?)').run(m.id, r2, m.recipients.includes(r2) ? 'action' : 'cc', 'pending');
      }
      db.exec('COMMIT');
      for (const w of waiters) w();
      if (m.type === 'blocked') raiseBlocker({ key: `msg:${m.id}`, batch_id: m.batch_id, role: sender, text: (m.body || 'blocked').slice(0, 500), required_action: m.requested_action || 'see message' });
      checkCompletion(m.batch_id);
      if (m.type === 'source-ready') notifyOwnerGates(m.batch_id);
      sweepBlockers();
      return { seq: Number(r.lastInsertRowid), id: m.id, duplicate: false };
    } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
  }

  function inbox(role, after, limit) {
    const rows = db.prepare('SELECT seq, json FROM messages WHERE seq > ? ORDER BY seq LIMIT ?').all(after, limit);
    const msgs = rows.map((r) => Object.assign(JSON.parse(r.json), { seq: r.seq }));
    if (role !== 'admin') {
      const t = now();
      for (const m of msgs) db.prepare("UPDATE deliveries SET state='delivered', delivered_at=COALESCE(delivered_at, ?) WHERE message_id=? AND recipient=? AND state='pending'").run(t, m.id, role);
      for (const m of msgs) { const d = db.prepare('SELECT kind FROM deliveries WHERE message_id=? AND recipient=?').get(m.id, role); m.delivery_kind = d ? d.kind : 'own'; }
    }
    return msgs;
  }

  function controlsFor(role) {
    const gp = getControl('pause:global', false);
    const ap = getControl(`pause:${role}`, false);
    const manifests = db.prepare(`SELECT m.batch_id, m.revision, m.status FROM manifests m
      JOIN (SELECT batch_id, MAX(revision) r FROM manifests GROUP BY batch_id) x ON x.batch_id=m.batch_id AND x.r=m.revision`).all();
    const approvals = db.prepare('SELECT id, request_id, execution_id, decision FROM approvals WHERE role=? AND decision IS NOT NULL AND delivered_at IS NULL AND closed_at IS NULL').all(role);
    return { paused: Boolean(gp || ap), global_pause: gp, agent_pause: ap, batches: manifests, approvals, interrupt: getControl(`interrupt:${role}`, null), retry: getControl(`retry:${role}`, null), cycle_allowances: cycleAllowances(),
      directives: db.prepare('SELECT id, batch_id, role, text FROM directives WHERE retired_at IS NULL AND (role IS NULL OR role=?) ORDER BY id').all(role).map((d) => ({ ...d })),
      coordinator_live: coordLive(), fresh_session: getControl(`fresh_session:${role}`, null), server_time: now() };
  }

  // Owner cycle allowances: extra revision cycles for one task of a batch, granted without a new manifest revision
  // (a new revision restarts gating: messages of earlier revisions no longer count). Key "<batch>:<task>" -> extra.
  function cycleAllowances() {
    return Object.fromEntries(db.prepare("SELECT key, value FROM controls WHERE key LIKE 'cycles:%'").all().map((r) => [r.key.slice(7), JSON.parse(r.value)]));
  }

  const coordLive = () => { const t = getControl('coordinator:last_contact', null); return Boolean(t && Date.now() - Date.parse(t) < COORD_LIVE_MS); };
  const pinRow = (r) => Object.assign({}, r, { owners: JSON.parse(r.owners) });
  function pinboard(batch, role) {
    const items = db.prepare('SELECT batch_id, item_id, section, title, owners, state, note, updated_at, updated_by FROM pin_items WHERE batch_id=? ORDER BY item_id').all(batch).map(pinRow)
      .filter((r) => !role || r.owners.includes(role));
    const counts = Object.fromEntries(PIN_STATES.map((st) => [st, items.filter((r) => r.state === st).length]));
    return { batch_id: batch, total: items.length, counts, items };
  }
  // Dispatch review: time-based outcomes are settled when read (no timers). An undecided request older than the window
  // proceeds ("timeout"); a hold past its end proceeds ("hold-expired"). Both are audited.
  function reviewRow(execId) {
    let r = db.prepare('SELECT * FROM dispatch_reviews WHERE execution_id=?').get(execId); if (!r) return null;
    const t = Date.now();
    if ((!r.decision || r.decision === 'defer') && !coordLive() && t - Date.parse(r.requested_at) > REVIEW_WINDOW_S * 1000) {
      // Fail open only when the coordinator is gone: then the owner is alarmed and work continues without it.
      db.prepare("UPDATE dispatch_reviews SET decision='coordinator-offline', decided_by='board', decided_at=? WHERE execution_id=? AND (decision IS NULL OR decision='defer')").run(now(), execId);
      audit('board', 'dispatch-coordinator-offline', { execution_id: execId });
      raiseBlocker({ key: 'coordinator-offline', batch_id: r.batch_id || null, role: COORD, text: 'The batch coordinator has not contacted the board for over 5 minutes, so queued work is now dispatched without its review.',
        required_action: 'Restart or check the coordinator Claude session on the laptop; it resumes reviewing as soon as it is back (this notice then clears itself).' });
    } else if (r.decision === 'hold' && r.hold_until && Date.parse(r.hold_until) < t) {
      db.prepare("UPDATE dispatch_reviews SET decision='hold-expired', decided_by='board', decided_at=? WHERE execution_id=? AND decision='hold'").run(now(), execId);
      audit('board', 'dispatch-hold-expired', { execution_id: execId });
    }
    r = db.prepare('SELECT * FROM dispatch_reviews WHERE execution_id=?').get(execId);
    return Object.assign({}, r, { go: ['approve', 'auto', 'timeout', 'hold-expired', 'coordinator-offline'].includes(r.decision), window_seconds: REVIEW_WINDOW_S });
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const send = (code, obj, type = 'application/json') => {
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(type === 'application/json' ? JSON.stringify(obj) : obj);
    };
    try {
      if (req.method === 'GET' && url.pathname === '/healthz') return send(200, { ok: true });
      if (req.method === 'GET' && url.pathname === '/') return send(200, DASHBOARD_HTML, 'text/html; charset=utf-8');
      const role = authenticate(req);
      if (!role) return send(401, { error: 'unauthorized' });
      const body = req.method === 'POST' ? await readJson(req) : null;
      const p = url.pathname;
      const isAgent = ROLES.includes(role);
      // Owner authority: the admin token, or the batch coordinator acting for the owner (owner, 21 Nov 2026: the
      // coordinator resolves almost everything; it asks the owner only for dangerous steps). Audited as the actor.
      const admin = () => { if (role !== 'admin' && role !== COORD) throw httpErr(403, 'owner or coordinator authority required'); };
      const actor = role === COORD ? COORD : 'admin';

      if (req.method === 'POST' && p === '/v1/messages') {
        if (role === COORD) {
          // The coordinator speaks with the owner's voice: requests (work for one agent) and informational notes only.
          if (!body || !['request', 'informational'].includes(body.type)) throw httpErr(403, 'the coordinator posts only request or informational messages (as the owner)');
          const r = postMessage('admin', body); if (!r.duplicate) audit(COORD, 'post-as-owner', { id: r.id, seq: r.seq, type: body.type, satisfies: body.satisfies || null });
          return send(200, r);
        }
        return send(200, postMessage(role, body));
      }
      if (req.method === 'GET' && p === '/v1/inbox') {
        const after = Number(url.searchParams.get('after') || 0);
        const wait = Math.min(Number(url.searchParams.get('wait') || 0), 55);
        const limit = Math.min(Number(url.searchParams.get('limit') || 200), 500);
        if (isAgent) db.prepare('INSERT INTO runners(role,last_contact,state) VALUES (?,?,?) ON CONFLICT(role) DO UPDATE SET last_contact=excluded.last_contact').run(role, now(), '{}');
        let msgs = inbox(role, after, limit);
        if (!msgs.length && wait > 0) {
          await new Promise((resolve) => {
            const done = () => { clearTimeout(t); waiters.delete(done); resolve(); };
            const t = setTimeout(done, wait * 1000);
            waiters.add(done); req.on('close', done);
          });
          msgs = inbox(role, after, limit);
        }
        return send(200, { messages: msgs, controls: isAgent ? controlsFor(role) : undefined });
      }
      if (req.method === 'GET' && p === '/v1/owner/attention') {
        // Read-only owner-attention feed for the owner's notifier (any enrolled identity; never counted as runner contact).
        const after = Math.max(0, Number(url.searchParams.get('after') || 0));
        const wait = Math.min(Number(url.searchParams.get('wait') || 0), 55);
        let feed = attentionFeed(after);
        if (!feed.items.length && wait > 0) {
          await new Promise((resolve) => { const done = () => { clearTimeout(t); waiters.delete(done); resolve(); }; const t = setTimeout(done, wait * 1000); waiters.add(done); req.on('close', done); });
          feed = attentionFeed(after);
        }
        return send(200, feed);
      }
      const ackM = /^\/v1\/messages\/([0-9a-f-]{36})\/ack$/i.exec(p);
      if (req.method === 'POST' && ackM) {
        if (!isAgent) throw httpErr(403, 'acks are per agent');
        const stage = body.stage;
        if (!['received', 'processed'].includes(stage)) throw httpErr(400, 'stage must be received|processed');
        const col = stage === 'received' ? 'received_at' : 'processed_at';
        const r = db.prepare(`UPDATE deliveries SET state=CASE WHEN ?='processed' THEN 'processed' WHEN state='processed' THEN state ELSE 'received' END, ${col}=COALESCE(${col}, ?), note=COALESCE(?, note) WHERE message_id=? AND recipient=?`)
          .run(stage, now(), body.note ? String(body.note).slice(0, 300) : null, ackM[1], role);
        if (!r.changes) throw httpErr(404, 'no delivery for this recipient');
        return send(200, { ok: true });
      }
      if (req.method === 'POST' && p === '/v1/runner/heartbeat') {
        if (!isAgent) throw httpErr(403, 'runner heartbeat requires an agent identity');
        // _received_at: when the board got this state, so a rule never trusts a report older than the blocker it judges.
        const st = JSON.stringify(Object.assign(clip(body.state && typeof body.state === 'object' ? body.state : {}, 500), { _received_at: now() }));
        db.prepare('INSERT INTO runners(role,last_contact,state) VALUES (?,?,?) ON CONFLICT(role) DO UPDATE SET last_contact=excluded.last_contact, state=excluded.state').run(role, now(), st);
        sweepBlockers();
        return send(200, controlsFor(role));
      }
      if (req.method === 'GET' && p === '/v1/messages') {
        const ex = url.searchParams.get('execution_id');
        if (!ex) throw httpErr(400, 'execution_id required');
        const rows = db.prepare("SELECT seq, json FROM messages WHERE json_extract(json,'$.execution_id')=? ORDER BY seq").all(ex);
        return send(200, { messages: rows.map((r) => Object.assign(JSON.parse(r.json), { seq: r.seq })) });
      }
      if (req.method === 'GET' && p === '/v1/controls') return send(200, isAgent ? controlsFor(role) : { global_pause: getControl('pause:global', false) });
      if (req.method === 'GET' && p === '/v1/manifests') {
        const b = url.searchParams.get('batch'); const rev = url.searchParams.get('revision');
        if (rev) {
          const row = db.prepare('SELECT json, status FROM manifests WHERE batch_id=? AND revision=?').get(b, Number(rev));
          if (!row) throw httpErr(404, 'unknown batch revision');
          return send(200, { manifest: JSON.parse(row.json), status: row.status });
        }
        const r = activeManifest(b);
        if (!r) throw httpErr(404, 'unknown batch');
        return send(200, r);
      }
      if (req.method === 'POST' && p === '/v1/tasks/status') {
        if (!isAgent) throw httpErr(403, 'agents only');
        if (!TASK_STATES.includes(body.state)) throw httpErr(400, `state must be one of ${TASK_STATES}`);
        if (!SLUG.test(body.batch_id || '') || !SLUG.test(body.task_id || '')) throw httpErr(400, 'batch_id/task_id');
        const detail = body.detail ? String(body.detail).slice(0, 1000) : null;
        if (looksSecret(detail)) throw httpErr(400, 'detail looks like it contains a credential');
        db.prepare(`INSERT INTO task_status(batch_id,task_id,role,state,execution_id,detail,updated_at) VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(batch_id,task_id,role) DO UPDATE SET state=excluded.state, execution_id=excluded.execution_id, detail=excluded.detail, updated_at=excluded.updated_at`)
          .run(body.batch_id, body.task_id, role, body.state, body.execution_id ?? null, detail, now());
        if (body.execution_id) db.prepare('INSERT OR IGNORE INTO exec_tasks(role,execution_id,batch_id,task_id) VALUES (?,?,?,?)').run(role, String(body.execution_id).slice(0, 120), body.batch_id, body.task_id);
        sweepBlockers();
        return send(200, { ok: true, note: 'status is informational; it does not complete or schedule work' });
      }
      if (req.method === 'POST' && p === '/v1/blockers') {
        if (!isAgent) throw httpErr(403, 'agents only');
        if (typeof body.key !== 'string' || !body.text || !body.required_action) throw httpErr(400, 'key, text, required_action required');
        return send(200, raiseBlocker({ key: `${role}:${body.key}`, batch_id: body.batch_id, role, text: String(body.text).slice(0, 1000), required_action: String(body.required_action).slice(0, 500) }));
      }
      if (req.method === 'POST' && p === '/v1/approvals') {
        if (!isAgent) throw httpErr(403, 'agents only');
        const sum = JSON.stringify(clip(body.summary || {}, 2000));
        if (looksSecret(sum)) throw httpErr(400, 'approval summary looks like it contains a credential');
        const key = `${role}:${body.execution_id}:${body.request_id}`;
        db.prepare('INSERT OR IGNORE INTO approvals(role,request_key,request_id,execution_id,batch_id,task_id,method,summary,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(role, key, String(body.request_id), String(body.execution_id), body.batch_id || null, body.task_id || null, String(body.method), sum, now());
        const row = db.prepare('SELECT id FROM approvals WHERE request_key=?').get(key);
        notify({ key: `approval:${row.id}`, kind: 'approval', batch_id: body.batch_id || null,
          short: `${body.batch_id || 'relay'}: approval needed #${row.id} (${role}${body.task_id ? `, task ${String(body.task_id).slice(0, 80)}` : ''})`,
          full: `${role} needs approval: ${String(body.method)} ${sum.slice(0, 300)}` });
        for (const w of waiters) w();
        return send(200, { id: row.id });
      }
      const apM = /^\/v1\/approvals\/(\d+)\/(delivered|closed)$/.exec(p);
      if (req.method === 'POST' && apM) {
        if (!isAgent) throw httpErr(403, 'agents only');
        const col = apM[2] === 'delivered' ? 'delivered_at' : 'closed_at';
        db.prepare(`UPDATE approvals SET ${col}=COALESCE(${col}, ?), closed_reason=COALESCE(closed_reason, ?) WHERE id=? AND role=?`).run(now(), body.reason || null, Number(apM[1]), role);
        return send(200, { ok: true });
      }
      if (req.method === 'POST' && p === '/v1/runner/interrupt-done') {
        if (!isAgent) throw httpErr(403, 'agents only');
        setControl(`interrupt:${role}`, null); audit(role, 'interrupt-done', body);
        return send(200, { ok: true });
      }
      if (req.method === 'POST' && p === '/v1/runner/fresh-session-done') {
        if (!isAgent) throw httpErr(403, 'agents only');
        setControl(`fresh_session:${role}`, null); audit(role, 'fresh-session-done', { batch_id: String(body.batch_id || ''), old_thread: String(body.old_thread || ''), new_thread: String(body.new_thread || '') });
        return send(200, { ok: true });
      }
      if (req.method === 'POST' && p === '/v1/runner/retry-done') {
        if (!isAgent) throw httpErr(403, 'agents only');
        setControl(`retry:${role}`, null); audit(role, 'retry-done', { execution_id: String(body.execution_id || ''), ok: Boolean(body.ok), note: String(body.note || '').slice(0, 200) });
        return send(200, { ok: true });
      }
      // ---- pinboard, directives, dispatch review (coordinator) ----
      const coord = role === COORD;
      const coordOrAdmin = () => { if (!coord && role !== 'admin') throw httpErr(403, 'coordinator or admin authority required'); };
      if (coord) setControl('coordinator:last_contact', now());
      if (req.method === 'GET' && p === '/v1/pinboard') {
        const b = url.searchParams.get('batch'); if (!SLUG.test(b || '')) throw httpErr(400, 'batch');
        return send(200, pinboard(b, url.searchParams.get('role') || null));
      }
      if (req.method === 'POST' && p === '/v1/pinboard/seed') {
        coordOrAdmin(); const b = String(body.batch_id || ''); if (!activeManifest(b)) throw httpErr(409, `batch ${b} is not registered`);
        const items = Array.isArray(body.items) ? body.items : []; if (!items.length || items.length > 500) throw httpErr(400, 'items: 1..500');
        for (const it of items) {
          const owners = Array.isArray(it.owners) ? it.owners.filter((r) => ROLES.includes(r)) : [];
          if (!SLUG.test(String(it.id || '')) || !it.title || !owners.length || !PIN_STATES.includes(it.state)) throw httpErr(400, `invalid item ${JSON.stringify(it).slice(0, 120)}`);
        }
        for (const it of items) {
          const owners = it.owners.filter((r) => ROLES.includes(r));
          db.prepare(`INSERT INTO pin_items(batch_id,item_id,section,title,owners,state,note,updated_at,updated_by) VALUES (?,?,?,?,?,?,?,?,?)
            ON CONFLICT(batch_id,item_id) DO UPDATE SET section=excluded.section, title=excluded.title, owners=excluded.owners`)
            .run(b, it.id, it.section ? String(it.section).slice(0, 120) : null, String(it.title).slice(0, 300), JSON.stringify(owners), it.state, it.note ? String(it.note).slice(0, 300) : null, now(), role);
        }
        audit(role, 'pinboard-seed', { batch: b, items: items.length });
        return send(200, { ok: true, items: items.length, note: 'existing items keep their state; titles and owners are refreshed' });
      }
      if (req.method === 'POST' && p === '/v1/pinboard/progress') {
        if (!isAgent && !coord && role !== 'admin') throw httpErr(403, 'not allowed');
        const b = String(body.batch_id || ''); const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
        const allowedStates = isAgent ? AGENT_PIN_STATES : PIN_STATES;
        const errs = []; let foreign = false;
        for (const it of items) {
          const row = db.prepare('SELECT owners FROM pin_items WHERE batch_id=? AND item_id=?').get(b, String(it.id));
          if (!row) { errs.push(`${it.id}: not on the ${b} pinboard`); continue; }
          if (isAgent && !JSON.parse(row.owners).includes(role)) { foreign = true; errs.push(`${it.id}: owned by ${JSON.parse(row.owners).join('+')}, not ${role}`); }
          if (!allowedStates.includes(it.state)) errs.push(`${it.id}: state must be one of ${allowedStates.join('|')}`);
          if (it.note && looksSecret(String(it.note))) errs.push(`${it.id}: note looks like it contains a credential`);
        }
        if (!items.length) errs.push('items required');
        if (errs.length) throw httpErr(foreign ? 403 : 400, 'pinboard update refused', errs);
        for (const it of items) {
          const note = it.note ? String(it.note).slice(0, 300) : null;
          db.prepare('UPDATE pin_items SET state=?, note=COALESCE(?, note), updated_at=?, updated_by=? WHERE batch_id=? AND item_id=?').run(it.state, note, now(), role, b, String(it.id));
          db.prepare('INSERT INTO pin_history(batch_id,item_id,state,note,by,execution_id,at) VALUES (?,?,?,?,?,?,?)').run(b, String(it.id), it.state, note, role, body.execution_id ? String(body.execution_id).slice(0, 120) : null, now());
        }
        for (const w of waiters) w();
        return send(200, { ok: true, updated: items.length });
      }
      if (req.method === 'POST' && p === '/v1/session/fresh') {
        // Start the role's next turn in a NEW Codex thread (context reset to save usage). Applied by the runner at its
        // next dispatch, never mid-turn; the old thread is kept. The new thread gets the briefs, its pinboard items,
        // the directives, the coordinator note and recent group messages, not the old conversation.
        coordOrAdmin(); if (!ROLES.includes(body.role)) throw httpErr(400, 'role'); const b = String(body.batch_id || '');
        if (!activeManifest(b)) throw httpErr(409, `batch ${b} is not registered`);
        setControl(`fresh_session:${body.role}`, { batch_id: b, requested_at: now(), reason: String(body.reason || '').slice(0, 200) });
        audit(role, 'fresh-session', { role: body.role, batch: b }); for (const w of waiters) w();
        return send(200, { ok: true, note: 'applied at that role\'s next dispatch' });
      }
      if (req.method === 'POST' && p === '/v1/directives') {
        coordOrAdmin(); const b = String(body.batch_id || ''); const text = String(body.text || '').trim();
        if (!activeManifest(b)) throw httpErr(409, `batch ${b} is not registered`);
        if (body.role != null && !ROLES.includes(body.role)) throw httpErr(400, 'role must be server|android|imac or omitted (all)');
        if (text.length < 5 || text.length > 1000) throw httpErr(400, 'text: 5..1000 characters');
        if (looksSecret(text)) throw httpErr(400, 'text looks like it contains a credential');
        const r = db.prepare('INSERT INTO directives(batch_id,role,text,created_by,created_at) VALUES (?,?,?,?,?)').run(b, body.role ?? null, text, role, now());
        audit(role, 'directive', { id: Number(r.lastInsertRowid), batch: b, role: body.role ?? 'all' }); for (const w of waiters) w();
        return send(200, { ok: true, id: Number(r.lastInsertRowid), note: 'included in every turn prompt from the next dispatch' });
      }
      const retM = /^\/v1\/directives\/(\d+)\/retire$/.exec(p);
      if (req.method === 'POST' && retM) {
        coordOrAdmin(); const r = db.prepare('UPDATE directives SET retired_at=? WHERE id=? AND retired_at IS NULL').run(now(), Number(retM[1]));
        audit(role, 'directive-retire', retM[1]); return send(200, { ok: r.changes === 1 });
      }
      if (req.method === 'POST' && p === '/v1/dispatch/request') {
        if (!isAgent) throw httpErr(403, 'agents only');
        const ex = String(body.execution_id || ''); if (!SLUG.test(ex)) throw httpErr(400, 'execution_id');
        if (!db.prepare('SELECT 1 FROM dispatch_reviews WHERE execution_id=?').get(ex)) {
          const live = coordLive();
          // auto_dispatch (manifest): every task in the batch is started by the coordinator's own request, so there is
          // nothing left to review; the dispatch goes at once.
          const am = activeManifest(String(body.batch_id || ''));
          const auto = Boolean(am && am.status === 'active' && am.manifest.auto_dispatch === true);
          const decided = auto || !live;
          db.prepare('INSERT INTO dispatch_reviews(execution_id,role,batch_id,task_id,summary,requested_at,decision,decided_by,decided_at) VALUES (?,?,?,?,?,?,?,?,?)')
            .run(ex, role, String(body.batch_id || ''), String(body.task_id || ''), JSON.stringify(clip(body.summary || {}, 600)), now(), decided ? 'auto' : null, decided ? (auto ? 'board (auto_dispatch)' : 'board (no coordinator)') : null, decided ? now() : null);
          for (const w of waiters) w();
        }
        return send(200, reviewRow(ex));
      }
      if (req.method === 'GET' && p === '/v1/dispatch/pending') {
        coordOrAdmin();
        const ids = db.prepare("SELECT execution_id FROM dispatch_reviews WHERE decision IS NULL OR decision IN ('hold','defer') ORDER BY requested_at").all().map((r) => r.execution_id);
        return send(200, { reviews: ids.map(reviewRow).filter((r) => !r.decision || ['hold', 'defer'].includes(r.decision)), window_seconds: REVIEW_WINDOW_S });
      }
      const dM = /^\/v1\/dispatch\/([A-Za-z0-9][A-Za-z0-9._:-]{0,79})(\/decide)?$/.exec(p);
      if (dM) {
        const row = reviewRow(dM[1]); if (!row) throw httpErr(404, 'no dispatch review for this execution');
        if (req.method === 'GET' && !dM[2]) { if (isAgent && row.role !== role) throw httpErr(403, 'not yours'); return send(200, row); }
        if (req.method === 'POST' && dM[2]) {
          coordOrAdmin(); const decision = body.decision; const note = body.note ? String(body.note).slice(0, 1500) : null;
          if (!['approve', 'hold', 'defer'].includes(decision)) throw httpErr(400, 'decision must be approve|defer|hold');
          if (note && looksSecret(note)) throw httpErr(400, 'note looks like it contains a credential');
          if (row.decision && !['hold', 'defer'].includes(row.decision)) throw httpErr(409, `already ${row.decision}; the turn may have started`);
          const mins = Math.min(Math.max(Number(body.hold_minutes) || 30, 1), 60);
          db.prepare('UPDATE dispatch_reviews SET decision=?, note=COALESCE(?, note), hold_until=?, decided_by=?, decided_at=? WHERE execution_id=?')
            .run(decision, note, decision === 'hold' ? new Date(Date.now() + mins * 60e3).toISOString() : null, role, now(), dM[1]);
          audit(role, `dispatch-${decision}`, { execution_id: dM[1], hold_minutes: decision === 'hold' ? mins : undefined }); for (const w of waiters) w();
          return send(200, reviewRow(dM[1]));
        }
      }
      if (req.method === 'GET' && p === '/v1/status' && coord) return send(200, statusSnapshot());
      // ---- owner/admin ----
      if (req.method === 'GET' && p === '/v1/status') { admin(); return send(200, statusSnapshot()); }
      if (req.method === 'POST' && p === '/v1/admin/pause') {
        admin();
        const scope = body.scope;
        if (scope !== 'global' && !ROLES.includes(scope)) throw httpErr(400, 'scope global|role');
        setControl(`pause:${scope}`, Boolean(body.paused)); audit(actor, 'pause', body);
        for (const w of waiters) w();
        return send(200, { ok: true });
      }
      if (req.method === 'POST' && p === '/v1/admin/manifest') {
        admin();
        const errs = validateManifest(body);
        if (errs.length) throw httpErr(400, 'invalid manifest', errs);
        const cur = activeManifest(body.batch_id);
        if (cur && body.revision !== cur.manifest.revision + 1) throw httpErr(409, `next revision must be ${cur.manifest.revision + 1}`);
        if (!cur && body.revision !== 1) throw httpErr(409, 'first revision must be 1');
        db.prepare("UPDATE manifests SET status='superseded' WHERE batch_id=? AND status='active'").run(body.batch_id);
        db.prepare("INSERT INTO manifests(batch_id,revision,json,status,registered_at) VALUES (?,?,?,'active',?)").run(body.batch_id, body.revision, JSON.stringify(body), now());
        audit(actor, 'manifest', { batch: body.batch_id, revision: body.revision });
        for (const w of waiters) w();
        return send(200, { ok: true });
      }
      const decM = /^\/v1\/admin\/approvals\/(\d+)$/.exec(p);
      if (req.method === 'POST' && decM) {
        admin();
        // Only one-time decisions. Never "accept for session" or policy amendments: those would loosen protection.
        if (!['accept', 'decline', 'cancel'].includes(body.decision)) throw httpErr(400, 'decision must be accept|decline|cancel');
        const r = db.prepare('UPDATE approvals SET decision=?, decided_at=? WHERE id=? AND decision IS NULL AND closed_at IS NULL').run(body.decision, now(), Number(decM[1]));
        audit(actor, 'approval-decision', { id: decM[1], decision: body.decision });
        for (const w of waiters) w();
        return send(200, { ok: r.changes === 1, note: r.changes ? 'relayed to the runner on its next contact' : 'already decided or closed' });
      }
      if (req.method === 'POST' && p === '/v1/admin/interrupt') {
        admin(); if (!ROLES.includes(body.role)) throw httpErr(400, 'role');
        setControl(`interrupt:${body.role}`, { requested_at: now() }); audit(actor, 'interrupt', body.role);
        for (const w of waiters) w();
        return send(200, { ok: true, note: 'the runner interrupts its active Codex turn on next contact' });
      }
      if (req.method === 'POST' && p === '/v1/admin/retry') {
        // Re-run ONE blocked execution with its same inputs, after the owner fixed the cause. The runner that owns it
        // reschedules it only if it is still blocked and its inputs are still current (otherwise it is superseded).
        admin(); if (!ROLES.includes(body.role)) throw httpErr(400, 'role'); if (!SLUG.test(String(body.execution_id || ''))) throw httpErr(400, 'execution_id');
        setControl(`retry:${body.role}`, { execution_id: body.execution_id, requested_at: now() }); audit(actor, 'retry', { role: body.role, execution_id: body.execution_id });
        for (const w of waiters) w();
        return send(200, { ok: true, note: 'the runner reschedules it on next contact if it is still blocked; resolve its blocker on the dashboard' });
      }
      if (req.method === 'POST' && p === '/v1/admin/cycles') {
        // Allow more revision cycles for ONE task in the current revision. `extra` is the total allowance (not an increment).
        admin(); const batch = String(body.batch_id || ''); const task = String(body.task_id || ''); const extra = Number(body.extra);
        const am = activeManifest(batch); if (!am || am.status !== 'active') throw httpErr(409, `batch ${batch} is not active`);
        if (!am.manifest.tasks.some((t) => t.id === task)) throw httpErr(400, `task ${task} is not in ${batch} revision ${am.manifest.revision}`);
        if (!Number.isInteger(extra) || extra < 0 || extra > 50) throw httpErr(400, 'extra must be an integer 0..50');
        setControl(`cycles:${batch}:${task}`, extra); audit(actor, 'allow-cycles', { batch, task, extra });
        sweepBlockers(); for (const w of waiters) w();
        return send(200, { ok: true, batch_id: batch, task_id: task, extra, note: 'the owning runner applies it on next contact' });
      }
      if (req.method === 'POST' && p === '/v1/admin/start-batch') {
        admin();
        return send(200, startBatch(body, actor));
      }
      const stopM = /^\/v1\/admin\/batch\/([^/]+)\/stop$/.exec(p);
      if (req.method === 'POST' && stopM) {
        admin();
        const r = db.prepare("UPDATE manifests SET status='stopped', stopped_at=? WHERE batch_id=? AND status='active'").run(now(), stopM[1]);
        audit(actor, 'stop', stopM[1]); for (const w of waiters) w();
        return send(200, { ok: true, stopped: r.changes });
      }
      const resM = /^\/v1\/admin\/blockers\/(\d+)\/resolve$/.exec(p);
      if (req.method === 'POST' && resM) {
        admin(); db.prepare("UPDATE blockers SET resolved_at=?, resolved_reason='owner' WHERE id=? AND resolved_at IS NULL").run(now(), Number(resM[1]));
        audit(actor, 'resolve-blocker', resM[1]); for (const w of waiters) w();
        return send(200, { ok: true });
      }
      if (req.method === 'GET' && p === '/v1/blockers') {
        const rows = db.prepare('SELECT id,key,batch_id,role,text,required_action,created_at FROM blockers WHERE resolved_at IS NULL' + (isAgent ? ' AND role=?' : '')).all(...(isAgent ? [role] : []));
        return send(200, { blockers: rows });
      }
      return send(404, { error: 'not found' });
    } catch (e) {
      if (e.status) return send(e.status, { error: e.message, details: e.details });
      console.error('[board] internal error', e && e.stack);
      return send(500, { error: 'internal error' });
    }
  }

  // Owner posts a brief; the board builds the manifest from the standard workflow + the brief, registers it,
  // and posts one kickoff request to all three agents so they start in parallel.
  function startBatch(body, actor = 'admin') {
    const batch = String(body.batch_id || '');
    if (!SLUG.test(batch)) throw httpErr(400, 'batch_id: letters, digits, . _ : - (max 80)');
    const brief = String(body.brief || '');
    if (brief.trim().length < 20) throw httpErr(400, 'brief is empty');
    if (brief.length > 400000) throw httpErr(400, 'brief too long (400k chars max)');
    if (looksSecret(brief)) throw httpErr(400, 'brief looks like it contains a credential; remove it');
    const wfName = String(body.workflow || 'standard');
    if (!/^[a-z0-9-]+$/.test(wfName)) throw httpErr(400, 'workflow name');
    const wfFile = path.join(__dirname, '..', 'workflows', `${wfName}.json`);
    if (!fs.existsSync(wfFile)) throw httpErr(400, `unknown workflow ${wfName}`);
    const cur = activeManifest(batch);
    if (cur && cur.status === 'active') throw httpErr(409, `${batch} is already active; stop it or use a new batch id`);
    const revision = cur ? cur.manifest.revision + 1 : 1;
    const title = String(body.title || brief.split('\n').find((l) => l.trim()) || batch).replace(/^#+\s*/, '').slice(0, 140);
    const m = JSON.parse(fs.readFileSync(wfFile, 'utf8').split('${BATCH}').join(batch));
    Object.assign(m, { batch_id: batch, revision, approved_by: 'owner (dashboard brief)', approved_at: now(),
      brief: { title, sha256: sha256(brief), text: brief } });
    m.objectives = [`Everything in brief "${title}" (sha256 ${sha256(brief).slice(0, 16)}…), each agent within its role`];
    m.acceptance_checks = m.acceptance_checks && m.acceptance_checks.length ? m.acceptance_checks : ['As stated in the brief'];
    const errs = validateManifest(m);
    if (errs.length) throw httpErr(400, 'workflow produced an invalid manifest', errs);
    db.prepare("UPDATE manifests SET status='superseded' WHERE batch_id=? AND status='active'").run(batch);
    db.prepare("INSERT INTO manifests(batch_id,revision,json,status,registered_at) VALUES (?,?,?,'active',?)").run(batch, revision, JSON.stringify(m), now());
    audit(actor, 'start-batch', { batch, revision, brief_sha256: m.brief.sha256 });
    const kick = postMessage('admin', { id: crypto.randomUUID(), schema: 1, batch_id: batch, manifest_rev: revision, type: 'request',
      recipients: ROLES.slice(), satisfies: 'brief', requested_action: 'Read the batch brief and start your part now', dedup_key: `kickoff:${revision}`,
      body: `New batch ${batch}: ${title}. The full brief is attached to your task prompt.` });
    return { ok: true, batch_id: batch, revision, kickoff: kick.id };
  }

  function statusSnapshot() {
    return {
      server_time: now(),
      controls: { global_pause: getControl('pause:global', false), agents: Object.fromEntries(ROLES.map((r) => [r, getControl(`pause:${r}`, false)])) },
      runners: db.prepare('SELECT role, last_contact, state FROM runners').all().map((r) => Object.assign(r, { state: parseJson(r.state || '{}', {}) })),
      manifests: db.prepare("SELECT batch_id, revision, status, registered_at, completed_at, stopped_at, json_extract(json,'$.brief.title') brief_title FROM manifests ORDER BY registered_at DESC LIMIT 20").all(),
      tasks: db.prepare('SELECT * FROM task_status ORDER BY updated_at DESC LIMIT 100').all(),
      blockers: db.prepare('SELECT id,key,batch_id,role,text,required_action,created_at,notified_at FROM blockers WHERE resolved_at IS NULL ORDER BY id DESC').all(),
      cleared_blockers: db.prepare("SELECT id,batch_id,role,text,created_at,resolved_at,resolved_reason FROM blockers WHERE resolved_reason LIKE 'auto:%' AND resolved_at > ? ORDER BY resolved_at DESC LIMIT 20").all(new Date(Date.now() - 24 * 3600e3).toISOString()),
      approvals: db.prepare('SELECT id, role, execution_id, batch_id, task_id, method, summary, created_at, decision FROM approvals WHERE closed_at IS NULL AND (decision IS NULL OR delivered_at IS NULL) ORDER BY id DESC').all().map((a) => Object.assign(a, { summary: parseJson(a.summary, { note: 'unreadable summary' }) })),
      interrupts: Object.fromEntries(ROLES.map((r) => [r, getControl(`interrupt:${r}`, null)])),
      retries: Object.fromEntries(ROLES.map((r) => [r, getControl(`retry:${r}`, null)])),
      cycle_allowances: cycleAllowances(),
      pinboards: db.prepare("SELECT batch_id FROM manifests WHERE status='active'").all().map((r) => { const pb = pinboard(r.batch_id); return { batch_id: pb.batch_id, total: pb.total, counts: pb.counts,
        open_by_role: Object.fromEntries(ROLES.map((ro) => [ro, pb.items.filter((i) => i.owners.includes(ro) && !['done', 'deferred'].includes(i.state)).length])) }; }),
      directives: db.prepare('SELECT id, batch_id, role, text, created_by, created_at FROM directives WHERE retired_at IS NULL ORDER BY id').all().map((d) => ({ ...d })),
      coordinator: { live: coordLive(), last_contact: getControl('coordinator:last_contact', null) },
      dispatch_reviews: db.prepare('SELECT execution_id, role, task_id, requested_at, decision, note, hold_until, decided_by FROM dispatch_reviews ORDER BY requested_at DESC LIMIT 20').all().map((d) => ({ ...d })),
      owner_gates: db.prepare("SELECT batch_id, json FROM manifests WHERE status='active'").all().flatMap((r) => pendingOwnerGates(JSON.parse(r.json), allMessages(r.batch_id))),
      messages: db.prepare('SELECT seq, json FROM messages ORDER BY seq DESC LIMIT 200').all().map((r) => Object.assign(JSON.parse(r.json), { seq: r.seq })),
      deliveries: db.prepare('SELECT d.* FROM deliveries d JOIN messages m ON m.id=d.message_id ORDER BY m.seq DESC LIMIT 600').all(),
    };
  }

  return { handle, postMessage, statusSnapshot, retryNotifications, sweepBlockers };
}

// Truncate each string field BEFORE serializing, so stored JSON is always valid.
function clip(v, n = 1000, depth = 0) {
  if (typeof v === 'string') return v.length > n ? v.slice(0, n) + '…[truncated]' : v;
  if (depth > 4 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => clip(x, n, depth + 1));
  return Object.fromEntries(Object.entries(v).slice(0, 50).map(([k, x]) => [k.slice(0, 80), clip(x, n, depth + 1)]));
}
function parseJson(s, fallback) { try { return JSON.parse(s); } catch { return fallback; } }
function httpErr(status, message, details) { const e = new Error(message); e.status = status; e.details = details; return e; }
function readJson(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > 1024 * 1024) { reject(httpErr(413, 'body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      try { const v = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; resolve(v && typeof v === 'object' && !Array.isArray(v) ? v : {}); }
      catch { reject(httpErr(400, 'invalid JSON')); }
    });
    req.on('error', reject);
  });
}

// Tailscale addresses: 100.64.0.0/10 and fd7a:115c:a1e0::/48. Loopback only with --allow-loopback (tests / ssh tunnel).
function checkBind(addr) {
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+$/.test(addr)) return;
  if (/^fd7a:115c:a1e0:/i.test(addr)) return;
  if ((addr === '127.0.0.1' || addr === '::1') && flag('allow-loopback')) return;
  throw new Error(`refusing to bind ${addr}: use this machine's Tailscale IP (tailscale ip -4), never 0.0.0.0 or a LAN/public address`);
}

const DASHBOARD_HTML = require('./dashboard-page')();

if (require.main === module) {
  const cmd = process.argv[2];
  if (['enroll', 'revoke', 'identities'].includes(cmd)) cliIdentity(cmd);
  else if (cmd === 'serve') {
    const bind = arg('bind'); const port = Number(arg('port', 7311));
    if (!bind) throw new Error('--bind <tailscale-ip> required');
    checkBind(bind);
    const db = openDb(arg('db', './data/board.sqlite'));
    const board = createBoard({ db, webhook: process.env.RELAY_OWNER_WEBHOOK || null,
      notify: { detail: process.env.RELAY_NOTIFY_DETAIL === 'full' ? 'full' : 'minimal', dashboardUrl: process.env.RELAY_DASHBOARD_URL || null } });
    setInterval(() => board.retryNotifications().catch(() => {}), 5 * 60e3).unref();
    // Time-based conditions (a runner stops reporting an execution) are re-checked even when nothing is posted.
    const sweep = () => { try { board.sweepBlockers(); } catch (e) { console.error('[board] blocker sweep failed', e && e.message); } };
    sweep(); setInterval(sweep, 60e3).unref();
    const srv = http.createServer((q, s) => board.handle(q, s));
    srv.requestTimeout = 70_000; srv.headersTimeout = 10_000;
    srv.listen(port, bind, () => console.log(`[board] listening on http://${bind}:${port} db=${arg('db', './data/board.sqlite')}`));
    const stop = () => { console.log('[board] stopping'); srv.close(); db.close(); process.exit(0); };
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
  } else {
    console.error('usage: board.js serve|enroll|revoke|identities ...'); process.exit(2);
  }
}

module.exports = { openDb, createBoard, checkBind };
