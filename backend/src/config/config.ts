import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);

// An origin is scheme + host + optional port, with no path and no trailing slash:
// exactly the form browsers send in the Origin header.
function isOrigin(value: string): boolean {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
}

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: port.default(3000),
    HOST: z.string().min(1).default('127.0.0.1'),
    FRONTEND_DIR: z.string().min(1).optional(),
    DB_HOST: z.string().min(1),
    DB_PORT: port,
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_NAME: z.string().min(1),
    // "disable" is for the local database; "verify" encrypts and checks the server certificate.
    DB_SSL: z.enum(['disable', 'verify']).default('disable'),
    DB_CA_FILE: z.string().min(1).optional(),
    // The only origin allowed to send requests that change data (CSRF protection).
    APP_ORIGIN: z.string().refine(isOrigin, {
      message: 'Must be an origin such as https://example.com (no path, no trailing slash)',
    }),
    // No default on purpose: forgetting it in production must stop the startup
    // instead of silently weakening the session cookie.
    COOKIE_SECURE: z.enum(['true', 'false']).transform((value) => value === 'true'),
    // Number of reverse proxies in front of the app (Render: probably 1). 0 means none.
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    // bcrypt cost factor: every +1 doubles the hashing time. The final value is chosen
    // by measuring on Render.
    BCRYPT_COST: z.coerce.number().int().min(10).max(14).default(12),
  })
  .refine((value) => value.DB_SSL !== 'verify' || value.DB_CA_FILE !== undefined, {
    path: ['DB_CA_FILE'],
    message: 'Required when DB_SSL is "verify"',
  });

export type Config = z.infer<typeof schema>;

// "note" adds context to the error message, for example where the .env file was looked for.
export function parseConfig(env: NodeJS.ProcessEnv, note?: string): Config {
  const parsed = schema.safeParse(env);

  if (!parsed.success) {
    // Print only variable names and problems, never the values.
    const problems = parsed.error.issues.map(
      (issue) => `- ${issue.path.join('.')}: ${issue.message}`,
    );
    const where = note ? ` (${note})` : '';
    throw new Error(`Invalid environment configuration${where}:\n${problems.join('\n')}`);
  }

  return parsed.data;
}
