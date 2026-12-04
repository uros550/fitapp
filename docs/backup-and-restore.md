# Backup and restore

The production database is the Aiven PostgreSQL `fitapp` database. The code is in Git. Secrets (passwords, the CA certificate) are not part of a backup and are kept outside the repository.

## Policy

- **When:** once a week, and always before running a migration on the production database.
- **Where:** `backups/` in the repository root (ignored by Git) on the development machine. After each weekly backup, copy the new file to the private USB drive. Keep the drive disconnected between copies. Encrypting it is recommended (for example BitLocker To Go).
- **Retention:** keep at least the last 8 backups. Delete older ones from both places.
- **Aiven's own backups:** a free Aiven service restores its data from its own backup when it is powered on again, but this is not a replacement for ours. Do not rely on it.

## File name

`fitapp-aiven-YYYY-MM-DD-migr-<last applied migration or none>.dump`

## Version rule

The server that receives a restore, and the `pg_restore` that runs it, must be the same minor version as the source server or newer. Check the source version in the archive header (`Dumped from database version`). Keep the local PostgreSQL installation (server and client tools) up to date. A restore of a dump from Aiven 18.7 into a local 18.6 server failed on `pg_attver` and worked after the update to 18.7.

## Create a backup

Run from the repository root. Replace `<AIVEN_HOST>`, `<AIVEN_PORT>` and `<CA_FILE>` with the values from the Aiven console and the local certificate file. The password is typed when asked, never put in a command or a file in the repository.

```
mkdir backups
set PGSSLMODE=verify-ca
set PGSSLROOTCERT=<CA_FILE>
pg_dump --host=<AIVEN_HOST> --port=<AIVEN_PORT> --username=fitapp_app --dbname=fitapp --format=custom --no-owner --no-privileges --file=backups\fitapp-aiven-YYYY-MM-DD-migr-none.dump
set PGSSLMODE=
set PGSSLROOTCERT=
```

The Aiven service must be running (a powered-off free service has to be powered on first and takes about 5 minutes).

## Check a backup

```
pg_restore --list backups\<file>.dump
```

The list must contain the application tables and the Knex tables `knex_migrations` and `knex_migrations_lock`.

## Test restore (local, tested)

Never run this against `fitapp_dev`, `fitapp_test` or Aiven. Use a temporary database:

```
psql --host=127.0.0.1 --port=5432 --username=postgres --dbname=postgres -c "CREATE DATABASE fitapp_restore_test OWNER fitapp_dev;"
pg_restore --host=127.0.0.1 --port=5432 --username=fitapp_dev --dbname=fitapp_restore_test --no-owner --no-privileges --exit-on-error backups\<file>.dump
psql --host=127.0.0.1 --port=5432 --username=fitapp_dev --dbname=fitapp_restore_test -c "\dt"
psql --host=127.0.0.1 --port=5432 --username=postgres --dbname=postgres -c "DROP DATABASE fitapp_restore_test;"
```

Do a test restore after major schema changes and at least once in a while.

## Restore into Aiven (not rehearsed yet)

1. Check the archive version rule above (Aiven is the target, so the tools only need to be new enough to read the archive).
2. The target database must be empty. Never restore over existing tables without deciding explicitly to drop them first.
3. Connect as `fitapp_app` so it owns the restored objects, and use `--no-owner --no-privileges --exit-on-error`.
4. Afterwards run `migrate:status` against Aiven and check `GET /api/health` on the Render service.

Rehearse this once, with real data, before relying on it.