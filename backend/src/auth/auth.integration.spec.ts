import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { createTestDb, resetDatabase } from '../test/test-database';
import { createUsersRepository } from '../users/users.repository';
import { createAuthService, MAX_FAILED_LOGINS } from './auth.service';
import type { NewSession, User, UserRole, UserStatus } from './auth.types';
import { createPasswordHasher, type PasswordHasher } from './password';
import { createSessionsRepository } from './sessions.repository';
import { hashToken } from './tokens';

const ORIGIN = 'http://localhost:4200';
const PASSWORD = 'secret-pass';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let db: Knex;
let users: ReturnType<typeof createUsersRepository>;
let sessions: ReturnType<typeof createSessionsRepository>;
let hasher: PasswordHasher;

beforeAll(async () => {
  db = createTestDb();
  users = createUsersRepository(db);
  sessions = createSessionsRepository(db);
  // Cost 4 is the lowest bcrypt allows and keeps the tests fast.
  hasher = await createPasswordHasher(4);
});

afterAll(async () => {
  await db.destroy();
});

beforeEach(async () => {
  await resetDatabase(db);
});

async function addUser(
  username: string,
  options: { role?: UserRole; status?: UserStatus } = {},
): Promise<User> {
  await users.createUser({
    username,
    passwordHash: await hasher.hash(PASSWORD),
    role: options.role ?? 'user',
    status: options.status ?? 'approved',
  });
  const user = await users.findByUsername(username);
  if (!user) {
    throw new Error('The user was just created, but could not be found.');
  }
  return user;
}

function sessionFor(
  userId: number,
  token: string,
  overrides: Partial<NewSession> = {},
): NewSession {
  const now = new Date();
  return {
    userId,
    tokenHash: hashToken(token),
    csrfToken: 'csrf-token',
    now,
    expiresAt: new Date(now.getTime() + HOUR),
    ...overrides,
  };
}

describe('users repository', () => {
  it('finds a user ignoring the case of the username and maps the columns', async () => {
    await addUser('Alice');

    const user = await users.findByUsername('aLICE');

    expect(user).toMatchObject({
      username: 'Alice',
      role: 'user',
      status: 'approved',
      failedLoginCount: 0,
      lockedUntil: null,
    });
    expect(user?.passwordHash).toMatch(/^\$2[aby]\$04\$/);
  });

  it('finds nothing for an unknown username', async () => {
    expect(await users.findByUsername('nobody')).toBeUndefined();
  });

  it('knows whether an admin exists', async () => {
    expect(await users.adminExists()).toBe(false);

    await addUser('the_admin', { role: 'admin' });

    expect(await users.adminExists()).toBe(true);
  });

  it('counts failed logins without locking before the last allowed attempt', async () => {
    const user = await addUser('alice');
    const lockedUntil = new Date(Date.now() + 15 * MINUTE);

    for (let attempt = 1; attempt < MAX_FAILED_LOGINS; attempt += 1) {
      await users.registerFailedLogin(user.id, {
        now: new Date(),
        maxAttempts: MAX_FAILED_LOGINS,
        lockedUntil,
      });
    }

    const updated = await users.findByUsername('alice');
    expect(updated?.failedLoginCount).toBe(MAX_FAILED_LOGINS - 1);
    expect(updated?.lockedUntil).toBeNull();
  });

  it('locks the account on the last allowed attempt and starts counting again', async () => {
    const user = await addUser('alice');
    const lockedUntil = new Date(Date.now() + 15 * MINUTE);

    for (let attempt = 0; attempt < MAX_FAILED_LOGINS; attempt += 1) {
      await users.registerFailedLogin(user.id, {
        now: new Date(),
        maxAttempts: MAX_FAILED_LOGINS,
        lockedUntil,
      });
    }

    const updated = await users.findByUsername('alice');
    expect(updated?.failedLoginCount).toBe(0);
    expect(updated?.lockedUntil).toEqual(lockedUntil);
  });

  it('does not lose attempts when they arrive at the same time', async () => {
    const user = await addUser('alice');
    const lockedUntil = new Date(Date.now() + 15 * MINUTE);

    // The limit is far away, so any lost update would show up as a smaller count.
    await Promise.all(
      Array.from({ length: 10 }, () =>
        users.registerFailedLogin(user.id, { now: new Date(), maxAttempts: 100, lockedUntil }),
      ),
    );

    const updated = await users.findByUsername('alice');
    expect(updated?.failedLoginCount).toBe(10);
  });

  it('clears the failed logins and the lock', async () => {
    const user = await addUser('alice');
    await db('users')
      .where({ id: user.id })
      .update({ failed_login_count: 3, locked_until: new Date(Date.now() + HOUR) });

    await users.clearFailedLogins(user.id, new Date());

    const updated = await users.findByUsername('alice');
    expect(updated?.failedLoginCount).toBe(0);
    expect(updated?.lockedUntil).toBeNull();
  });
});

describe('sessions repository', () => {
  it('stores a session and finds it together with its owner', async () => {
    const user = await addUser('alice');
    await sessions.create(sessionFor(user.id, 'token-1'));

    const found = await sessions.findByTokenHash(hashToken('token-1'));

    expect(found).toMatchObject({
      csrfToken: 'csrf-token',
      user: { id: user.id, username: 'alice', role: 'user', status: 'approved' },
    });
    expect(found?.lastSeenAt).toBeInstanceOf(Date);
    expect(found?.expiresAt).toBeInstanceOf(Date);
  });

  it('finds nothing for an unknown token hash', async () => {
    expect(await sessions.findByTokenHash(hashToken('unknown'))).toBeUndefined();
  });

  it('moves the last seen time and the expiry', async () => {
    const user = await addUser('alice');
    await sessions.create(sessionFor(user.id, 'token-1'));
    const found = await sessions.findByTokenHash(hashToken('token-1'));
    const later = new Date(Date.now() + 2 * HOUR);

    await sessions.touch(found?.id ?? 0, new Date(), later);

    const touched = await sessions.findByTokenHash(hashToken('token-1'));
    expect(touched?.expiresAt).toEqual(later);
  });

  it('deletes only the session with the given token hash', async () => {
    const user = await addUser('alice');
    await sessions.create(sessionFor(user.id, 'token-1'));
    await sessions.create(sessionFor(user.id, 'token-2'));

    await sessions.deleteByTokenHash(hashToken('token-1'));

    expect(await sessions.findByTokenHash(hashToken('token-1'))).toBeUndefined();
    expect(await sessions.findByTokenHash(hashToken('token-2'))).toBeDefined();
  });

  it('deletes only the expired sessions of the given user', async () => {
    const alice = await addUser('alice');
    const bob = await addUser('bob');
    const expired = {
      now: new Date(Date.now() - 2 * HOUR),
      expiresAt: new Date(Date.now() - HOUR),
    };
    await sessions.create(sessionFor(alice.id, 'alice-old', expired));
    await sessions.create(sessionFor(alice.id, 'alice-new'));
    await sessions.create(sessionFor(bob.id, 'bob-old', expired));

    await sessions.deleteExpiredForUser(alice.id, new Date());

    expect(await sessions.findByTokenHash(hashToken('alice-old'))).toBeUndefined();
    expect(await sessions.findByTokenHash(hashToken('alice-new'))).toBeDefined();
    expect(await sessions.findByTokenHash(hashToken('bob-old'))).toBeDefined();
  });
});

describe('login flow over HTTP on the real database', () => {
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

  async function start(): Promise<string> {
    const service = createAuthService({ users, sessions, hasher });
    const app = createApp({
      checkDatabase: async () => true,
      auth: {
        service,
        appOrigin: ORIGIN,
        secureCookies: false,
        loginRateLimit: { windowMs: HOUR, limit: 1000 },
      },
    });
    const listening = app.listen(0, '127.0.0.1');
    server = listening;
    await new Promise<void>((resolve) => listening.once('listening', () => resolve()));
    const { port } = listening.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  function login(baseUrl: string, password = PASSWORD, username = 'alice') {
    return fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify({ username, password }),
    });
  }

  function getSession(baseUrl: string, sessionToken: string) {
    return fetch(`${baseUrl}/api/auth/session`, {
      headers: { Cookie: `fitapp_session=${sessionToken}` },
    });
  }

  function cookieValue(response: Response, name: string): string {
    const header = response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`));
    if (!header) {
      throw new Error(`The response has no ${name} cookie.`);
    }
    return header.slice(name.length + 1).split(';')[0];
  }

  it('logs in, recognises the session and logs out', async () => {
    await addUser('alice');
    const baseUrl = await start();

    const loginResponse = await login(baseUrl);
    expect(loginResponse.status).toBe(200);
    expect(await loginResponse.json()).toMatchObject({ username: 'alice', role: 'user' });
    const sessionToken = cookieValue(loginResponse, 'fitapp_session');
    const csrfToken = cookieValue(loginResponse, 'XSRF-TOKEN');

    // Only the hash of the token is stored, never the token from the cookie.
    const stored = await db('sessions').select('token_hash');
    expect(stored).toEqual([{ token_hash: hashToken(sessionToken) }]);

    const sessionResponse = await getSession(baseUrl, sessionToken);
    expect(sessionResponse.status).toBe(200);
    expect(await sessionResponse.json()).toMatchObject({ username: 'alice' });

    const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: ORIGIN,
        Cookie: `fitapp_session=${sessionToken}`,
        'X-XSRF-TOKEN': csrfToken,
      },
    });
    expect(logoutResponse.status).toBe(204);
    expect(await db('sessions').select('id')).toEqual([]);
    expect((await getSession(baseUrl, sessionToken)).status).toBe(401);
  });

  it('locks the account after the allowed wrong passwords and unlocks it when the time passes', async () => {
    await addUser('alice');
    const baseUrl = await start();

    for (let attempt = 0; attempt < MAX_FAILED_LOGINS; attempt += 1) {
      expect((await login(baseUrl, 'wrong-pass')).status).toBe(401);
    }
    const locked = await login(baseUrl);
    expect(locked.status).toBe(403);
    expect(await locked.json()).toMatchObject({ error: { code: 'ACCOUNT_LOCKED' } });

    const afterLock = await db('users')
      .where({ username: 'alice' })
      .first('failed_login_count', 'locked_until');
    expect(afterLock.failed_login_count).toBe(0);
    expect(afterLock.locked_until).toBeInstanceOf(Date);

    // Pretend the 15 minutes have passed.
    await db('users')
      .where({ username: 'alice' })
      .update({ locked_until: db.raw("now() - interval '1 minute'") });
    expect((await login(baseUrl)).status).toBe(200);
    const afterUnlock = await db('users').where({ username: 'alice' }).first('locked_until');
    expect(afterUnlock.locked_until).toBeNull();
  });

  it.each([
    ['pending', 'ACCOUNT_PENDING'],
    ['rejected', 'ACCOUNT_REJECTED'],
    ['deactivated', 'ACCOUNT_DEACTIVATED'],
  ] as const)('refuses an account that is %s', async (status, code) => {
    await addUser('alice', { status });
    const baseUrl = await start();

    const response = await login(baseUrl);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code } });
    expect(await db('sessions').select('id')).toEqual([]);
  });

  it('stops working as soon as the account is deactivated', async () => {
    await addUser('alice');
    const baseUrl = await start();
    const sessionToken = cookieValue(await login(baseUrl), 'fitapp_session');
    expect((await getSession(baseUrl, sessionToken)).status).toBe(200);

    await db('users').where({ username: 'alice' }).update({ status: 'deactivated' });

    expect((await getSession(baseUrl, sessionToken)).status).toBe(401);
  });

  it('renews a session that was last seen more than an hour ago', async () => {
    await addUser('alice');
    const baseUrl = await start();
    const sessionToken = cookieValue(await login(baseUrl), 'fitapp_session');
    await db('sessions').update({ last_seen_at: db.raw("now() - interval '2 hours'") });

    const response = await getSession(baseUrl, sessionToken);

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toHaveLength(2);
    const result = await db.raw(
      "select last_seen_at > now() - interval '1 minute' as fresh from sessions",
    );
    expect(result.rows[0].fresh).toBe(true);
  });

  it('removes the expired sessions of the user at login', async () => {
    const user = await addUser('alice');
    await sessions.create(
      sessionFor(user.id, 'old-token', {
        now: new Date(Date.now() - 2 * HOUR),
        expiresAt: new Date(Date.now() - HOUR),
      }),
    );
    const baseUrl = await start();

    const response = await login(baseUrl);

    expect(response.status).toBe(200);
    const stored = await db('sessions').select('token_hash');
    expect(stored).toEqual([{ token_hash: hashToken(cookieValue(response, 'fitapp_session')) }]);
  });
});
