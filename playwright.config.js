const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './test/ui', testMatch: '*.spec.js', fullyParallel: false, workers: 1,
  timeout: 30000, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:7461', viewport: { width: 1440, height: 1000 }, trace: 'retain-on-failure' },
  webServer: { command: 'node test/ui/preview-server.js', url: 'http://127.0.0.1:7461', reuseExistingServer: false },
});
