import type { Knex } from 'knex';
import type { User, UserRole, UsersRepository, UserStatus } from '../auth/auth.types';

export interface NewUser {
  username: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
}

// Creating accounts is not needed for login, so it is kept out of UsersRepository.
// The admin script uses it now, and registration will use it later.
export interface UserCreation {
  createUser(user: NewUser): Promise<void>;
  adminExists(): Promise<boolean>;
}

// The users table as the database returns it (snake_case columns).
interface UserRow {
  id: number;
  username: string;
  password_hash: string;
  role: UserRole;
  status: UserStatus;
  failed_login_count: number;
  locked_until: Date | null;
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    role: row.role,
    status: row.status,
    failedLoginCount: row.failed_login_count,
    lockedUntil: row.locked_until,
  };
}

// Takes the Knex instance as a parameter, so the server, scripts and tests choose the database.
export function createUsersRepository(db: Knex): UsersRepository & UserCreation {
  return {
    async findByUsername(username) {
      const row = await db<UserRow>('users')
        .whereRaw('lower(username) = lower(?)', [username])
        .first();
      return row ? toUser(row) : undefined;
    },

    async registerFailedLogin(userId, { now, maxAttempts, lockedUntil }) {
      // One statement: two parallel wrong attempts can never both read the same old count.
      // On the last allowed attempt the account is locked and the count starts over from 0.
      await db('users')
        .where({ id: userId })
        .update({
          failed_login_count: db.raw(
            'CASE WHEN failed_login_count + 1 >= ? THEN 0 ELSE failed_login_count + 1 END',
            [maxAttempts],
          ),
          locked_until: db.raw(
            'CASE WHEN failed_login_count + 1 >= ? THEN ?::timestamptz ELSE locked_until END',
            [maxAttempts, lockedUntil.toISOString()],
          ),
          updated_at: now,
        });
    },

    async clearFailedLogins(userId, now) {
      await db('users')
        .where({ id: userId })
        .update({ failed_login_count: 0, locked_until: null, updated_at: now });
    },

    async createUser(user) {
      await db('users').insert({
        username: user.username,
        password_hash: user.passwordHash,
        role: user.role,
        status: user.status,
      });
    },

    async adminExists() {
      const row = await db('users').where({ role: 'admin' }).first('id');
      return row !== undefined;
    },
  };
}
