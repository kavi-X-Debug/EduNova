import { z } from 'zod';
const optionSchema = z.string().regex(/^\d+\/\d+$/, 'Options must use numerator/denominator format.').refine((v) => Number(v.split('/')[1]) > 0 && Number(v.split('/')[0]) <= Number(v.split('/')[1]), 'Option must be a proper fraction.');
export const fractionQuestionSchema = z.object({
  conceptId: z.string().regex(/^[a-z0-9-]{3,80}$/), locale: z.enum(['en','si','ta']),
  level: z.number().int().min(1).max(3), promptKey: z.enum(['games.maths.fractionIsland.firstQuestion','games.maths.fractionIsland.guidedQuestion','games.maths.fractionIsland.retryQuestion']),
  numerator: z.number().int().positive(), denominator: z.number().int().positive(),
  options: z.array(optionSchema).min(3).max(6), answerNumerator: z.number().int().positive(), answerDenominator: z.number().int().positive()
}).superRefine((value, context) => {
  if (value.numerator > value.denominator || value.answerNumerator > value.answerDenominator) context.addIssue({ code: 'custom', message: 'Fractions must be proper fractions.' });
  if (new Set(value.options).size !== value.options.length) context.addIssue({ code: 'custom', message: 'Options must be unique.' });
  const matchesAnswer = value.options.some((option) => {
    const [n, d] = option.split('/').map(Number);
    return n * value.answerDenominator === value.answerNumerator * d;
  });
  if (!matchesAnswer) context.addIssue({ code: 'custom', message: 'Options must contain one value equivalent to the answer key.' });
});
export const listQuestionsSchema = z.object({
  status: z.enum(['draft','in_review','approved','retired']).optional(),
  locale: z.enum(['en','si','ta']).optional(), level: z.coerce.number().int().min(1).max(3).optional()
});
export const reviewNoteSchema = z.object({ note: z.string().trim().min(3).max(500) });
export const questionVersionSchema = z.object({ questionId: z.string().uuid(), version: z.coerce.number().int().positive() });
export const learningResourceSchema = z.object({
  conceptId: z.string().regex(/^[a-z0-9-]{3,80}$/),
  locale: z.enum(['en','si','ta']),
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(20).max(12000),
});
export const resourceIdSchema = z.object({ resourceId: z.string().uuid() });
export const listResourcesSchema = z.object({ status: z.enum(['draft','in_review','approved','retired']).optional(), locale: z.enum(['en','si','ta']).optional(), conceptId: z.string().optional() });
