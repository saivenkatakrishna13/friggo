import { z } from 'zod';
import { USER_VALIDATION_LIMITS } from '../constants/user.constants.js';

export const listEngineersQuerySchema = z
  .object({
    search: z
      .string({ error: 'Search must be a string' })
      .trim()
      .max(
        USER_VALIDATION_LIMITS.NAME_MAX_LENGTH,
        `Search must be at most ${USER_VALIDATION_LIMITS.NAME_MAX_LENGTH} characters`
      )
      .optional(),
  })
  .strict();

export default { listEngineersQuerySchema };
