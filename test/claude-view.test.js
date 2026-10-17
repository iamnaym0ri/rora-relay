'use strict';
// relay watch (Claude engine) view: messages in full, tool calls folded into grouped rows, handoffs and failures
// called out, a turn footer; colour only when asked; --detail lists every call.
const test = require('node:test');
const assert = require('node:assert');
const { createView } = require('../src/lib/claude-view');

const tu = (id, name, input) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } });
const say = (text) => ({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
const res = (id, content, is_error) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content, is_error }] } });
const EVENTS = [
  say('Starting from review **#224**; next is `server-assemble`.'),
  tu('a', 'Bash', { command: 'git status', description: 'Check worktree is clean' }), res('a', ''),
  tu('b', 'Read', { file_path: '/w/docs/ledger.md' }), res('b', 'x'),
  tu('c', 'Bash', { command: 'npm test', description: 'Run contract tests' }), res('c', 'FAIL seat.test.ts\nmore', true),
  say('Fixing the filter.'),
  tu('d', 'Edit', { file_path: '/w/src/projection.ts' }), res('d', 'ok'),
  tu('e', 'mcp__rora_relay__post_message', { type: 'source-ready', satisfies: 'server-source' }), res('e', '{}'),
  { type: 'result', subtype: 'success', duration_ms: 842000, total_cost_usd: 2.41 },
];
const run = (opts) => { const v = createView(opts); return [v.header({ id: 't1', clientId: 'server-x.a1', started_at: '2026-10-17T03:32:10Z' }, 'server'), ...EVENTS.map((e) => v.feed(e))].filter(Boolean).join('\n'); };

test('claude view: readable story by default', () => {
  const out = run({ width: 90 });
  assert.doesNotMatch(out, /\x1b\[/, 'no colour codes unless asked');
  assert.match(out, /━━ server · turn started 03:32Z/);
  assert.match(out, /● Claude\n {2}Starting from review #224; next is server-assemble\./, 'markdown markers removed');
  assert.match(out, /⎿ ran 2 commands +Check worktree is clean · Run contract tests\n {4}read 1 file +ledger\.md/);
  assert.match(out, /✗ Run contract tests → FAIL seat\.test\.ts/);
  assert.match(out, /edited 1 file +projection\.ts/);
  assert.match(out, /◆ handoff: posting source-ready \(server-source\)/);
  assert.match(out, /✓ turn complete · 14m 02s · 5 tool calls · \$2\.41/);
  assert.doesNotMatch(out, /git status/, 'commands are summarised by their description');
});

test('claude view: colour and --detail', () => {
  assert.match(run({ color: true }), /\x1b\[1;34m●/);
  const d = run({ detail: true });
  assert.match(d, /\$ Check worktree is clean: git status/);
  assert.match(d, /· read \/w\/docs\/ledger\.md\n {4}↳ x/);
  assert.doesNotMatch(d, /⎿/);
});

test('claude view: long text wraps to the terminal width', () => {
  const v = createView({ width: 60 });
  const out = v.feed(say('word '.repeat(60)));
  for (const l of out.split('\n')) assert.ok(l.length <= 60, `line too long: ${l.length}`);
});
