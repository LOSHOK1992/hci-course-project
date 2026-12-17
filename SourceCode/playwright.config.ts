import { defineConfig, devices } from '@playwright/test'
const baseURL = 'http://127.0.0.1:5183'
import { existsSync } from 'node:fs'
const channel =
  process.env.PW_CHANNEL ??
  (process.platform === 'win32' &&
  existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
    ? 'chrome'
    : undefined)
export default defineConfig({
  testDir: 'tests/e2e',
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure', timezoneId: 'Asia/Shanghai' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5183 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
})
