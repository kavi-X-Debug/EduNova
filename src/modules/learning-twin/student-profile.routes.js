import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../../middleware/require-user.js';
import { HttpError } from '../../shared/errors/http-error.js';
import { getStudentProfile, saveStudentProfile } from './student-profile.service.js';

const profileSchema = z.object({
  grade: z.number().int().min(1).max(13),
  subjects: z.array(z.string()).max(5),
  locale: z.enum(['en', 'si', 'ta']),
});

export const studentProfileRouter = Router({ mergeParams: true });
studentProfileRouter.use(requireUser);
studentProfileRouter.use((req, _res, next) => req.params.studentId === req.user.id
  ? next()
  : next(new HttpError(403, 'FORBIDDEN', 'Students may only access their own profile.')));
studentProfileRouter.get('/', async (req, res, next) => {
  try { res.json(await getStudentProfile(req.user.id)); } catch (error) { next(error); }
});
studentProfileRouter.put('/', async (req, res, next) => {
  try { res.json(await saveStudentProfile(req.user.id, profileSchema.parse(req.body))); } catch (error) { next(error); }
});
