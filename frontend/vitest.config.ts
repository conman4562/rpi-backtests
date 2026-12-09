import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

// Test settings live here so vite.config.ts (dev server and build) stays unchanged.
// jsdom gives the tests a browser-like DOM; it does not lay pages out, so widths are checked by hand.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  }),
)
