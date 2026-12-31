import { defineConfig, devices } from '@playwright/test';

// E2E tests run against the dev servers (frontend :5173 → API :4000, MongoDB sanyod_replica).
const baseURL = process.env.REPLICA_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL,
    // The site opens in Hindi. The tests read English texts, so their visitor has chosen English before:
    // /courses then opens as /en/courses. language.spec.ts starts without a choice.
    storageState: { cookies: [], origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: 'sanyod.lang', value: 'en' }] }] },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
