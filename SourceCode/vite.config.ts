import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/hci-course-project/' : '/',
  plugins: [react()],
  test: { include: ['tests/unit/**/*.test.{ts,tsx}'], environment: 'node', restoreMocks: true },
}))
