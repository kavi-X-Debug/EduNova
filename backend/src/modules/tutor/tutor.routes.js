import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import { HttpError } from '../../shared/errors/http-error.js';
import { tutorQuestionSchema } from './tutor.schemas.js';
import { askTutor } from './tutor.service.js';

export const tutorRouter = Router({ mergeParams: true });
tutorRouter.use(requireUser);
tutorRouter.post('/messages', async (req, res, next) => {
  try {
    if (req.params.studentId !== req.user.id) throw new HttpError(403, 'FORBIDDEN', 'Students may only ask the tutor for themselves.');
    res.status(201).json(await askTutor(req.user.id, tutorQuestionSchema.parse(req.body)));
  } catch (error) { next(error); }
});
