import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.mjs'],
    exclude: ['**/node_modules/**', '**/dist/**', '.codex/**'],
  },
});
