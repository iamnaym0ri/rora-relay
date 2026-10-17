#!/usr/bin/env node
'use strict';
// Fake `claude` CLI for tests: --version, and `-p --output-format stream-json` turns that emit realistic events.
// FAKE_CLAUDE_LOG: append argv as JSON per call. FAKE_CLAUDE_MODE: quick (default) | slow | fail.
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('2.1.302 (Claude Code)'); process.exit(0); }
let prompt = ''; try { prompt = fs.readFileSync(0, 'utf8'); } catch {}
if (process.env.FAKE_CLAUDE_LOG) fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, JSON.stringify({ args, prompt_len: prompt.length, cwd: process.cwd() }) + '\n');
const sid = args[args.indexOf('--session-id') + 1] !== undefined && args.includes('--session-id') ? args[args.indexOf('--session-id') + 1] : args[args.indexOf('--resume') + 1];
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
out({ type: 'system', subtype: 'init', session_id: sid, model: args[args.indexOf('--model') + 1], mcp_servers: [{ name: 'rora_relay', status: 'connected' }] });
out({ type: 'assistant', session_id: sid, message: { content: [{ type: 'text', text: 'Working on it.' }, { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'git status' } }] } });
out({ type: 'user', session_id: sid, message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'clean' }] } });
out({ type: 'assistant', session_id: sid, message: { content: [{ type: 'tool_use', id: 't2', name: 'mcp__rora_relay__update_pinboard', input: {} }, { type: 'tool_use', id: 't3', name: 'Edit', input: { file_path: 'src/a.js' } }] } });
const mode = process.env.FAKE_CLAUDE_MODE || 'quick';
const finish = () => { out(mode === 'fail' ? { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'boom', session_id: sid } : { type: 'result', subtype: 'success', is_error: false, result: 'done', session_id: sid, total_cost_usd: 0.42, usage: { input_tokens: 10, output_tokens: 5 } }); process.exit(0); };
if (mode === 'slow') setTimeout(finish, 60000); else finish();
