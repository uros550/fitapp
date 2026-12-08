import type { Knex } from 'knex';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, resetDatabase } from '../test/test-database';

// PostgreSQL error codes.
const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

// Runs the query and checks that PostgreSQL rejected it with the given error code and constraint.
async function expectRejected(
  query: PromiseLike<unknown>,
  code: string,
  constraint: string,
): Promise<void> {
  try {
    await query;
  } catch (error) {
    expect(error).toMatchObject({ code, constraint });
    return;
  }
  throw new Error('Expected the query to be rejected, but it succeeded.');
}

describe('database schema', () => {
  let db: Knex;

  beforeAll(() => {
    db = createTestDb();
  });

  afterAll(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await resetDatabase(db);
  });

  function userRow(overrides: Record<string, unknown> = {}) {
    return { username: 'alice', password_hash: 'some-hash', ...overrides };
  }

  async function insertUser(overrides: Record<string, unknown> = {}): Promise<number> {
    const [row] = await db('users').insert(userRow(overrides)).returning('id');
    return row.id;
  }

  describe('users', () => {
    it('fills in the defaults', async () => {
      const id = await insertUser();

      const user = await db('users').where({ id }).first();

      expect(user).toMatchObject({
        role: 'user',
        status: 'pending',
        failed_login_count: 0,
        locked_until: null,
      });
      expect(user.created_at).toBeInstanceOf(Date);
      expect(user.updated_at).toBeInstanceOf(Date);
    });

    it.each(['ab', 'a b', 'a-b', 'čšž123', 'x'.repeat(31)])(
      'rejects the username %j',
      async (username) => {
        await expectRejected(
          db('users').insert(userRow({ username })),
          CHECK_VIOLATION,
          'users_username_format',
        );
      },
    );

    it('rejects a username that differs from another only in letter case', async () => {
      await insertUser({ username: 'Alice' });

      await expectRejected(
        db('users').insert(userRow({ username: 'ALICE' })),
        UNIQUE_VIOLATION,
        'users_username_lower_key',
      );
    });

    it('rejects an unknown role', async () => {
      await expectRejected(
        db('users').insert(userRow({ role: 'owner' })),
        CHECK_VIOLATION,
        'users_role_check',
      );
    });

    it('rejects an unknown status', async () => {
      await expectRejected(
        db('users').insert(userRow({ status: 'banned' })),
        CHECK_VIOLATION,
        'users_status_check',
      );
    });

    it('rejects a negative failed login count', async () => {
      await expectRejected(
        db('users').insert(userRow({ failed_login_count: -1 })),
        CHECK_VIOLATION,
        'users_failed_login_count_check',
      );
    });

    it('allows only one admin', async () => {
      await insertUser({ username: 'first_admin', role: 'admin' });

      await expectRejected(
        db('users').insert(userRow({ username: 'second_admin', role: 'admin' })),
        UNIQUE_VIOLATION,
        'users_single_admin_key',
      );
    });

    it('allows any number of regular users next to the admin', async () => {
      await insertUser({ username: 'the_admin', role: 'admin' });

      await insertUser({ username: 'user_one' });
      await insertUser({ username: 'user_two' });
      await insertUser({ username: 'user_three' });

      const rows = await db('users').select('id');
      expect(rows).toHaveLength(4);
    });
  });

  describe('sessions', () => {
    const validHash = 'a'.repeat(64);

    function sessionRow(userId: number, overrides: Record<string, unknown> = {}) {
      return {
        user_id: userId,
        token_hash: validHash,
        csrf_token: 'csrf',
        expires_at: new Date(Date.now() + 60_000),
        ...overrides,
      };
    }

    it('accepts a valid session', async () => {
      const userId = await insertUser();

      await db('sessions').insert(sessionRow(userId));

      const rows = await db('sessions').select('id');
      expect(rows).toHaveLength(1);
    });

    it.each(['not-a-hash', 'A'.repeat(64), 'a'.repeat(63)])(
      'rejects the token hash %j',
      async (tokenHash) => {
        const userId = await insertUser();

        await expectRejected(
          db('sessions').insert(sessionRow(userId, { token_hash: tokenHash })),
          CHECK_VIOLATION,
          'sessions_token_hash_format',
        );
      },
    );

    it('rejects a session that expires before it was created', async () => {
      const userId = await insertUser();

      await expectRejected(
        db('sessions').insert(sessionRow(userId, { expires_at: new Date(Date.now() - 60_000) })),
        CHECK_VIOLATION,
        'sessions_expiry_check',
      );
    });

    it('rejects a duplicate token hash', async () => {
      const userId = await insertUser();
      await db('sessions').insert(sessionRow(userId));

      await expectRejected(
        db('sessions').insert(sessionRow(userId)),
        UNIQUE_VIOLATION,
        'sessions_token_hash_unique',
      );
    });

    it('rejects a session of a user that does not exist', async () => {
      await expectRejected(
        db('sessions').insert(sessionRow(999_999)),
        FOREIGN_KEY_VIOLATION,
        'sessions_user_id_foreign',
      );
    });

    it('does not let a user with sessions be deleted (no cascade)', async () => {
      const userId = await insertUser();
      await db('sessions').insert(sessionRow(userId));

      await expectRejected(
        db('users').where({ id: userId }).delete(),
        FOREIGN_KEY_VIOLATION,
        'sessions_user_id_foreign',
      );
    });
  });
});
