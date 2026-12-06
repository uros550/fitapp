import { beforeAll, describe, expect, it } from 'vitest';
import { createPasswordHasher, type MeasuredPasswordHasher } from './password';

describe('password hasher', () => {
  let hasher: MeasuredPasswordHasher;

  beforeAll(async () => {
    // Cost 4 is the lowest bcrypt allows and keeps the tests fast; production uses BCRYPT_COST.
    hasher = await createPasswordHasher(4);
  });

  it('creates a bcrypt hash with the requested cost that does not contain the password', async () => {
    const hash = await hasher.hash('correct horse');

    expect(hash).toMatch(/^\$2[aby]\$04\$/);
    expect(hash).not.toContain('correct horse');
  });

  it('creates a different hash for the same password every time (random salt)', async () => {
    const first = await hasher.hash('same password');
    const second = await hasher.hash('same password');

    expect(first).not.toBe(second);
  });

  it('accepts the correct password', async () => {
    const hash = await hasher.hash('correct horse');

    expect(await hasher.compare('correct horse', hash)).toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hasher.hash('correct horse');

    expect(await hasher.compare('wrong horse', hash)).toBe(false);
  });

  it('can spend the time of a comparison without a real account', async () => {
    await expect(hasher.compareWithDummy('anything')).resolves.toBeUndefined();
  });

  it('measures how long the startup hash took', () => {
    expect(hasher.startupHashMs).toBeGreaterThanOrEqual(0);
  });
});
