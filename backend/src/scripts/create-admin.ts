import readline from 'node:readline/promises';
import knex from 'knex';
import { createPasswordHasher } from '../auth/password';
import { config } from '../config/env';
import { confirmTarget } from '../database/confirm-target';
import { knexConfig } from '../database/knex-config';
import {
  describeTarget,
  requiresConfirmation,
  type MigrationTarget,
} from '../database/migration-guard';
import { createUsersRepository } from '../users/users.repository';
import { usernameSchema } from '../users/users.validation';

async function askVisible(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

// Reads a line without showing what is typed. The password never appears on the screen,
// in a command line, in the shell history or in any file.
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    let value = '';

    function finish(): void {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    }

    function onData(chunk: string): void {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish();
          resolve(value);
          return;
        }
        if (char === '\u0003') {
          // Ctrl+C
          finish();
          reject(new Error('Cancelled.'));
          return;
        }
        if (char === '\b' || char === '\u007f') {
          value = value.slice(0, -1);
          continue;
        }
        value += char;
      }
    }

    stdout.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    stdin.on('data', onData);
  });
}

// PostgreSQL error code 23505: a unique index was violated.
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}

async function main(): Promise<void> {
  if (!process.stdin.isTTY) {
    throw new Error(
      'This script needs an interactive terminal: the password is typed without being shown.',
    );
  }

  const target: MigrationTarget = {
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_USER,
    database: config.DB_NAME,
  };
  console.log(`Admin account target: ${describeTarget(target)}`);

  // The same guard as the migrations: an unexpected database must be confirmed by typing its name.
  if (requiresConfirmation(target) && !(await confirmTarget(target.database))) {
    throw new Error('Cancelled: the target database was not confirmed.');
  }

  const db = knex(knexConfig);
  try {
    const users = createUsersRepository(db);
    if (await users.adminExists()) {
      throw new Error('An admin account already exists. Nothing was changed.');
    }

    const parsed = usernameSchema.safeParse(await askVisible('Admin username: '));
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message ?? 'Invalid username.');
    }
    const username = parsed.data;

    const password = await askHidden('Password (not shown): ');
    if (password === '') {
      throw new Error('The password cannot be empty. Nothing was changed.');
    }
    if (password !== (await askHidden('Repeat password: '))) {
      throw new Error('The passwords do not match. Nothing was changed.');
    }

    const hasher = await createPasswordHasher(config.BCRYPT_COST);
    const passwordHash = await hasher.hash(password);

    try {
      await users.createUser({ username, passwordHash, role: 'admin', status: 'approved' });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new Error('That username is already taken. Nothing was changed.', { cause: error });
      }
      throw error;
    }
    console.log(`Admin account "${username}" created (bcrypt cost ${config.BCRYPT_COST}).`);
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
