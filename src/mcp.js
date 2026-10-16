#!/usr/bin/env node
'use strict';
// Minimal MCP (stdio) server exposing the rora-relay agent toolset to Codex.
// Register once per machine:  codex mcp add rora_relay -- node /ABS/PATH/rora-relay/src/mcp.js
// MCP servers run outside Codex's command sandbox, so publishing does not require network access from the sandbox.
process.removeAllListeners('warning');
const readline = require('node:readline');
const { loadConfig } = require('./lib/client');
const ops = require('./ops');
const { TYPES, TASK_STATES, ROLES } = require('./lib/contract');

const S = (props, required) => ({ type: 'object', properties: props, required: required || [], additionalProperties: false });
const str = (d) => ({ type: 'string', description: d });
const TOOLS = [
  { name: 'post_message', description: 'Publish ONE structured handoff (injection) to the group board, then end your turn. Durable locally before network send; safe to retry (same dedup key => same message).',
    inputSchema: S({
      type: { type: 'string', enum: TYPES }, recipients: { type: 'array', items: { type: 'string', enum: ROLES }, description: 'agents that must act; everyone else sees it as context' },
      execution_id: str('from your prompt'), task_id: str('task id'), causation_id: str('message id that triggered this work'), satisfies: str('dependency this satisfies, e.g. client-source'),
      requested_action: str('exact next action for the recipient'),
      source: S({ repo: str('e.g. github.com/owner/rora'), commit: str('full 40-hex commit'), ref: str('branch') }, ['repo', 'commit']),
      artifacts: { type: 'array', items: S({ uri: str('retrievable URI'), sha256: str('64-hex'), kind: str('optional') }, ['uri', 'sha256']) },
      evidence: { type: 'array', items: { type: 'string' }, description: 'short evidence lines: test commands + results, file hashes, build ids' },
      body: str('injection text: completed action, results, unresolved issues (<=4000 chars, no secrets)'),
      batch_id: str('only if not running under an execution_id'), manifest_rev: { type: 'integer' }, dedup_key: str('optional stable key'),
    }, ['type', 'recipients', 'body']) },
  { name: 'read_inbox', description: 'Read recent group-board messages (non-blocking). Do not use this to wait; the runner wakes you.', inputSchema: S({ after: { type: 'integer' }, limit: { type: 'integer' } }) },
  { name: 'acknowledge_message', description: 'Record receipt/processing of a message. Not evidence of task success.', inputSchema: S({ message_id: str('uuid'), stage: { type: 'string', enum: ['received', 'processed'] }, note: str('optional') }, ['message_id']) },
  { name: 'set_task_status', description: 'Report task progress for the owner dashboard (informational; does not schedule or complete work).',
    inputSchema: S({ state: { type: 'string', enum: TASK_STATES }, execution_id: str('from your prompt'), batch_id: str('optional'), task_id: str('optional'), detail: str('short detail') }, ['state']) },
  { name: 'update_pinboard', description: 'Record progress on batch pinboard items you own (in_progress, implemented, verified). Call before post_message for every item this turn moved.',
    inputSchema: S({ execution_id: str('from your prompt'), items: { type: 'array', items: S({ id: str('pinboard item id, e.g. B4-07.7'), state: { type: 'string', enum: ['in_progress', 'implemented', 'verified'] }, note: str('short evidence pointer (commit, report path)') }, ['id', 'state']) } }, ['execution_id', 'items']) },
  { name: 'check_go', description: 'Call immediately before any build/install/deploy side effect. Stop if go=false.', inputSchema: S({ action: str('e.g. android-build, android-install, ios-build, ios-install'), execution_id: str('from your prompt'), state_verified: str('only on an owner retry: what you verified about the current state before this side effect') }, ['action', 'execution_id']) },
];
const HANDLERS = { update_pinboard: ops.updatePinboard, post_message: ops.postMessage, read_inbox: ops.readInbox, acknowledge_message: ops.acknowledge, set_task_status: ops.setTaskStatus, check_go: ops.checkGo };

let cfg = null; let cfgErr = null;
try { cfg = loadConfig(process.env.RELAY_CONFIG); } catch (e) { cfgErr = e.message; }

const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  const reply = (result) => out({ jsonrpc: '2.0', id: m.id, result });
  const fail = (code, message) => out({ jsonrpc: '2.0', id: m.id, error: { code, message } });
  try {
    if (m.method === 'initialize') return reply({ protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'rora_relay', version: '1.0.0' } });
    if (m.method === 'notifications/initialized' || m.id === undefined) return;
    if (m.method === 'ping') return reply({});
    if (m.method === 'tools/list') return reply({ tools: TOOLS });
    if (m.method === 'tools/call') {
      const h = HANDLERS[m.params.name];
      if (!h) return fail(-32602, `unknown tool ${m.params.name}`);
      // Re-read the config per call: a board move or token rotation reaches an MCP process Codex keeps running.
      try { cfg = loadConfig(process.env.RELAY_CONFIG); cfgErr = null; } catch (e) { cfgErr = e.message; }
      if (!cfg) return reply({ isError: true, content: [{ type: 'text', text: `rora-relay not configured: ${cfgErr}` }] });
      try {
        const r = await h(cfg, m.params.arguments || {});
        const isError = r && (r.status === 'rejected' || r.go === false);
        return reply({ isError: Boolean(r && r.status === 'rejected'), content: [{ type: 'text', text: JSON.stringify(r, null, 1) }], structuredContent: Array.isArray(r) ? { messages: r } : r, _meta: { denied: isError } });
      } catch (e) { return reply({ isError: true, content: [{ type: 'text', text: e.message }] }); }
    }
    return fail(-32601, `method not found: ${m.method}`);
  } catch (e) { return fail(-32603, e.message); }
});
