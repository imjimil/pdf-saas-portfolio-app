import { defineConfig, devices } from '@playwright/test';

// Matched against the file and test titles (and project name, hence not just /office/).
const OFFICE = /office\.spec\.ts|every office pair|office engine worker/;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  // Office (LibreOffice) tests run last, one browser per project: several LibreOffice instances starting at once
  // on one machine stall each other, which a real tab (one instance) never does.
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] }, grepInvert: OFFICE },
    { name: 'webkit-iphone', use: { ...devices['iPhone 15'] }, grepInvert: OFFICE },
    { name: 'webkit-ipad', use: { ...devices['iPad Pro 11'] }, grepInvert: OFFICE },
    { name: 'office-chromium', use: { ...devices['Desktop Chrome'] }, grep: OFFICE, dependencies: ['chromium-desktop', 'webkit-iphone', 'webkit-ipad'] },
    { name: 'office-iphone', use: { ...devices['iPhone 15'] }, grep: OFFICE, dependencies: ['office-chromium'] },
  ],
  webServer: {
    command: 'npm run build -- --mode test && npm run preview -- --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
