import type { Request, RequestHandler } from 'express';
import { AppError } from '../errors';
import { CSRF_HEADER } from './auth.cookies';
import { tokensMatch } from './tokens';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function isStateChanging(method: string): boolean {
  return STATE_CHANGING_METHODS.has(method.toUpperCase());
}

// Browsers always send the Origin header on a POST, PUT, PATCH or DELETE.
// Anything that does not come from our own page is rejected, even before the body is read.
export function requireAllowedOrigin(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (isStateChanging(req.method) && req.get('Origin') !== appOrigin) {
      next(new AppError(403, 'FORBIDDEN_ORIGIN', 'Request origin is not allowed.'));
      return;
    }
    next();
  };
}

// The token must come from the header: another site can make the browser send our
// cookies, but it cannot read the token cookie to copy it into a header.
export function hasValidCsrfToken(req: Request, expected: string): boolean {
  const sent = req.get(CSRF_HEADER);
  return sent !== undefined && tokensMatch(sent, expected);
}
