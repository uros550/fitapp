// Roles and statuses mirror the CHECK constraints of the users table.
export type UserRole = 'user' | 'admin';
export type UserStatus = 'pending' | 'approved' | 'rejected' | 'deactivated';

// A users row as the authentication code needs it. The password hash never leaves the backend.
export interface User {
  id: number;
  username: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  failedLoginCount: number;
  lockedUntil: Date | null;
}

// The only user fields the API may return to the client.
export interface PublicUser {
  id: number;
  username: string;
  role: UserRole;
}

export interface FailedLoginUpdate {
  now: Date;
  maxAttempts: number;
  lockedUntil: Date;
}

export interface UsersRepository {
  // Usernames are unique ignoring case, so the lookup ignores case too.
  findByUsername(username: string): Promise<User | undefined>;
  // Adds one failed attempt in a single atomic statement. When the count reaches
  // maxAttempts, the account is locked until lockedUntil and the count starts over.
  registerFailedLogin(userId: number, update: FailedLoginUpdate): Promise<void>;
  clearFailedLogins(userId: number, now: Date): Promise<void>;
}

export interface NewSession {
  userId: number;
  tokenHash: string;
  csrfToken: string;
  now: Date;
  expiresAt: Date;
}

// A session together with the owner fields needed to decide whether it is still usable.
export interface SessionLookup {
  id: number;
  csrfToken: string;
  lastSeenAt: Date;
  expiresAt: Date;
  user: PublicUser & { status: UserStatus };
}

export interface SessionsRepository {
  create(session: NewSession): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<SessionLookup | undefined>;
  touch(sessionId: number, now: Date, expiresAt: Date): Promise<void>;
  deleteByTokenHash(tokenHash: string): Promise<void>;
  deleteExpiredForUser(userId: number, now: Date): Promise<void>;
}
