import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}', 'scripts/**/*.test.{js,mjs}'],
    // keep the stale nested starter copy and macOS metadata out of every run
    exclude: ['node_modules', 'dist', 'frontend', '__MACOSX', 'e2e'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
})
