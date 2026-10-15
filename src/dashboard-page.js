'use strict';
// Bundle local assets once at board startup. No new public routes or runtime dependencies.
const fs = require('node:fs');
const path = require('node:path');
module.exports = function dashboardPage() {
  const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
  const scripts = ['dashboard-model.js', 'dashboard.js'].map(name => `<script>${read(name).replace(/<\/script/gi, '<\\/script')}</script>`).join('\n');
  return read('dashboard.html').replace('<!-- relay:styles -->', () => `<style>${read('dashboard.css')}</style>`).replace('<!-- relay:scripts -->', () => scripts);
};
