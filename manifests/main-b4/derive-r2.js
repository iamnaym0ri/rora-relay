// Derives MAIN-B4 revision 2 from revision 1: budgets only.
// Same 27 tasks, requirements, instructions, brief and role-brief hashes. Only the revision number,
// budgets.max_turns_per_role and per-task max_cycles change (each limit above 1 is doubled).
const fs = require('fs'); const path = require('path');
const dir = __dirname;
const r1 = JSON.parse(fs.readFileSync(path.join(dir, 'MAIN-B4.json'), 'utf8'));
const r2 = JSON.parse(JSON.stringify(r1));
r2.revision = 2;
r2.budgets.max_turns_per_role = 60;
for (const t of r2.tasks) { const c = t.max_cycles || r1.budgets.max_cycles; if (c > 1) t.max_cycles = c * 2; }
fs.writeFileSync(path.join(dir, 'MAIN-B4-r2.json'), JSON.stringify(r2, null, 2) + '\n');
console.log('wrote MAIN-B4-r2.json');
