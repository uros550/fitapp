import { describe, expect, it } from 'vitest';
import { generateToken, hashToken, tokensMatch } from './tokens';

describe('generateToken', () => {
  it('returns a URL-safe token of 43 characters (32 random bytes)', () => {
    expect(generateToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('returns a different token every time', () => {
    expect(generateToken()).not.toBe(generateToken());
  });
});

describe('hashToken', () => {
  it('returns 64 lowercase hex characters, the format the sessions table requires', () => {
    expect(hashToken(generateToken())).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic', () => {
    expect(hashToken('some-token')).toBe(hashToken('some-token'));
  });

  it('gives different hashes for different tokens', () => {
    expect(hashToken('token-a')).not.toBe(hashToken('token-b'));
  });

  it('does not contain the token itself', () => {
    expect(hashToken('some-token')).not.toContain('some-token');
  });
});

describe('tokensMatch', () => {
  it('is true for equal tokens', () => {
    expect(tokensMatch('same-token', 'same-token')).toBe(true);
  });

  it('is false for different tokens of the same length', () => {
    expect(tokensMatch('token-a', 'token-b')).toBe(false);
  });

  it('is false for tokens of different lengths instead of throwing', () => {
    expect(tokensMatch('short', 'a-much-longer-token')).toBe(false);
  });

  it('is false for an empty token', () => {
    expect(tokensMatch('', 'some-token')).toBe(false);
  });
});
