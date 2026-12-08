import type { Request, Response } from 'express';

export const SESSION_COOKIE = 'fitapp_session';
// The name Angular's HttpClient looks for, and the header it copies the value into.
export const CSRF_COOKIE = 'XSRF-TOKEN';
export const CSRF_HEADER = 'X-XSRF-TOKEN';

// Reads the session token from the Cookie header. Only our own cookie is read, and the
// token is then looked up by its hash, so a strange header can do no harm.
export function readSessionToken(req: Request): string | undefined {
  const header = req.headers.cookie;
  if (!header) {
    return undefined;
  }

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) {
      continue;
    }
    if (part.slice(0, separator).trim() === SESSION_COOKIE) {
      const value = part.slice(separator + 1).trim();
      return value === '' ? undefined : value;
    }
  }
  return undefined;
}

function cookieOptions(secure: boolean, httpOnly: boolean) {
  return { path: '/', httpOnly, secure, sameSite: 'lax' as const };
}

// Express expects the lifetime in milliseconds and writes Max-Age in seconds.
function remainingMs(expiresAt: Date, now: Date): number {
  return Math.max(0, expiresAt.getTime() - now.getTime());
}

// The CSRF cookie must be readable by JavaScript (no HttpOnly), so Angular can copy it into a header.
export function setCsrfCookie(
  res: Response,
  secure: boolean,
  csrfToken: string,
  expiresAt: Date,
  now: Date = new Date(),
): void {
  res.cookie(CSRF_COOKIE, csrfToken, {
    ...cookieOptions(secure, false),
    maxAge: remainingMs(expiresAt, now),
  });
}

// The session cookie is HttpOnly: JavaScript in the page can never read it.
export function setAuthCookies(
  res: Response,
  secure: boolean,
  sessionToken: string,
  csrfToken: string,
  expiresAt: Date,
  now: Date = new Date(),
): void {
  res.cookie(SESSION_COOKIE, sessionToken, {
    ...cookieOptions(secure, true),
    maxAge: remainingMs(expiresAt, now),
  });
  setCsrfCookie(res, secure, csrfToken, expiresAt, now);
}

// An empty value with Max-Age=0 makes the browser delete the cookie right away.
export function clearAuthCookies(res: Response, secure: boolean): void {
  res.cookie(SESSION_COOKIE, '', { ...cookieOptions(secure, true), maxAge: 0 });
  res.cookie(CSRF_COOKIE, '', { ...cookieOptions(secure, false), maxAge: 0 });
}
