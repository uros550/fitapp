import type { RequestHandler, Response } from 'express';
import { AppError } from '../errors';
import { clearAuthCookies, readSessionToken, setAuthCookies } from './auth.cookies';
import type { AuthService, AuthenticatedSession } from './auth.service';
import { hasValidCsrfToken, isStateChanging } from './csrf';

export interface RequireAuthOptions {
  service: AuthService;
  secureCookies: boolean;
}

// Protects a route: only a valid session gets through, and every request that changes
// data must also carry the CSRF token. The user is then available through getAuth(res).
export function createRequireAuth({ service, secureCookies }: RequireAuthOptions): RequestHandler {
  return async (req, res, next) => {
    const token = readSessionToken(req);
    const session = token ? await service.authenticate(token) : undefined;

    if (!token || !session) {
      if (token) {
        // The cookie is useless (expired or unknown), so the browser should drop it.
        clearAuthCookies(res, secureCookies);
      }
      throw new AppError(401, 'UNAUTHENTICATED', 'You are not logged in.');
    }
    if (isStateChanging(req.method) && !hasValidCsrfToken(req, session.csrfToken)) {
      throw new AppError(403, 'INVALID_CSRF_TOKEN', 'Missing or invalid CSRF token.');
    }
    if (session.renewed) {
      setAuthCookies(res, secureCookies, token, session.csrfToken, session.expiresAt);
    }

    res.locals.auth = session;
    next();
  };
}

// For routes behind requireAuth.
export function getAuth(res: Response): AuthenticatedSession {
  const auth: AuthenticatedSession | undefined = res.locals.auth;
  if (!auth) {
    throw new Error('getAuth was called on a route that is not behind requireAuth.');
  }
  return auth;
}
