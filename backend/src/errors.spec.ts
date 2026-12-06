import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError, errorHandler } from './errors';

describe('errorHandler', () => {
  let server: Server | undefined;

  afterEach(async () => {
    vi.restoreAllMocks();
    // Stop the server started by the test, so nothing keeps running.
    const running = server;
    server = undefined;
    if (running) {
      await new Promise<void>((resolve) => {
        running.close(() => resolve());
        running.closeAllConnections();
      });
    }
  });

  // A tiny app with one route that fails the way the test asks, returns its base URL.
  async function start(fail: () => never): Promise<string> {
    const app = express();
    app.get('/fail', () => {
      fail();
    });
    app.use(errorHandler);

    const listening = app.listen(0, '127.0.0.1');
    server = listening;
    await new Promise<void>((resolve) => listening.once('listening', () => resolve()));
    const { port } = listening.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  it('turns an AppError into its status and the JSON error format', async () => {
    const baseUrl = await start(() => {
      throw new AppError(403, 'SOME_CODE', 'Some safe message.');
    });

    const response = await fetch(`${baseUrl}/fail`);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: 'SOME_CODE', message: 'Some safe message.' },
    });
  });

  it('hides the details of an unexpected error but logs them', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const baseUrl = await start(() => {
      throw new Error('secret internal detail');
    });

    const response = await fetch(`${baseUrl}/fail`);
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(JSON.parse(text)).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' },
    });
    expect(text).not.toContain('secret internal detail');
    expect(logged).toHaveBeenCalled();
  });
});
