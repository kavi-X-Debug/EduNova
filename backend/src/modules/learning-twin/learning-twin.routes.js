import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import { HttpError } from '../../shared/errors/http-error.js';
import { getMastery } from './learning-twin.service.js';

export const learningTwinRouter = Router({ mergeParams: true });
learningTwinRouter.use(requireUser);
learningTwinRouter.get('/mastery', async (req, res, next) => {
  try {
    if (req.params.studentId !== req.user.id) throw new HttpError(403, 'FORBIDDEN', 'Students may only view their own Learning Twin.');
    res.json(await getMastery(req.user.id));
  } catch (error) { next(error); }
});
