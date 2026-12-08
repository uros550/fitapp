import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// 32 random bytes (256 bits) as 43 URL-safe characters. Used for the session cookie and the CSRF token.
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

// The database stores only this hash of a session token (64 hex characters).
// A fast hash is enough here because the token is random, unlike a human-chosen password.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Compares two tokens in constant time, so the comparison time reveals nothing about them.
// Both sides are hashed first because timingSafeEqual requires inputs of equal length.
export function tokensMatch(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a).digest();
  const hashB = createHash('sha256').update(b).digest();
  return timingSafeEqual(hashA, hashB);
}
