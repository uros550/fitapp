import path from 'node:path';
import express from 'express';
import { errorHandler } from './errors';

export interface AppOptions {
  /** Returns true when the database answers. Must never throw. */
  checkDatabase: () => Promise<boolean>;
  /** Folder with the built Angular app. When omitted, only the API is served. */
  frontendDir?: string;
}

export function createApp(options: AppOptions) {
  const app = express();

  // Request bodies are small JSON documents; anything bigger is rejected.
  app.use('/api', express.json({ limit: '10kb' }));

  // Always answers 200 while the server runs, so a hosting health check does not
  // restart the app just because the database is temporarily unavailable.
  app.get('/api/health', async (_req, res) => {
    const databaseOk = await options.checkDatabase();
    res.json({ status: 'ok', database: databaseOk ? 'ok' : 'unavailable' });
  });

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
