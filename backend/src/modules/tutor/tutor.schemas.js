import { z } from 'zod';

export const tutorQuestionSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  locale: z.enum(['en', 'si', 'ta']),
  conceptId: z.string().trim().min(1).max(120).optional(),
});
