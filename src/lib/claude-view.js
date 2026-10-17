'use strict';
// Renders a Claude engine turn (stream-json events) as a readable live feed for `relay watch`:
//   - a header per turn (role, task, start time, model);
//   - Claude's own messages in full, word-wrapped, with light markdown (bold, `code`, headings, bullets);
//   - the tool calls between two messages folded into a grouped block (commands, edits, reads, searches, relay);
//   - relay handoffs and failed tool calls called out on their own line;
//   - a footer per turn (outcome, duration, tool calls, cost).
// Colours only on a terminal, and never with NO_COLOR. --detail shows every tool call and the first line of its result.
const path = require('node:path');

const EDIT = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];

function createView({ color = false, width = 100, detail = false } = {}) {
  const sgr = (code) => (s) => (color ? `\x1b[${code}m${s}\x1b[0m` : String(s));
  const c = { bold: sgr('1'), dim: sgr('2'), gray: sgr('90'), red: sgr('31'), green: sgr('32'), yellow: sgr('33'), blue: sgr('34'), magenta: sgr('35'), cyan: sgr('36'), boldBlue: sgr('1;34'), boldMagenta: sgr('1;35') };
  const W = Math.max(50, Math.min(width, 120));
  const short = (x, n) => { const s = String(x || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
  const hhmm = (t) => (t ? new Date(t).toISOString().slice(11, 16) : '');
  const dur = (ms) => { const s = Math.round(ms / 1000); return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`; };

  // Light markdown for Claude's text: wrap each paragraph, keep list/heading/code-fence structure.
  const inline = (s) => s.replace(/\*\*([^*]+)\*\*/g, (_, x) => c.bold(x)).replace(/`([^`]+)`/g, (_, x) => c.cyan(x));
  const visible = (s) => s.replace(/\x1b\[[0-9;]*m/g, '').length;
  const wrap = (s, indent, first = indent) => { // markdown applied first; widths ignore the colour codes
    const out = []; let line = first; let started = false;
    for (const w of inline(s).split(/\s+/).filter(Boolean)) {
      if (started && visible(line) + 1 + visible(w) > W) { out.push(line); line = indent; started = false; }
      line += (started ? ' ' : '') + w; started = true;
    }
    out.push(line);
    return out.join('\n');
  };
  const text = (t) => {
    const out = []; let fence = false;
    for (const raw of String(t).trim().split('\n')) {
      if (/^\s*```/.test(raw)) { fence = !fence; continue; }
      if (fence) { out.push(c.cyan(`    ${raw}`)); continue; }
      if (!raw.trim()) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
      const h = /^\s*#{1,6}\s+(.*)$/.exec(raw); if (h) { out.push(`  ${c.bold(c.yellow(h[1]))}`); continue; }
      const b = /^(\s*)([-*]|\d+[.)])\s+(.*)$/.exec(raw);
      if (b) { const pad = '  ' + ' '.repeat(Math.min(b[1].length, 6)); const mark = /\d/.test(b[2]) ? b[2] : '•'; out.push(wrap(b[3], `${pad}${' '.repeat(mark.length + 1)}`, `${pad}${mark} `)); continue; }
      out.push(wrap(raw.trim(), '  '));
    }
    return out.join('\n');
  };

  // Tool calls between two messages, grouped by kind.
  const KINDS = [['command', 'ran', 'command', 'commands'], ['edit', 'edited', 'file', 'files'], ['read', 'read', 'file', 'files'], ['search', 'searched', 'pattern', 'patterns'], ['relay', 'relay', 'call', 'calls'], ['plan', 'plan', 'update', 'updates'], ['other', 'used', 'tool', 'tools']];
  const kind = (u) => {
    const i = u.input || {}; const n = u.name || '';
    if (n === 'Bash') return ['command', i.description || short(i.command, 70)];
    if (EDIT.includes(n)) return ['edit', path.basename(i.file_path || i.notebook_path || '')];
    if (n === 'Read') return ['read', path.basename(i.file_path || '')];
    if (n === 'Grep' || n === 'Glob') return ['search', short(i.pattern, 40)];
    if (n.startsWith('mcp__')) return ['relay', n.split('__').slice(2).join('__')];
    if (n === 'TodoWrite') return ['plan', ''];
    return ['other', n];
  };
  let acts = []; const uses = new Map(); let calls = 0; let turnStart = null;
  const block = () => {
    if (!acts.length) return '';
    const g = new Map(); for (const u of acts) { const [k, w] = kind(u); if (!g.has(k)) g.set(k, []); g.get(k).push(w); }
    acts = [];
    const rows = KINDS.filter(([k]) => g.has(k)).map(([k, verb, one, many]) => {
      const w = g.get(k); const uniq = [...new Set(w.filter(Boolean))];
      const label = `${verb} ${w.length} ${w.length === 1 ? one : many}  `.padEnd(20);
      const list = uniq.slice(0, 4).join(c.dim(' · ')) + (uniq.length > 4 ? c.dim(` +${uniq.length - 4} more`) : '');
      return `${label}${short(list, 9999)}`;
    });
    return '\n' + rows.map((r, n) => c.gray(`  ${n === 0 ? '⎿' : ' '} ${r}`)).join('\n');
  };
  const toolLine = (u) => { // --detail
    const i = u.input || {}; const n = u.name || '';
    if (n === 'Bash') return `${c.gray('  $')} ${i.description ? c.gray(`${short(i.description, 90)}: `) : ''}${short(i.command, 160)}`;
    if (EDIT.includes(n)) return `${c.yellow('  ✎')} ${n.toLowerCase()} ${i.file_path || i.notebook_path || ''}`;
    if (n === 'Read') return c.gray(`  · read ${i.file_path || ''}${i.offset ? ` (from line ${i.offset})` : ''}`);
    if (n === 'Grep' || n === 'Glob') return c.gray(`  · ${n.toLowerCase()} ${short(i.pattern, 90)}${i.path ? ` in ${i.path}` : ''}`);
    if (n.startsWith('mcp__')) return c.magenta(`  ◆ relay ${n.split('__').slice(2).join('__')}${i.type ? ` (${i.type})` : ''}`);
    if (n === 'TodoWrite') return c.gray(`  ☐ plan: ${(i.todos || []).map((t) => `${t.status === 'completed' ? '✓' : t.status === 'in_progress' ? '…' : '·'} ${short(t.content, 40)}`).join(' | ')}`);
    return c.gray(`  · ${n} ${short(JSON.stringify(i), 110)}`);
  };
  const resultText = (r) => String(Array.isArray(r.content) ? r.content.map((x) => x.text || '').join('\n') : r.content || '');

  // Turn header (from the runner's turn metadata), then one rendered string (possibly '') per event.
  function header(meta, role) {
    acts = []; uses.clear(); calls = 0; turnStart = meta.started_at || null;
    const task = String(meta.clientId || '').replace(/\.a\d+$/, '');
    const title = ` ${role || 'agent'} · turn started ${hhmm(meta.started_at)}Z `;
    return `\n${c.boldBlue(`━━${title}${'━'.repeat(Math.max(4, W - title.length - 2))}`)}\n${c.gray(`  execution ${task}   turn ${meta.id}`)}`;
  }
  function feed(ev) {
    if (ev.type === 'system' && ev.subtype === 'init') return c.gray(`  model ${ev.model || '?'} · session ${ev.session_id || '?'}`);
    if (ev.type === 'assistant') {
      const out = [];
      for (const b of (ev.message && ev.message.content) || []) {
        if (b.type === 'tool_use') {
          calls += 1; uses.set(b.id, b);
          if (detail) { out.push(toolLine(b)); continue; }
          acts.push(b);
          if ((b.name || '').endsWith('__post_message')) { const f = block(); if (f) out.push(f); out.push(c.boldMagenta(`  ◆ handoff: posting ${(b.input && b.input.type) || 'message'}${b.input && b.input.satisfies ? ` (${b.input.satisfies})` : ''}`)); }
          else if (acts.length >= 6) out.push(block());
        } else if (b.type === 'text' && b.text && b.text.trim()) {
          const f = block(); if (f) out.push(f);
          out.push(`\n${c.boldBlue('●')} ${c.bold('Claude')}\n${text(b.text)}`);
        }
      }
      return out.join('\n');
    }
    if (ev.type === 'user') {
      const out = [];
      for (const r of ((ev.message && ev.message.content) || []).filter((x) => x.type === 'tool_result')) {
        const u = uses.get(r.tool_use_id); const lines = resultText(r).split('\n').map((l) => l.trim()).filter(Boolean);
        if (r.is_error) {
          const what = u ? (u.name === 'Bash' ? (u.input.description || short(u.input.command, 60)) : `${u.name}`) : 'tool';
          const f = detail ? '' : block(); if (f) out.push(f);
          out.push(`${c.red('  ✗')} ${c.red(short(what, 70))}${lines[0] ? c.gray(` → ${short(lines[0], W - 20)}`) : ''}`);
        } else if (detail && lines.length) out.push(c.gray(`    ↳ ${short(lines[0], 140)}${lines.length > 1 ? ` (+${lines.length - 1} lines)` : ''}`));
      }
      return out.join('\n');
    }
    if (ev.type === 'result') {
      const ok = !ev.is_error && ev.subtype === 'success';
      const ms = ev.duration_ms || (turnStart ? Date.now() - Date.parse(turnStart) : 0);
      const bits = [ok ? 'turn complete' : `turn ${ev.subtype || 'failed'}`, ms ? dur(ms) : '', `${calls} tool call${calls === 1 ? '' : 's'}`, ev.total_cost_usd != null ? `$${Number(ev.total_cost_usd).toFixed(2)}` : ''].filter(Boolean).join(' · ');
      const f = block();
      return [f, `\n${(ok ? c.green : c.red)(`${ok ? '✓' : '✗'} ${bits}`)}`, !ok && ev.result ? c.red(`  ${short(ev.result, W)}`) : ''].filter(Boolean).join('\n');
    }
    return '';
  }
  return { header, feed, flush: block };
}

module.exports = { createView };
