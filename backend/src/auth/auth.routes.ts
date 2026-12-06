import { rateLimit } from 'express-rate-limit';
import { Router, type RequestHandler } from 'express';
import { AppError } from '../errors';
import { clearAuthCookies, readSessionToken, setAuthCookies, setCsrfCookie } from './auth.cookies';
import { getAuth } from './auth.middleware';
import type { AuthService } from './auth.service';
import { loginSchema } from './auth.validation';
import { hasValidCsrfToken } from './csrf';

export interface LoginRateLimit {
  windowMs: number;
  // Failed attempts allowed per IP address inside the window.
  limit: number;
}

export interface AuthRouterOptions {
  service: AuthService;
  requireAuth: RequestHandler;
  secureCookies: boolean;
  loginRateLimit: LoginRateLimit;
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const { service, requireAuth, secureCookies } = options;
  const router = Router();

  // Responses here are personal and must never be stored by a browser or a proxy.
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // The counter lives in memory per IP address and restarts with the server.
  const loginLimiter = rateLimit({
    windowMs: options.loginRateLimit.windowMs,
    limit: options.loginRateLimit.limit,
    // Only failed attempts count, so a person who logs in correctly is never blocked.
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(
        new AppError(429, 'TOO_MANY_REQUESTS', 'Too many failed login attempts. Try again later.'),
      );
    },
  });

  router.post('/login', loginLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Username and password are required.');
    }

    const result = await service.login(parsed.data.username, parsed.data.password);
    setAuthCookies(res, secureCookies, result.sessionToken, result.csrfToken, result.expiresAt);
    res.json(result.user);
  });

  router.get('/session', requireAuth, (_req, res) => {
    const session = getAuth(res);
    // requireAuth already sent both cookies when it renewed the session.
    if (!session.renewed) {
      setCsrfCookie(res, secureCookies, session.csrfToken, session.expiresAt);
    }
    res.json(session.user);
  });

  // Not behind requireAuth: logging out without a valid session is not an error, it just
  // clears the cookies. With a valid session, the CSRF token is still required.
  router.post('/logout', async (req, res) => {
    const token = readSessionToken(req);
    if (token) {
      const session = await service.authenticate(token);
      if (session) {
        if (!hasValidCsrfToken(req, session.csrfToken)) {
          throw new AppError(403, 'INVALID_CSRF_TOKEN', 'Missing or invalid CSRF token.');
        }
        await service.logout(token);
      }
    }
    clearAuthCookies(res, secureCookies);
    res.status(204).end();
  });

  return router;
}
