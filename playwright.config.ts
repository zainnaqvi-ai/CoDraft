import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 90000,
  use: { channel: 'chrome', screenshot: 'only-on-failure', actionTimeout: 10000 },
})
