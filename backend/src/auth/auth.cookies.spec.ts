import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { readSessionToken } from './auth.cookies';

function requestWith(cookie: string | undefined): Request {
  return { headers: { cookie } } as unknown as Request;
}

describe('readSessionToken', () => {
  it('reads the session cookie among other cookies', () => {
    const request = requestWith('theme=dark; fitapp_session=abc123; XSRF-TOKEN=xyz');

    expect(readSessionToken(request)).toBe('abc123');
  });

  it('returns nothing when there is no Cookie header', () => {
    expect(readSessionToken(requestWith(undefined))).toBeUndefined();
  });

  it('returns nothing when the session cookie is missing', () => {
    expect(readSessionToken(requestWith('theme=dark; XSRF-TOKEN=xyz'))).toBeUndefined();
  });

  it('returns nothing for an empty session cookie', () => {
    expect(readSessionToken(requestWith('fitapp_session='))).toBeUndefined();
  });

  it('does not mistake another cookie whose name only ends the same way', () => {
    expect(readSessionToken(requestWith('old_fitapp_session=abc123'))).toBeUndefined();
  });

  it('keeps an equals sign that is part of the value', () => {
    expect(readSessionToken(requestWith('fitapp_session=abc=123'))).toBe('abc=123');
  });
});
