import type { Knex } from 'knex';
import type { SessionsRepository, UserRole, UserStatus } from './auth.types';

// One row of the sessions-and-owner query (snake_case columns, aliased where names clash).
interface SessionLookupRow {
  session_id: number;
  csrf_token: string;
  last_seen_at: Date;
  expires_at: Date;
  user_id: number;
  username: string;
  role: UserRole;
  status: UserStatus;
}

export function createSessionsRepository(db: Knex): SessionsRepository {
  return {
    async create(session) {
      await db('sessions').insert({
        user_id: session.userId,
        token_hash: session.tokenHash,
        csrf_token: session.csrfToken,
        created_at: session.now,
        last_seen_at: session.now,
        expires_at: session.expiresAt,
      });
    },

    async findByTokenHash(tokenHash) {
      const row: SessionLookupRow | undefined = await db('sessions')
        .join('users', 'users.id', 'sessions.user_id')
        .where('sessions.token_hash', tokenHash)
        .first(
          'sessions.id as session_id',
          'sessions.csrf_token',
          'sessions.last_seen_at',
          'sessions.expires_at',
          'users.id as user_id',
          'users.username',
          'users.role',
          'users.status',
        );
      if (!row) {
        return undefined;
      }
      return {
        id: row.session_id,
        csrfToken: row.csrf_token,
        lastSeenAt: row.last_seen_at,
        expiresAt: row.expires_at,
        user: { id: row.user_id, username: row.username, role: row.role, status: row.status },
      };
    },

    async touch(sessionId, now, expiresAt) {
      await db('sessions')
        .where({ id: sessionId })
        .update({ last_seen_at: now, expires_at: expiresAt });
    },

    async deleteByTokenHash(tokenHash) {
      await db('sessions').where({ token_hash: tokenHash }).delete();
    },

    async deleteExpiredForUser(userId, now) {
      await db('sessions').where({ user_id: userId }).andWhere('expires_at', '<=', now).delete();
    },
  };
}
