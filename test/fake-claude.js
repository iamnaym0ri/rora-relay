#!/usr/bin/env node
'use strict';
// Fake `claude` CLI for tests: --version, and `-p --output-format stream-json` turns that emit realistic events.
// FAKE_CLAUDE_LOG: append argv as JSON per call. FAKE_CLAUDE_MODE: quick (default) | slow | fail.
// Context size (shapes as emitted by claude-code 2.1.330), all optional:
//  FAKE_CLAUDE_CTX: the final main-session request's context in tokens (split over input/cache-read/cache-creation);
//    adds a larger sub-agent message and a trailing <synthetic> all-zero message, both of which must be ignored.
//  FAKE_CLAUDE_WINDOW: result.modelUsage contextWindow of the main model ("none" = no modelUsage at all).
//  FAKE_CLAUDE_COMPACT: "auto" or "manual" emits a system compact_boundary event.
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('2.1.302 (Claude Code)'); process.exit(0); }
let prompt = ''; try { prompt = fs.readFileSync(0, 'utf8'); } catch {}
if (process.env.FAKE_CLAUDE_LOG) fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, JSON.stringify({ args, prompt_len: prompt.length, cwd: process.cwd() }) + '\n');
const sid = args[args.indexOf('--session-id') + 1] !== undefined && args.includes('--session-id') ? args[args.indexOf('--session-id') + 1] : args[args.indexOf('--resume') + 1];
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const MODEL = 'claude-opus-5-5';
const ctx = Number(process.env.FAKE_CLAUDE_CTX) || 0;
const usage = (n) => (n ? { usage: { input_tokens: 3, cache_creation_input_tokens: Math.floor(n / 10), cache_read_input_tokens: n - 3 - Math.floor(n / 10), output_tokens: 50 } } : {});
out({ type: 'system', subtype: 'init', session_id: sid, model: args[args.indexOf('--model') + 1], mcp_servers: [{ name: 'rora_relay', status: 'connected' }] });
if (process.env.FAKE_CLAUDE_COMPACT) out({ type: 'system', subtype: 'compact_boundary', session_id: sid, uuid: 'u-c', compact_metadata: { trigger: process.env.FAKE_CLAUDE_COMPACT, pre_tokens: 167000, post_tokens: 9000 } });
out({ type: 'assistant', session_id: sid, parent_tool_use_id: null, message: Object.assign({ model: MODEL, content: [{ type: 'text', text: 'Working on it.' }, { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'git status' } }] }, usage(ctx ? Math.floor(ctx / 2) : 0)) });
out({ type: 'user', session_id: sid, message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'clean' }] } });
out({ type: 'assistant', session_id: sid, parent_tool_use_id: null, message: Object.assign({ model: MODEL, content: [{ type: 'tool_use', id: 't2', name: 'mcp__rora_relay__update_pinboard', input: {} }, { type: 'tool_use', id: 't3', name: 'Edit', input: { file_path: 'src/a.js' } }] }, usage(ctx)) });
if (ctx) {
  out({ type: 'assistant', session_id: sid, parent_tool_use_id: 't9', message: Object.assign({ model: 'claude-haiku-4-5', content: [{ type: 'text', text: 'sub-agent' }] }, usage(ctx * 3)) });
  out({ type: 'assistant', session_id: sid, parent_tool_use_id: null, message: Object.assign({ model: '<synthetic>', content: [{ type: 'text', text: 'API Error' }] }, { usage: { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 } }) });
}
const win = process.env.FAKE_CLAUDE_WINDOW;
const modelUsage = win && win !== 'none' ? { modelUsage: { 'claude-haiku-4-5': { contextWindow: 200000, canonicalModel: 'claude-haiku-4-5' }, [MODEL]: { contextWindow: Number(win), maxOutputTokens: 128000, canonicalModel: MODEL } } } : {};
const mode = process.env.FAKE_CLAUDE_MODE || 'quick';
const finish = () => { out(mode === 'fail' ? { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'boom', session_id: sid } : Object.assign({ type: 'result', subtype: 'success', is_error: false, result: 'done', session_id: sid, total_cost_usd: 0.42, usage: { input_tokens: 10, output_tokens: 5 } }, modelUsage)); process.exit(0); };
if (mode === 'slow') setTimeout(finish, 60000); else finish();
