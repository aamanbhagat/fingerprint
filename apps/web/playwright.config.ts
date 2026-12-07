import { defineConfig, devices } from '@playwright/test';

const collector = process.env.E2E_COLLECTOR_URL ?? 'https://127.0.0.1:8443';
// Set E2E_BASE_URL to test an already-running build (e.g. `pnpm cf:preview` on :8787).
const external = !!process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    ignoreHTTPSErrors: true, // dev collector uses a self-signed certificate
    trace: 'off',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--ignore-certificate-errors'] },
      },
    },
  ],
  webServer: [
    {
      command: 'go run ./cmd/collector',
      cwd: '../../services/collector',
      url: `${collector}/healthz`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: true,
      env: { LISTEN_ADDR: '127.0.0.1:8443', TOR_EXIT_LIST_URL: '', GOTOOLCHAIN: 'local' },
      timeout: 120_000,
    },
    ...(external
      ? []
      : [
          {
            command: 'pnpm dev',
            url: 'http://localhost:3000',
            reuseExistingServer: true,
            env: { COLLECTOR_URL: collector, DATABASE_URL: process.env.DATABASE_URL ?? '' },
            timeout: 120_000,
          },
        ]),
  ],
});
