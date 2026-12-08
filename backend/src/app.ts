import path from 'node:path';
import express from 'express';
import { createRequireAuth } from './auth/auth.middleware';
import { createAuthRouter, type LoginRateLimit } from './auth/auth.routes';
import type { AuthService } from './auth/auth.service';
import { requireAllowedOrigin } from './auth/csrf';
import { errorHandler } from './errors';

export interface AuthOptions {
  service: AuthService;
  // The only origin allowed to send requests that change data (CSRF protection).
  appOrigin: string;
  // True in production (HTTPS): the cookies are then only sent over an encrypted connection.
  secureCookies: boolean;
  loginRateLimit?: LoginRateLimit;
}

export interface AppOptions {
  /** Returns true when the database answers. Must never throw. */
  checkDatabase: () => Promise<boolean>;
  /** Folder with the built Angular app. When omitted, only the API is served. */
  frontendDir?: string;
  /** Number of reverse proxies in front of the app (0 means none). */
  trustProxy?: number;
  /** Login, sessions and CSRF protection. Always set by the real server. */
  auth?: AuthOptions;
}

const DEFAULT_LOGIN_RATE_LIMIT: LoginRateLimit = { windowMs: 15 * 60 * 1000, limit: 20 };

export function createApp(options: AppOptions) {
  const app = express();

  // Needed so the real client IP (not the hosting proxy) is seen, for example by the login limit.
  app.set('trust proxy', options.trustProxy ?? 0);

  const { auth } = options;
  if (auth) {
    // First, before the body is even read: a request from another site is rejected right away.
    app.use('/api', requireAllowedOrigin(auth.appOrigin));
  }

  // Request bodies are small JSON documents; anything bigger is rejected.
  app.use('/api', express.json({ limit: '10kb' }));

  // Always answers 200 while the server runs, so a hosting health check does not
  // restart the app just because the database is temporarily unavailable.
  app.get('/api/health', async (_req, res) => {
    const databaseOk = await options.checkDatabase();
    res.json({ status: 'ok', database: databaseOk ? 'ok' : 'unavailable' });
  });

  if (auth) {
    const requireAuth = createRequireAuth({
      service: auth.service,
      secureCookies: auth.secureCookies,
    });
    app.use(
      '/api/auth',
      createAuthRouter({
        service: auth.service,
        requireAuth,
        secureCookies: auth.secureCookies,
        loginRateLimit: auth.loginRateLimit ?? DEFAULT_LOGIN_RATE_LIMIT,
      }),
    );
  }

  // Unknown API routes must never fall through to the frontend.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found.' } });
  });

  const { frontendDir } = options;
  if (frontendDir) {
    app.use(express.static(frontendDir));

    // Single-page app: any other GET request gets index.html, so Angular routing can handle it.
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(frontendDir, 'index.html'));
    });
  }

  // Must stay last: it turns every error from the routes above into the JSON error format.
  app.use(errorHandler);

  return app;
}
