import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import { getRecallDue, postAttempt, postSession } from './fraction-island.controller.js';
export const fractionIslandRouter = Router({ mergeParams: true });
fractionIslandRouter.use(requireUser);
fractionIslandRouter.get('/recall-due', getRecallDue);
fractionIslandRouter.post('/sessions', postSession);
fractionIslandRouter.post('/sessions/:sessionId/attempts', postAttempt);
