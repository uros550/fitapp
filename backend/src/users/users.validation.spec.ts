import { describe, expect, it } from 'vitest';
import { usernameSchema } from './users.validation';

describe('usernameSchema', () => {
  it.each(['uros_550', '___', 'A'.repeat(30)])('accepts %j', (username) => {
    expect(usernameSchema.safeParse(username).success).toBe(true);
  });

  it.each(['', 'ab', 'a'.repeat(31), 'with space', 'čšž123', 'a-b', 'name\n'])(
    'rejects %j',
    (username) => {
      expect(usernameSchema.safeParse(username).success).toBe(false);
    },
  );
});
