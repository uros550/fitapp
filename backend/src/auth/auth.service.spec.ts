import { describe, expect, it } from 'vitest';
import { AppError } from '../errors';
import {
  createAuthService,
  LOCK_DURATION_MS,
  MAX_FAILED_LOGINS,
  SESSION_LIFETIME_MS,
  SESSION_RENEW_INTERVAL_MS,
} from './auth.service';
import type { SessionLookup, SessionsRepository, User, UsersRepository } from './auth.types';
import type { PasswordHasher } from './password';
import { hashToken } from './tokens';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const START = new Date('2026-12-10T10:00:00Z');

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    username: 'Alice',
    passwordHash: 'hashed:secret-pass',
    role: 'user',
    status: 'approved',
    failedLoginCount: 0,
    lockedUntil: null,
    ...overrides,
  };
}

// A hasher that never really hashes, so the tests are fast and easy to read.
function createFakeHasher() {
  const hasher: PasswordHasher & { dummyCalls: number } = {
    dummyCalls: 0,
    hash: async (password) => `hashed:${password}`,
    compare: async (password, passwordHash) => passwordHash === `hashed:${password}`,
    compareWithDummy: async () => {
      hasher.dummyCalls += 1;
    },
  };
  return hasher;
}

function createFakeUsers(initial: User[]) {
  const rows = new Map<number, User>();
  for (const user of initial) {
    rows.set(user.id, { ...user });
  }

  const repository: UsersRepository = {
    findByUsername: async (username) => {
      const found = [...rows.values()].find(
        (user) => user.username.toLowerCase() === username.toLowerCase(),
      );
      return found ? { ...found } : undefined;
    },
    registerFailedLogin: async (userId, { maxAttempts, lockedUntil }) => {
      const user = rows.get(userId);
      if (!user) {
        return;
      }
      // The same rule as the SQL statement in the real repository.
      if (user.failedLoginCount + 1 >= maxAttempts) {
        user.failedLoginCount = 0;
        user.lockedUntil = lockedUntil;
      } else {
        user.failedLoginCount += 1;
      }
    },
    clearFailedLogins: async (userId) => {
      const user = rows.get(userId);
      if (user) {
        user.failedLoginCount = 0;
        user.lockedUntil = null;
      }
    },
  };

  // Returns the stored user itself, so a test can read it or change it.
  function get(id: number): User {
    const user = rows.get(id);
    if (!user) {
      throw new Error(`No fake user with id ${id}`);
    }
    return user;
  }

  return { repository, get };
}

interface StoredSession {
  id: number;
  userId: number;
  tokenHash: string;
  csrfToken: string;
  lastSeenAt: Date;
  expiresAt: Date;
}

function createFakeSessions(getUser: (userId: number) => User) {
  const stored: StoredSession[] = [];
  let nextId = 1;

  function removeWhere(matches: (session: StoredSession) => boolean): void {
    for (let i = stored.length - 1; i >= 0; i -= 1) {
      if (matches(stored[i])) {
        stored.splice(i, 1);
      }
    }
  }

  const repository: SessionsRepository = {
    create: async (session) => {
      stored.push({
        id: nextId++,
        userId: session.userId,
        tokenHash: session.tokenHash,
        csrfToken: session.csrfToken,
        lastSeenAt: session.now,
        expiresAt: session.expiresAt,
      });
    },
    findByTokenHash: async (tokenHash) => {
      const session = stored.find((item) => item.tokenHash === tokenHash);
      if (!session) {
        return undefined;
      }
      const user = getUser(session.userId);
      const lookup: SessionLookup = {
        id: session.id,
        csrfToken: session.csrfToken,
        lastSeenAt: session.lastSeenAt,
        expiresAt: session.expiresAt,
        user: { id: user.id, username: user.username, role: user.role, status: user.status },
      };
      return lookup;
    },
    touch: async (sessionId, now, expiresAt) => {
      const session = stored.find((item) => item.id === sessionId);
      if (session) {
        session.lastSeenAt = now;
        session.expiresAt = expiresAt;
      }
    },
    deleteByTokenHash: async (tokenHash) => {
      removeWhere((session) => session.tokenHash === tokenHash);
    },
    deleteExpiredForUser: async (userId, now) => {
      removeWhere((session) => session.userId === userId && session.expiresAt <= now);
    },
  };

  return { repository, stored };
}

// Builds a service on fake repositories and a clock that only moves when the test says so.
function setup(users: User[] = [makeUser()]) {
  let current = new Date(START);
  const fakeUsers = createFakeUsers(users);
  const fakeSessions = createFakeSessions(fakeUsers.get);
  const hasher = createFakeHasher();
  const service = createAuthService({
    users: fakeUsers.repository,
    sessions: fakeSessions.repository,
    hasher,
    now: () => current,
  });

  return {
    service,
    hasher,
    users: fakeUsers,
    sessions: fakeSessions,
    now: () => current,
    advance: (ms: number) => {
      current = new Date(current.getTime() + ms);
    },
  };
}

// Runs the action and returns the AppError it throws (the test fails if nothing is thrown).
async function errorOf(action: Promise<unknown>): Promise<AppError> {
  try {
    await action;
  } catch (error) {
    if (error instanceof AppError) {
      return error;
    }
    throw error;
  }
  throw new Error('Expected the action to fail, but it succeeded.');
}

describe('auth service', () => {
  describe('login', () => {
    it('logs in with the correct credentials and returns the public user and fresh tokens', async () => {
      const { service, now } = setup();

      const result = await service.login('Alice', 'secret-pass');

      expect(result.user).toEqual({ id: 1, username: 'Alice', role: 'user' });
      expect(result.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(result.csrfToken).not.toBe(result.sessionToken);
      expect(result.expiresAt).toEqual(new Date(now().getTime() + SESSION_LIFETIME_MS));
    });

    it('stores only the hash of the session token', async () => {
      const { service, sessions } = setup();

      const result = await service.login('Alice', 'secret-pass');

      expect(sessions.stored).toHaveLength(1);
      expect(sessions.stored[0].tokenHash).toBe(hashToken(result.sessionToken));
      expect(sessions.stored[0].tokenHash).not.toBe(result.sessionToken);
      expect(sessions.stored[0].csrfToken).toBe(result.csrfToken);
    });

    it('ignores the case of the username', async () => {
      const { service } = setup();

      const result = await service.login('aLiCe', 'secret-pass');

      expect(result.user.username).toBe('Alice');
    });

    it('rejects an unknown username and still spends the time of a comparison', async () => {
      const { service, hasher, sessions } = setup();

      const error = await errorOf(service.login('nobody', 'secret-pass'));

      expect(error).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
      expect(hasher.dummyCalls).toBe(1);
      expect(sessions.stored).toHaveLength(0);
    });

    it('rejects a wrong password with exactly the same error and counts the attempt', async () => {
      const { service, users } = setup();

      const unknown = await errorOf(service.login('nobody', 'secret-pass'));
      const wrong = await errorOf(service.login('Alice', 'wrong-pass'));

      expect(wrong).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
      expect(wrong.message).toBe(unknown.message);
      expect(users.get(1).failedLoginCount).toBe(1);
    });

    it('locks the account on the last allowed wrong attempt', async () => {
      const { service, users, now } = setup();

      for (let attempt = 0; attempt < MAX_FAILED_LOGINS; attempt += 1) {
        await errorOf(service.login('Alice', 'wrong-pass'));
      }

      expect(users.get(1).lockedUntil).toEqual(new Date(now().getTime() + LOCK_DURATION_MS));
      expect(users.get(1).failedLoginCount).toBe(0);
    });

    it('says the account is locked only to someone who knows the correct password', async () => {
      const { service, sessions } = setup();
      for (let attempt = 0; attempt < MAX_FAILED_LOGINS; attempt += 1) {
        await errorOf(service.login('Alice', 'wrong-pass'));
      }

      const error = await errorOf(service.login('Alice', 'secret-pass'));

      expect(error).toMatchObject({ status: 403, code: 'ACCOUNT_LOCKED' });
      expect(error.message).toContain('15 minutes');
      expect(sessions.stored).toHaveLength(0);
    });

    it('answers a wrong password with the generic error while locked, without extending the lock', async () => {
      const { service, users } = setup();
      for (let attempt = 0; attempt < MAX_FAILED_LOGINS; attempt += 1) {
        await errorOf(service.login('Alice', 'wrong-pass'));
      }
      const lockedUntil = users.get(1).lockedUntil;

      const error = await errorOf(service.login('Alice', 'wrong-pass'));

      expect(error).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
      expect(users.get(1).lockedUntil).toEqual(lockedUntil);
      expect(users.get(1).failedLoginCount).toBe(0);
    });

    it('allows a login again after the lock has expired and clears the lock', async () => {
      const { service, users, advance } = setup();
      for (let attempt = 0; attempt < MAX_FAILED_LOGINS; attempt += 1) {
        await errorOf(service.login('Alice', 'wrong-pass'));
      }
      advance(LOCK_DURATION_MS + 1);

      const result = await service.login('Alice', 'secret-pass');

      expect(result.user.username).toBe('Alice');
      expect(users.get(1).lockedUntil).toBeNull();
      expect(users.get(1).failedLoginCount).toBe(0);
    });

    it('clears earlier failed attempts after a successful login', async () => {
      const { service, users } = setup([makeUser({ failedLoginCount: 3 })]);

      await service.login('Alice', 'secret-pass');

      expect(users.get(1).failedLoginCount).toBe(0);
    });

    it.each([
      ['pending', 'ACCOUNT_PENDING'],
      ['rejected', 'ACCOUNT_REJECTED'],
      ['deactivated', 'ACCOUNT_DEACTIVATED'],
    ] as const)(
      'tells a %s account the reason after the correct password',
      async (status, code) => {
        const { service, sessions } = setup([makeUser({ status })]);

        const error = await errorOf(service.login('Alice', 'secret-pass'));

        expect(error).toMatchObject({ status: 403, code });
        expect(sessions.stored).toHaveLength(0);
      },
    );

    it('does not reveal the status of an account to someone with a wrong password', async () => {
      const { service } = setup([makeUser({ status: 'pending' })]);

      const error = await errorOf(service.login('Alice', 'wrong-pass'));

      expect(error).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    });

    it('removes the expired sessions of the user at login', async () => {
      const { service, sessions, advance } = setup();
      const first = await service.login('Alice', 'secret-pass');
      advance(SESSION_LIFETIME_MS + DAY);

      const second = await service.login('Alice', 'secret-pass');

      expect(sessions.stored).toHaveLength(1);
      expect(sessions.stored[0].tokenHash).toBe(hashToken(second.sessionToken));
      expect(sessions.stored[0].tokenHash).not.toBe(hashToken(first.sessionToken));
    });
  });

  describe('authenticate', () => {
    it('returns the user and the CSRF token without renewing within the first hour', async () => {
      const { service, sessions, advance } = setup();
      const login = await service.login('Alice', 'secret-pass');
      advance(30 * MINUTE);

      const result = await service.authenticate(login.sessionToken);

      expect(result).toEqual({
        user: { id: 1, username: 'Alice', role: 'user' },
        csrfToken: login.csrfToken,
        expiresAt: login.expiresAt,
        renewed: false,
      });
      expect(sessions.stored[0].lastSeenAt).toEqual(START);
    });

    it('renews the session when more than an hour has passed since the last renewal', async () => {
      const { service, sessions, advance, now } = setup();
      const login = await service.login('Alice', 'secret-pass');
      advance(SESSION_RENEW_INTERVAL_MS);

      const result = await service.authenticate(login.sessionToken);

      expect(result?.renewed).toBe(true);
      expect(result?.expiresAt).toEqual(new Date(now().getTime() + SESSION_LIFETIME_MS));
      expect(sessions.stored[0].lastSeenAt).toEqual(now());
    });

    it('keeps an active user logged in past the original 30 days', async () => {
      const { service, advance } = setup();
      const login = await service.login('Alice', 'secret-pass');
      advance(20 * DAY);
      await service.authenticate(login.sessionToken);
      advance(20 * DAY);

      const result = await service.authenticate(login.sessionToken);

      expect(result?.user.username).toBe('Alice');
    });

    it('returns nothing for an unknown token', async () => {
      const { service } = setup();

      expect(await service.authenticate('not-a-real-token')).toBeUndefined();
    });

    it('returns nothing for an expired session and deletes it', async () => {
      const { service, sessions, advance } = setup();
      const login = await service.login('Alice', 'secret-pass');
      advance(SESSION_LIFETIME_MS + 1);

      expect(await service.authenticate(login.sessionToken)).toBeUndefined();
      expect(sessions.stored).toHaveLength(0);
    });

    it('stops working as soon as the account is deactivated', async () => {
      const { service, users } = setup();
      const login = await service.login('Alice', 'secret-pass');
      users.get(1).status = 'deactivated';

      expect(await service.authenticate(login.sessionToken)).toBeUndefined();
    });
  });

  describe('logout', () => {
    it('removes the session so it can no longer be used', async () => {
      const { service, sessions } = setup();
      const login = await service.login('Alice', 'secret-pass');

      await service.logout(login.sessionToken);

      expect(sessions.stored).toHaveLength(0);
      expect(await service.authenticate(login.sessionToken)).toBeUndefined();
    });

    it('does nothing for an unknown token', async () => {
      const { service } = setup();

      await expect(service.logout('not-a-real-token')).resolves.toBeUndefined();
    });
  });
});
