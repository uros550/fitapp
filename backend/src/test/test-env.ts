import fs from 'node:fs';
import path from 'node:path';

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1'];

// Integration tests delete data, so they may only ever touch the local database "fitapp_test".
function assertTestDatabase(): void {
  const isLocal = LOCAL_HOSTS.includes(process.env.DB_HOST ?? '');
  if (process.env.DB_NAME !== 'fitapp_test' || !isLocal) {
    throw new Error('Integration tests may only run against the local database "fitapp_test".');
  }
}

// Loads backend/.env.test. Variables that are already set in the environment are kept.
export function loadTestEnv(): void {
  const envFile = path.resolve(__dirname, '../../.env.test');
  if (!fs.existsSync(envFile)) {
    throw new Error(`Integration tests need the file ${envFile}`);
  }
  process.loadEnvFile(envFile);
  assertTestDatabase();
}
