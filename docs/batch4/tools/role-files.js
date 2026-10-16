#!/usr/bin/env node
'use strict';
// Batch 4 setup helper, run by each machine's setup agent from the read-only relay context checkout.
//   node <ctx>/docs/batch4/tools/role-files.js check   [--config <relay config>]   read-only readiness report
//   node <ctx>/docs/batch4/tools/role-files.js install [--config <relay config>]   install this role's brief byte-exact
// The brief is taken from the git blob at the context checkout's HEAD (never the working-tree file, which may have
// CRLF line endings on Windows) and must hash to the manifest's roles.<role>.brief_sha256. An existing different file
// is backed up first. Prints no secrets; never touches the runner, Codex, the board or any worktree.
process.removeAllListeners('warning');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const CTX = path.resolve(__dirname, '..', '..', '..');
const { loadConfig, expand } = require(path.join(CTX, 'src', 'lib', 'client'));

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const git = (args, cwd) => execFileSync('git', ['-C', cwd, ...args], { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const out = (o) => console.log(JSON.stringify(o, null, 1));

const cfg = loadConfig(opt('config'));
const role = cfg.role;
const head = git(['rev-parse', 'HEAD'], CTX).toString().trim();
const manifest = JSON.parse(git(['cat-file', 'blob', 'HEAD:manifests/main-b4/MAIN-B4.json'], CTX).toString('utf8'));
const want = manifest.roles[role] && manifest.roles[role].brief_sha256;
const blob = git(['cat-file', 'blob', `HEAD:docs/batch4/roles/${role}.md`], CTX);
if (!want || sha(blob) !== want) { out({ ok: false, reason: `context ${head}: roles/${role}.md hashes to ${sha(blob)}, manifest wants ${want}` }); process.exit(1); }

const briefFile = cfg.role_brief_file ? expand(cfg.role_brief_file) : null;
const cpFile = cfg.checkpoint_file ? expand(cfg.checkpoint_file) : null;
const wt = (cfg.worktrees || {})[manifest.roles[role].worktree];
const wtState = (() => {
  if (!wt) return { mapped: false };
  try {
    const g = (...a) => git(a, wt).toString().trim();
    return { mapped: true, path: wt, is_git: fs.existsSync(path.join(wt, '.git')), branch: g('rev-parse', '--abbrev-ref', 'HEAD'), head: g('rev-parse', 'HEAD'), dirty_files: g('status', '--porcelain').split('\n').filter(Boolean).length };
  } catch (e) { return { mapped: true, path: wt, error: e.message.split('\n')[0] }; }
})();

// Runner state, read-only: is it idle (no running/approval/completing/scheduled/retry work)?
const runnerState = (() => {
  const f = path.join(cfg.state_dir, 'runner.sqlite'); if (!fs.existsSync(f)) return { state_db: false };
  try {
    const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(f, { readOnly: true });
    try {
      const busy = d.prepare("SELECT id, batch_id, task_id, state FROM executions WHERE state IN ('running','awaiting_approval','completing','scheduled','retry_wait')").all();
      return { idle: busy.length === 0, busy, main_b4_sessions: d.prepare("SELECT COUNT(*) n FROM sessions WHERE batch_id='MAIN-B4'").get().n };
    } finally { d.close(); }
  } catch (e) { return { error: e.message.split('\n')[0] }; }
})();

let installed = null;
if (argv[0] === 'install') {
  if (!briefFile) { out({ ok: false, reason: 'relay config has no role_brief_file; add "role_brief_file": "~/.config/rora-relay/role-brief.md"' }); process.exit(1); }
  let backup = null;
  if (fs.existsSync(briefFile) && sha(fs.readFileSync(briefFile)) !== want) {
    backup = `${briefFile}.pre-main-b4-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    fs.copyFileSync(briefFile, backup);
  }
  fs.writeFileSync(briefFile, blob, { mode: 0o600 });
  installed = { file: briefFile, backup };
} else if (argv[0] !== 'check') { console.error('usage: role-files.js check|install [--config <file>]'); process.exit(2); }

const briefNow = briefFile && fs.existsSync(briefFile) ? sha(fs.readFileSync(briefFile)) : null;
const report = {
  ok: briefNow === want && wtState.mapped && wtState.is_git === true,
  role, context_commit: head, manifest_batch: `${manifest.batch_id} r${manifest.revision}`,
  role_brief: { file: briefFile, sha256: briefNow, expected: want, match: briefNow === want },
  checkpoint_file: { file: cpFile, exists: Boolean(cpFile && fs.existsSync(cpFile)), bytes: cpFile && fs.existsSync(cpFile) ? fs.statSync(cpFile).size : 0, imported_chars_max: 12000 },
  worktree_rora: wtState, codex_transport: cfg.codex_transport || null, full_access: cfg.codex_full_access === true, runner: runnerState,
};
if (installed) report.installed = installed;
out(report);
process.exit(report.ok ? 0 : 1);
