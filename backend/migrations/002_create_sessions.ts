import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('sessions', (table) => {
    table.increments('id');
    // No ON DELETE CASCADE: accounts are only deactivated, never deleted.
    table.integer('user_id').notNullable().references('id').inTable('users');
    // Only the SHA-256 hash of the cookie token is stored, never the token itself.
    table.text('token_hash').notNullable().unique();
    table.text('csrf_token').notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('last_seen_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('expires_at', { useTz: true }).notNullable();
    // Used to find and delete all sessions of one user.
    table.index('user_id');
  });

  // A SHA-256 hash is exactly 64 hex characters; this catches a raw token stored by mistake.
  await knex.raw(
    `ALTER TABLE sessions ADD CONSTRAINT sessions_token_hash_format CHECK (token_hash ~ '^[0-9a-f]{64}$')`,
  );
  await knex.raw(
    `ALTER TABLE sessions ADD CONSTRAINT sessions_expiry_check CHECK (expires_at > created_at)`,
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('sessions');
}
