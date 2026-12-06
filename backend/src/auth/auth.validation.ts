import { z } from 'zod';

// Login only checks the shape of the request. The real username and password rules
// are applied when an account is created, not here.
export const loginSchema = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(1000),
});
