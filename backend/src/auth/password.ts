import { randomBytes } from 'node:crypto';
import { compare, hash } from 'bcrypt';

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  compare(password: string, passwordHash: string): Promise<boolean>;
  // Spends the same time as a real comparison, so an unknown username cannot be told
  // apart from a wrong password by the response time.
  compareWithDummy(password: string): Promise<void>;
}

export interface MeasuredPasswordHasher extends PasswordHasher {
  // How long creating the dummy hash took at startup: roughly the real cost of one hash
  // on this machine (it includes a little one-time warm-up).
  startupHashMs: number;
}

// The async bcrypt functions run on a thread pool and do not block the event loop.
export async function createPasswordHasher(cost: number): Promise<MeasuredPasswordHasher> {
  const startedAt = performance.now();
  const dummyHash = await hash(randomBytes(16).toString('hex'), cost);
  const startupHashMs = Math.round(performance.now() - startedAt);

  return {
    startupHashMs,
    hash: (password) => hash(password, cost),
    compare: (password, passwordHash) => compare(password, passwordHash),
    compareWithDummy: async (password) => {
      await compare(password, dummyHash);
    },
  };
}
