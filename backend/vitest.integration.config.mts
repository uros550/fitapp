import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.integration.spec.ts'],
    setupFiles: ['src/test/integration-setup.ts'],
    // All files share one database, so they must never run at the same time.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
