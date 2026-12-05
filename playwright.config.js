import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.TEST_BASE_URL || 'http://127.0.0.1:4174';

export default defineConfig({
  testDir: './tests',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium', viewport: { width: 375, height: 812 } } },
  ],
  webServer: process.env.TEST_BASE_URL ? undefined : {
    command: 'npm run serve', url: baseURL, reuseExistingServer: !process.env.CI,
  },
});
