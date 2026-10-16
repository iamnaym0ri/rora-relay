#!/usr/bin/env node
'use strict';
// Build pinboard items from a batch requirement ledger (markdown table rows "| ID | criterion | Lead | … | State |").
//   node tools/ledger-to-pinboard.js <ledger.md> > items.json      then: relay coord seed <batch> items.json
// Owners come from the Lead column (server/android/imac, "all" = all three). The ledger's free-text state maps to:
//   open -> open; implemented… -> implemented; in progress / partial / unverified… -> in_progress.
// Seeding never downgrades: the board keeps the state of items it already has.
const fs = require('node:fs');
const ROLES = ['server', 'android', 'imac'];
const text = fs.readFileSync(process.argv[2], 'utf8');
let section = null; const items = [];
for (const line of text.split('\n')) {
  const h = /^##\s+(.+)$/.exec(line); if (h) { section = h[1].trim(); continue; }
  if (!/^\|\s*B4-/.test(line)) continue;
  const cells = line.split('|').slice(1, -1).map((c) => c.trim());
  const [id, criterion, lead] = cells; const stateText = cells[cells.length - 1] || '';
  const owners = /\ball\b/i.test(lead) ? ROLES.slice() : ROLES.filter((r) => new RegExp(`\\b${r}\\b`, 'i').test(lead));
  const head = stateText.split(' — ')[0].trim().toLowerCase();
  const state = head.startsWith('open') ? 'open' : head.startsWith('implemented') ? 'implemented' : 'in_progress';
  items.push({ id, section, title: criterion.replace(/\s+/g, ' ').slice(0, 300), owners: owners.length ? owners : ['android'], state, note: stateText.slice(0, 300) });
}
process.stdout.write(JSON.stringify(items, null, 1) + '\n');
console.error(`${items.length} items; owners ${JSON.stringify(items.reduce((a, i) => { const k = i.owners.join('+'); a[k] = (a[k] || 0) + 1; return a; }, {}))}; states ${JSON.stringify(items.reduce((a, i) => { a[i.state] = (a[i.state] || 0) + 1; return a; }, {}))}`);
