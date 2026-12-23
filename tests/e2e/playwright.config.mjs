import { defineConfig } from '@playwright/test';
import { join } from 'node:path';

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

if (!process.env.TEST_WORKER_INDEX) {
  process.env.INCIDENTFLOW_RUN_DIR = mkdtempSync(join(tmpdir(), 'incidentflow-e2e-'));
}
const REPORT_DIR = process.env.INCIDENTFLOW_RUN_DIR;

export default defineConfig({
  testDir: './specs',
  globalSetup: './harness/global-setup.mjs',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  outputDir: join(REPORT_DIR, 'artifacts'),
  reporter: [['list'], ['json', { outputFile: join(REPORT_DIR, 'report.json') }]],
  use: {
    headless: true,
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    screenshot: 'only-on-failure',
    trace: 'off',
  },
});
