import { AppError } from '../errors';
import type { PublicUser, SessionsRepository, User, UsersRepository } from './auth.types';
import type { PasswordHasher } from './password';
import { generateToken, hashToken } from './tokens';

export const MAX_FAILED_LOGINS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;
export const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
// A session is renewed at most this often, so requests do not write to the database every time.
export const SESSION_RENEW_INTERVAL_MS = 60 * 60 * 1000;

export interface LoginResult {
  user: PublicUser;
  sessionToken: string;
  csrfToken: string;
  expiresAt: Date;
}

export interface AuthenticatedSession {
  user: PublicUser;
  csrfToken: string;
  expiresAt: Date;
  // True when the session was just extended, so the cookies should be sent again.
  renewed: boolean;
}

export interface AuthService {
  login(username: string, password: string): Promise<LoginResult>;
  authenticate(sessionToken: string): Promise<AuthenticatedSession | undefined>;
  logout(sessionToken: string): Promise<void>;
}

export interface AuthServiceOptions {
  users: UsersRepository;
  sessions: SessionsRepository;
  hasher: PasswordHasher;
  // Replaced by a controllable clock in tests.
  now?: () => Date;
}

function invalidCredentials(): AppError {
  return new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
}

// Called only after the password was correct, so the real reason can be shown.
function accountProblem(user: User, now: Date): AppError | undefined {
  switch (user.status) {
    case 'pending':
      return new AppError(403, 'ACCOUNT_PENDING', 'Your account is waiting for approval.');
    case 'rejected':
      return new AppError(403, 'ACCOUNT_REJECTED', 'Your registration was rejected.');
    case 'deactivated':
      return new AppError(403, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated.');
    case 'approved':
      break;
  }

  if (user.lockedUntil !== null && user.lockedUntil > now) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
    const unit = minutes === 1 ? 'minute' : 'minutes';
    return new AppError(
      403,
      'ACCOUNT_LOCKED',
      `Too many failed attempts. Try again in ${minutes} ${unit}.`,
    );
  }
  return undefined;
}

export function createAuthService(options: AuthServiceOptions): AuthService {
  const { users, sessions, hasher } = options;
  const now = options.now ?? (() => new Date());

  return {
    async login(username, password) {
      const user = await users.findByUsername(username);
      if (!user) {
        // Same time and same answer as a wrong password, so usernames cannot be probed.
        await hasher.compareWithDummy(password);
        throw invalidCredentials();
      }

      const passwordCorrect = await hasher.compare(password, user.passwordHash);
      const current = now();
      const locked = user.lockedUntil !== null && user.lockedUntil > current;

      if (!passwordCorrect) {
        // While the account is locked, wrong attempts are not counted: they must not extend the lock.
        if (!locked) {
          await users.registerFailedLogin(user.id, {
            now: current,
            maxAttempts: MAX_FAILED_LOGINS,
            lockedUntil: new Date(current.getTime() + LOCK_DURATION_MS),
          });
        }
        throw invalidCredentials();
      }

      const problem = accountProblem(user, current);
      if (problem) {
        throw problem;
      }

      if (user.failedLoginCount > 0 || user.lockedUntil !== null) {
        await users.clearFailedLogins(user.id, current);
      }
      // Lazy cleanup: old sessions of this user are removed whenever the user logs in.
      await sessions.deleteExpiredForUser(user.id, current);

      const sessionToken = generateToken();
      const csrfToken = generateToken();
      const expiresAt = new Date(current.getTime() + SESSION_LIFETIME_MS);
      await sessions.create({
        userId: user.id,
        tokenHash: hashToken(sessionToken),
        csrfToken,
        now: current,
        expiresAt,
      });

      return {
        user: { id: user.id, username: user.username, role: user.role },
        sessionToken,
        csrfToken,
        expiresAt,
      };
    },

    async authenticate(sessionToken) {
      const tokenHash = hashToken(sessionToken);
      const found = await sessions.findByTokenHash(tokenHash);
      if (!found) {
        return undefined;
      }

      const current = now();
      if (found.expiresAt <= current) {
        await sessions.deleteByTokenHash(tokenHash);
        return undefined;
      }
      // Checked on every request, so deactivation cuts access immediately.
      if (found.user.status !== 'approved') {
        return undefined;
      }

      // Sliding expiry: an active user stays logged in, an idle one is logged out after 30 days.
      let expiresAt = found.expiresAt;
      let renewed = false;
      if (current.getTime() - found.lastSeenAt.getTime() >= SESSION_RENEW_INTERVAL_MS) {
        expiresAt = new Date(current.getTime() + SESSION_LIFETIME_MS);
        await sessions.touch(found.id, current, expiresAt);
        renewed = true;
      }

      return {
        user: { id: found.user.id, username: found.user.username, role: found.user.role },
        csrfToken: found.csrfToken,
        expiresAt,
        renewed,
      };
    },

    async logout(sessionToken) {
      await sessions.deleteByTokenHash(hashToken(sessionToken));
    },
  };
}
