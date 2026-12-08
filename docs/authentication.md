# Authentication

Login, sessions, CSRF protection and the admin account.
Registration, the admin panel and password requests are
separate, later steps.

## How it works

- Accounts live in the `users` table, sessions in the `sessions` table.
- A successful login creates a session: a random 256-bit token is sent to the browser in a
  cookie, and only its SHA-256 hash is stored in the database. A stolen database copy
  therefore contains no usable session tokens.
- Every request that needs a login is checked against the database: the session must exist,
  must not be expired, and its owner must have the status `approved`. Deactivating an account
  takes effect on the very next request.
- Passwords are hashed with bcrypt. The password hash never leaves the backend.

### Tables

`users`: `id`, `username` (3-30 characters: ASCII letters, digits, underscore; unique ignoring
case), `password_hash`, `role` (`user` or `admin`, at most one admin), `status` (`pending`,
`approved`, `rejected`, `deactivated`), `failed_login_count`, `locked_until`, `created_at`,
`updated_at`.

`sessions`: `id`, `user_id` (foreign key to `users`, no cascade: accounts are deactivated,
never deleted), `token_hash` (unique, 64 lowercase hex characters), `csrf_token`,
`created_at`, `last_seen_at`, `expires_at`.


## Endpoints

Successful responses return the user without an envelope: `{ "id", "username", "role" }`.
Errors always look like `{ "error": { "code", "message" } }`.

| Endpoint                | Purpose                                       | Success                                            |
| ----------------------- | --------------------------------------------- | -------------------------------------------------- |
| `POST /api/auth/login`  | Body `{ username, password }`                 | `200` user, `fitapp_session` and `XSRF-TOKEN` set  |
| `GET /api/auth/session` | Who is logged in                              | `200` user, `XSRF-TOKEN` refreshed                 |
| `POST /api/auth/logout` | Ends the session (idempotent without session) | `204`, both cookies cleared                        |

| Status | Code                                                                    | When                                                                |
| ------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`, `INVALID_JSON`                                      | Bad request body                                                    |
| 401    | `INVALID_CREDENTIALS`                                                   | Unknown username or wrong password (same answer on purpose)         |
| 401    | `UNAUTHENTICATED`                                                       | No valid session                                                    |
| 403    | `ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `ACCOUNT_DEACTIVATED`            | Correct password, but the account may not log in                    |
| 403    | `ACCOUNT_LOCKED`                                                        | Correct password while the account is locked                        |
| 403    | `FORBIDDEN_ORIGIN`, `INVALID_CSRF_TOKEN`                                | Failed CSRF protection                                              |
| 413    | `PAYLOAD_TOO_LARGE`                                                     | Body over 10 kB                                                     |
| 429    | `TOO_MANY_REQUESTS`                                                     | Too many failed logins from one IP address (`Retry-After` is sent)  |

## Cookies and sessions

| Cookie           | Readable by JavaScript | Purpose                                                  |
| ---------------- | ---------------------- | -------------------------------------------------------- |
| `fitapp_session` | No (`HttpOnly`)        | The session token                                        |
| `XSRF-TOKEN`     | Yes                    | The CSRF token, copied by Angular into a request header  |

Both cookies use `SameSite=Lax`, `Path=/`, a `Max-Age` of 30 days and `Secure` when
`COOKIE_SECURE=true`. Responses of the auth endpoints send `Cache-Control: no-store`.

A session expires 30 days after it was last renewed. A session is renewed (new
`last_seen_at` and `expires_at`, cookies sent again) by a request that arrives at least one
hour after the previous renewal, so an active user stays logged in and an idle one is logged
out after 30 days. There is no absolute upper limit in this version. Expired sessions of a
user are deleted when that user logs in.

In development the Angular dev server proxies `/api` to the backend, so the browser sees a
single origin and the cookies are first-party. In production Express serves both the API and
the Angular app from one origin, so no CORS configuration is needed.

## CSRF protection

CSRF (Cross-Site Request Forgery) means another website making the browser send a request to
this app together with the user's cookies. Two defences are combined:

1. Every `POST`, `PUT`, `PATCH` and `DELETE` request must carry an `Origin` header equal to
   `APP_ORIGIN`. A request without it, or with another origin, is rejected with
   `FORBIDDEN_ORIGIN` before the body is read. Browsers always send `Origin` on such requests.
2. Every such request behind a login must also send the CSRF token in the `X-XSRF-TOKEN`
   header. Another site cannot read the `XSRF-TOKEN` cookie, so it cannot copy it into a
   header. Angular's `HttpClient` does this automatically for relative URLs.

When calling the API by hand (for example with `curl`) add `-H "Origin: <APP_ORIGIN>"`.

## Login protection

- **Same answer for unknown user and wrong password.** For an unknown username the server
  still spends the time of a bcrypt comparison (against a dummy hash), so response time does
  not reveal which usernames exist.
- **Status and lock are shown only after the correct password.** Someone who does not know
  the password learns nothing about the account.
- **Lockout per account.** After 5 wrong passwords the account is locked for 15 minutes and
  the counter starts again from 0. While it is locked, a wrong password gets the generic
  `401` and is not counted (it does not extend the lock). The counter is also cleared by a
  successful login. The counter does not decay with time.
- **Limit per IP address.** At most 20 failed logins per 15 minutes from one address
  (`429 TOO_MANY_REQUESTS`). Successful logins are not counted. The counter is kept in
  memory, so it restarts with the server.
- **Parallel attempts.** The failed-attempt counter is increased by a single SQL statement,
  so attempts that arrive at the same time cannot be lost.

Someone who knows a username can lock that account for 15 minutes by guessing wrong
passwords. This is an accepted trade-off for a small private app.

## Passwords

bcrypt (the native `bcrypt` package, which hashes on a thread pool and does not block the
server). The cost factor is `BCRYPT_COST` (10-14, default 12); every +1 doubles the time, and
the cost is stored inside each hash, so it can be raised later. At startup the server hashes
once and logs `bcrypt cost N: one hash takes about X ms`. Aim for roughly 250-500 ms on the
Render instance.

Render Free has a very slow CPU: cost 12 took about 1.5 s per login there and cost 10 takes
about 0.4 s, so production uses `BCRYPT_COST=10` (the lowest allowed value; the default stays 12
for faster machines). Unknown usernames are compared against a dummy hash made with the
configured cost, so `BCRYPT_COST` must have the same value everywhere accounts are created or
checked (the Render dashboard and `.env.aiven`). Otherwise the response time would reveal which
usernames exist.

bcrypt only uses the first 72 bytes of a password.

## Configuration

| Variable        | Meaning                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------- |
| `APP_ORIGIN`    | Required. The only origin allowed to change data. `http://localhost:4200` locally, `https://fitapp-32pz.onrender.com` on Render. No trailing slash. |
| `COOKIE_SECURE` | Required, `true` or `false`. `true` in production (HTTPS only). No default on purpose, so forgetting it stops the startup instead of weakening the cookies. |
| `TRUST_PROXY`   | Number of reverse proxies in front of the app (default 0). Needed so the real client IP is seen, for example by the login limit. 3 on Render, see below. |
| `BCRYPT_COST`   | bcrypt cost factor, 10-14 (default 12, 10 on Render).                                    |

`APP_ORIGIN` and `COOKIE_SECURE` are also needed in `.env.aiven`, because the migration
runner and the admin script read the full configuration.

### TRUST_PROXY on Render

Render uses `TRUST_PROXY=3`. Render does not document the number and Cloudflare sits in front
of it, so it was found by measuring on the live site, with failed logins for an unknown username
(they lock no account) and the `RateLimit` response header (`remaining`):

- `1` and `2`: `remaining` jumped around, so the key used by the limit changed from request to
  request (it was the address of a proxy, not of the client).
- `3`: `remaining` went down by exactly one per request, requests with a made-up
  `X-Forwarded-For` header (`9.9.9.9`, `8.8.8.8`) stayed in the same bucket, and a request from
  another network (a phone hotspot) started with a fresh bucket.

Repeat the check if the proxy chain may have changed (for example after changing the hosting):
the same requests, one at a time. A value that is too low makes many users share one bucket; a
value that is too high lets a client choose its own address with `X-Forwarded-For`. The limit
restarts with the server, so a redeploy clears it.

## Creating the admin account

There is exactly one admin, created by a script and never through the app. The password is
typed without being shown, so it is never in a command line, a file or the shell history.

```
cd backend
npm run admin:create
```

For the production database use the Git-ignored `.env.aiven` file. The script prints the
target database and asks you to type its name before it does anything:

```
cd backend
npx tsx --env-file=.env.aiven src/scripts/create-admin.ts
```

The script refuses to run if an admin already exists. Do not reuse a production password for
local testing.

## Rolling out a change that adds migrations

Render deploys automatically as soon as a change is merged into `main`, but migrations are
never run automatically. New tables are added without touching existing ones, so the old code
keeps working while the database is already ahead. The order is:

1. Back up the production database (see [backup-and-restore.md](backup-and-restore.md)).
2. From the feature branch run `npx tsx --env-file=.env.aiven src/database/migrate.ts latest`
   in `backend`, then `status` to check.
3. Add new environment variables in the Render dashboard (the app refuses to start without the
   required ones).
4. Merge the pull request. Render deploys.
5. Check the Render log for `Server listening` and the bcrypt timing line.
6. Run the admin script on production (only the first time).

## Tests

- `npm test` runs the unit tests. They use fake repositories and a controllable clock, so
  they need no database.
- `npm run test:integration` runs the integration tests on the local database `fitapp_test`.
  It reads `backend/.env.test` (Git-ignored) with the same variables as `.env`, pointing at
  `fitapp_test`, and it refuses to run against any other database. It applies the migrations
  first, and deletes all rows between tests.

## Known limitations and later steps

- No absolute session limit; the per-IP limit is in memory; the failed-attempt counter does
  not decay with time.
- Security headers (for example hiding `X-Powered-By`) and a periodic cleanup of expired
  sessions of users who never log in again belong to a later hardening step.
- Registration, the admin panel and password requests are separate steps. Their error codes
  and the `new_password_hash` column are added then.