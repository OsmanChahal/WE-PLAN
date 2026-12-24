import { defineConfig, devices } from '@playwright/test';

/** Needs "npx supabase start". See the README. */
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    ...devices['Pixel 7'],
    // The full browser. The default cut-down one cannot show notifications.
    channel: 'chromium',
    baseURL: 'http://localhost:4173/WE-PLAN/',
    timezoneId: 'Asia/Riyadh',
    locale: 'en-GB',
    // Shows the 3D figures without a graphics card.
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
      // For computers that already have a Chromium.
      executablePath: process.env.CHROMIUM_PATH || undefined,
    },
  },
  webServer: {
    command: 'npm run build -- --mode test && npm run preview',
    url: 'http://localhost:4173/WE-PLAN/',
    reuseExistingServer: !process.env.CI,
  },
});
