import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import * as service from './learning-path.service.js';
import { HttpError } from '../../shared/errors/http-error.js';

export const learningPathRouter = Router({ mergeParams: true });
learningPathRouter.use(requireUser);
learningPathRouter.use((req, _res, next) => req.params.studentId === req.user.id
  ? next()
  : next(new HttpError(403, 'FORBIDDEN', 'Students may only access their own learning path.')));
learningPathRouter.get('/', async (req, res, next) => {
  try { res.json(await service.getLearningPath(req.user.id)); } catch (error) { next(error); }
});
learningPathRouter.post('/steps/:stepId/complete', async (req, res, next) => {
  try { res.json(await service.completeLearningPathStep(req.user.id, req.params.stepId)); } catch (error) { next(error); }
});
