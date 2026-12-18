import { defineConfig } from '@playwright/test'
import config from './playwright.config'

const baseURL = 'http://127.0.0.1:5184/hci-course-project/'
export default defineConfig({
  ...config,
  testDir: './tests/preview',
  use: { ...config.use, baseURL },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5184 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
})
