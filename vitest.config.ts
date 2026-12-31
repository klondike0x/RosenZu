import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    // jsdom owns the per-test Storage. New Node versions expose a separate global.
    pool: 'forks',
    poolOptions: {
      forks: {
        execArgv:
          Number(process.versions.node.split('.')[0]) >= 25 ? ['--no-experimental-webstorage'] : [],
      },
    },
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
  },
});
