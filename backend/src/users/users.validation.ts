import { z } from 'zod';

// The same rule as the users_username_format constraint in the database.
export const usernameSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9_]{3,30}$/,
    'Username must be 3-30 characters: letters, digits or underscore.',
  );
