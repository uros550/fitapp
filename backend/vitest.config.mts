import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Integration tests need a real database and run only with "npm run test:integration".
    exclude: [...configDefaults.exclude, '**/*.integration.spec.ts'],
  },
});
