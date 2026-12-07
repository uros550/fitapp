# FitApp

A web application for tracking daily nutrition (calories and macronutrients), workouts and physical activities, with statistics and charts.

> Status: early development.

## Planned stack

- Frontend: Angular
- Backend: Node.js, Express, TypeScript
- Database: PostgreSQL (Knex for queries and migrations)
- Hosting: Render (application) and Aiven (database)

## Deployment

The app runs as a single Render web service (Frankfurt, Free plan) at https://fitapp-32pz.onrender.com. Express serves both the API and the built Angular app.

- Auto-deploy: after the CI checks pass on `main`.
- Build command: `cd frontend && npm ci && npm run build && cd ../backend && npm ci && npm run build`
- Start command: `cd backend && npm start`
- Health check: `GET /api/health`
- Configuration: environment variables and one secret file (the Aiven CA certificate) are set in the Render dashboard. See `backend/.env.example` for the variable names. The authentication settings (`APP_ORIGIN`, `COOKIE_SECURE`, `TRUST_PROXY`, `BCRYPT_COST`) are explained in [docs/authentication.md](docs/authentication.md).
- Database: Aiven for PostgreSQL (Netherlands). Migrations are never run automatically. Run them manually from a local machine, for example `npx tsx --env-file=.env.aiven src/database/migrate.ts latest` in `backend`, where `.env.aiven` is a Git-ignored file with the production settings.
- The free instance spins down after 15 minutes without traffic, so the first request after a pause takes about a minute.
- Backup and restore: see [docs/backup-and-restore.md](docs/backup-and-restore.md).
- Authentication (login, sessions, CSRF protection, the admin account): see [docs/authentication.md](docs/authentication.md).