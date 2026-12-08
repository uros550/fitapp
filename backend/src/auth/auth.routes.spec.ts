import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type AuthOptions } from '../app';
import { AppError, errorHandler } from '../errors';
import { createRequireAuth, getAuth } from './auth.middleware';
import type { AuthService } from './auth.service';
import type { PublicUser } from './auth.types';

const ORIGIN = 'http://localhost:4200';
const SESSION_TOKEN = 'session-token-value';
const CSRF_TOKEN = 'csrf-token-value';
const USER: PublicUser = { id: 1, username: 'Alice', role: 'user' };
const SESSION_COOKIE_HEADER = { Cookie: `fitapp_session=${SESSION_TOKEN}` };
const MONTH_SECONDS = 30 * 24 * 60 * 60;

// A service that knows one valid login and one valid session, and remembers what it was asked.
function createFakeService() {
  const state = { renewed: false, logins: [] as string[], logouts: [] as string[] };
  const expiresAt = new Date(Date.now() + MONTH_SECONDS * 1000 + 5000);

  const service: AuthService = {
    login: async (username, password) => {
      state.logins.push(username);
      if (password !== 'good-pass') {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
      }
      return { user: USER, sessionToken: SESSION_TOKEN, csrfToken: CSRF_TOKEN, expiresAt };
    },
    authenticate: async (token) =>
      token === SESSION_TOKEN
        ? { user: USER, csrfToken: CSRF_TOKEN, expiresAt, renewed: state.renewed }
        : undefined,
    logout: async (token) => {
      state.logouts.push(token);
    },
  };

  return { service, state };
}

describe('auth HTTP layer', () => {
  let server: Server | undefined;

  afterEach(async () => {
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

  async function listen(app: express.Express): Promise<string> {
    const listening = app.listen(0, '127.0.0.1');
    server = listening;
    await new Promise<void>((resolve) => listening.once('listening', () => resolve()));
    const { port } = listening.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  // The real app with the fake service. Returns the base URL and what the fake saw.
  async function start(overrides: Partial<AuthOptions> = {}) {
    const fake = createFakeService();
    const baseUrl = await listen(
      createApp({
        checkDatabase: async () => true,
        auth: {
          service: fake.service,
          appOrigin: ORIGIN,
          secureCookies: false,
          loginRateLimit: { windowMs: 60_000, limit: 100 },
          ...overrides,
        },
      }),
    );
    return { baseUrl, state: fake.state };
  }

  function postJson(
    url: string,
    body: unknown,
    headers: Record<string, string> = { Origin: ORIGIN },
  ) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  function cookieNamed(response: Response, name: string): string | undefined {
    return response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`));
  }

  describe('POST /api/auth/login', () => {
    const good = { username: 'Alice', password: 'good-pass' };
    const wrong = { username: 'Alice', password: 'wrong-pass' };

    it('returns the user and sets the session cookie and the CSRF cookie', async () => {
      const { baseUrl } = await start();

      const response = await postJson(`${baseUrl}/api/auth/login`, good);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(USER);
      expect(response.headers.get('cache-control')).toBe('no-store');

      const session = cookieNamed(response, 'fitapp_session') ?? '';
      expect(session).toContain('fitapp_session=session-token-value');
      expect(session).toContain('HttpOnly');
      expect(session).toContain('SameSite=Lax');
      expect(session).toContain('Path=/');
      expect(session).not.toContain('Secure');
      const maxAge = Number(/Max-Age=(\d+)/.exec(session)?.[1]);
      expect(maxAge).toBeGreaterThanOrEqual(MONTH_SECONDS - 10);
      expect(maxAge).toBeLessThanOrEqual(MONTH_SECONDS + 5);

      const csrf = cookieNamed(response, 'XSRF-TOKEN') ?? '';
      expect(csrf).toContain('XSRF-TOKEN=csrf-token-value');
      expect(csrf).not.toContain('HttpOnly');
    });

    it('marks both cookies Secure when secure cookies are enabled', async () => {
      const { baseUrl } = await start({ secureCookies: true });

      const response = await postJson(`${baseUrl}/api/auth/login`, good);

      expect(cookieNamed(response, 'fitapp_session')).toContain('Secure');
      expect(cookieNamed(response, 'XSRF-TOKEN')).toContain('Secure');
    });

    it('rejects a body without a password and never calls the service', async () => {
      const { baseUrl, state } = await start();

      const response = await postJson(`${baseUrl}/api/auth/login`, { username: 'Alice' });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: { code: 'VALIDATION_ERROR', message: 'Username and password are required.' },
      });
      expect(state.logins).toHaveLength(0);
    });

    it('passes the generic credentials error through and sets no cookies', async () => {
      const { baseUrl } = await start();

      const response = await postJson(`${baseUrl}/api/auth/login`, wrong);

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid username or password.' },
      });
      expect(response.headers.getSetCookie()).toHaveLength(0);
    });

    it('rejects a request without an Origin header', async () => {
      const { baseUrl, state } = await start();

      const response = await postJson(`${baseUrl}/api/auth/login`, good, {});

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: { code: 'FORBIDDEN_ORIGIN', message: 'Request origin is not allowed.' },
      });
      expect(state.logins).toHaveLength(0);
    });

    it('rejects a request from another origin', async () => {
      const { baseUrl, state } = await start();

      const response = await postJson(`${baseUrl}/api/auth/login`, good, {
        Origin: 'https://evil.example',
      });

      expect(response.status).toBe(403);
      expect(state.logins).toHaveLength(0);
    });

    it('answers 429 after too many failed attempts from one address', async () => {
      const { baseUrl, state } = await start({ loginRateLimit: { windowMs: 60_000, limit: 3 } });

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const failed = await postJson(`${baseUrl}/api/auth/login`, wrong);
        expect(failed.status).toBe(401);
      }
      const blocked = await postJson(`${baseUrl}/api/auth/login`, wrong);

      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toEqual({
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Too many failed login attempts. Try again later.',
        },
      });
      expect(blocked.headers.get('retry-after')).not.toBeNull();
      expect(state.logins).toHaveLength(3);
    });

    it('does not count successful logins towards the limit', async () => {
      const { baseUrl } = await start({ loginRateLimit: { windowMs: 60_000, limit: 3 } });

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const response = await postJson(`${baseUrl}/api/auth/login`, good);
        expect(response.status).toBe(200);
      }
    });
  });

  describe('GET /api/auth/session', () => {
    it('returns the user and refreshes only the CSRF cookie', async () => {
      const { baseUrl } = await start();

      const response = await fetch(`${baseUrl}/api/auth/session`, {
        headers: SESSION_COOKIE_HEADER,
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(USER);
      expect(cookieNamed(response, 'XSRF-TOKEN')).toContain('XSRF-TOKEN=csrf-token-value');
      expect(cookieNamed(response, 'fitapp_session')).toBeUndefined();
    });

    it('answers 401 without a session cookie', async () => {
      const { baseUrl } = await start();

      const response = await fetch(`${baseUrl}/api/auth/session`);

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: { code: 'UNAUTHENTICATED', message: 'You are not logged in.' },
      });
    });

    it('answers 401 for an unknown token and tells the browser to drop both cookies', async () => {
      const { baseUrl } = await start();

      const response = await fetch(`${baseUrl}/api/auth/session`, {
        headers: { Cookie: 'fitapp_session=unknown-token' },
      });

      expect(response.status).toBe(401);
      expect(cookieNamed(response, 'fitapp_session')).toContain('Max-Age=0');
      expect(cookieNamed(response, 'XSRF-TOKEN')).toContain('Max-Age=0');
    });

    it('sends both cookies again when the session was just renewed', async () => {
      const { baseUrl, state } = await start();
      state.renewed = true;

      const response = await fetch(`${baseUrl}/api/auth/session`, {
        headers: SESSION_COOKIE_HEADER,
      });

      expect(response.headers.getSetCookie()).toHaveLength(2);
      expect(cookieNamed(response, 'fitapp_session')).toContain('HttpOnly');
    });
  });

  describe('POST /api/auth/logout', () => {
    function logout(baseUrl: string, headers: Record<string, string>) {
      return fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers });
    }

    it('ends the session and clears both cookies', async () => {
      const { baseUrl, state } = await start();

      const response = await logout(baseUrl, {
        Origin: ORIGIN,
        ...SESSION_COOKIE_HEADER,
        'X-XSRF-TOKEN': CSRF_TOKEN,
      });

      expect(response.status).toBe(204);
      expect(state.logouts).toEqual([SESSION_TOKEN]);
      expect(cookieNamed(response, 'fitapp_session')).toContain('Max-Age=0');
      expect(cookieNamed(response, 'XSRF-TOKEN')).toContain('Max-Age=0');
    });

    it('requires the CSRF token when the session is valid', async () => {
      const { baseUrl, state } = await start();

      const response = await logout(baseUrl, { Origin: ORIGIN, ...SESSION_COOKIE_HEADER });

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: { code: 'INVALID_CSRF_TOKEN', message: 'Missing or invalid CSRF token.' },
      });
      expect(state.logouts).toHaveLength(0);
    });

    it('rejects a wrong CSRF token', async () => {
      const { baseUrl, state } = await start();

      const response = await logout(baseUrl, {
        Origin: ORIGIN,
        ...SESSION_COOKIE_HEADER,
        'X-XSRF-TOKEN': 'wrong-token',
      });

      expect(response.status).toBe(403);
      expect(state.logouts).toHaveLength(0);
    });

    it('answers 204 and clears the cookies even without a valid session', async () => {
      const { baseUrl, state } = await start();

      const response = await logout(baseUrl, { Origin: ORIGIN });

      expect(response.status).toBe(204);
      expect(state.logouts).toHaveLength(0);
      expect(cookieNamed(response, 'fitapp_session')).toContain('Max-Age=0');
    });
  });

  describe('origin check for the whole API', () => {
    it('rejects a POST to any API route from a request without Origin', async () => {
      const { baseUrl } = await start();

      const response = await fetch(`${baseUrl}/api/nothing`, { method: 'POST' });

      expect(response.status).toBe(403);
    });

    it('does not ask for an Origin on a GET request', async () => {
      const { baseUrl } = await start();

      const response = await fetch(`${baseUrl}/api/health`);

      expect(response.status).toBe(200);
    });
  });

  describe('requireAuth', () => {
    // A tiny app with one protected GET route and one protected POST route.
    async function startProtected() {
      const fake = createFakeService();
      const app = express();
      const requireAuth = createRequireAuth({ service: fake.service, secureCookies: false });
      app.get('/private', requireAuth, (_req, res) => {
        res.json(getAuth(res).user);
      });
      app.post('/private', requireAuth, (_req, res) => {
        res.json({ changed: true });
      });
      app.use(errorHandler);
      return { baseUrl: await listen(app), state: fake.state };
    }

    it('answers 401 without a session', async () => {
      const { baseUrl } = await startProtected();

      const response = await fetch(`${baseUrl}/private`);

      expect(response.status).toBe(401);
    });

    it('lets a GET through with only the session cookie and gives the route the user', async () => {
      const { baseUrl } = await startProtected();

      const response = await fetch(`${baseUrl}/private`, { headers: SESSION_COOKIE_HEADER });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(USER);
    });

    it('rejects a request that changes data without the CSRF token', async () => {
      const { baseUrl } = await startProtected();

      const response = await fetch(`${baseUrl}/private`, {
        method: 'POST',
        headers: SESSION_COOKIE_HEADER,
      });

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: { code: 'INVALID_CSRF_TOKEN', message: 'Missing or invalid CSRF token.' },
      });
    });

    it('accepts a request that changes data with the right CSRF token', async () => {
      const { baseUrl } = await startProtected();

      const response = await fetch(`${baseUrl}/private`, {
        method: 'POST',
        headers: { ...SESSION_COOKIE_HEADER, 'X-XSRF-TOKEN': CSRF_TOKEN },
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ changed: true });
    });

    it('sends both cookies again when it renews the session', async () => {
      const { baseUrl, state } = await startProtected();
      state.renewed = true;

      const response = await fetch(`${baseUrl}/private`, { headers: SESSION_COOKIE_HEADER });

      expect(response.headers.getSetCookie()).toHaveLength(2);
    });
  });
});
