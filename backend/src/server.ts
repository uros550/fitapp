import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './app';
import { createAuthService } from './auth/auth.service';
import { createPasswordHasher } from './auth/password';
import { createSessionsRepository } from './auth/sessions.repository';
import { config } from './config/env';
import { db, isDatabaseAvailable } from './database/connection';
import { createUsersRepository } from './users/users.repository';

async function main(): Promise<void> {
  const frontendDir =
    config.FRONTEND_DIR ?? path.resolve(__dirname, '../../frontend/dist/frontend/browser');
  const hasFrontend = fs.existsSync(path.join(frontendDir, 'index.html'));

  if (!hasFrontend) {
    console.warn(`Frontend build not found at ${frontendDir}. Serving the API only.`);
  }

  // Creating the hasher also hashes once: this shows how long one hash takes on this machine.
  const hasher = await createPasswordHasher(config.BCRYPT_COST);
  console.log(`bcrypt cost ${config.BCRYPT_COST}: one hash takes about ${hasher.startupHashMs} ms`);

  const authService = createAuthService({
    users: createUsersRepository(db),
    sessions: createSessionsRepository(db),
    hasher,
  });

  const app = createApp({
    checkDatabase: isDatabaseAvailable,
    frontendDir: hasFrontend ? frontendDir : undefined,
    trustProxy: config.TRUST_PROXY,
    auth: {
      service: authService,
      appOrigin: config.APP_ORIGIN,
      secureCookies: config.COOKIE_SECURE,
    },
  });

  app.listen(config.PORT, config.HOST, () => {
    console.log(`Server listening on http://${config.HOST}:${config.PORT}`);
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
