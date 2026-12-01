import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import { postAttempt, postSession } from './fraction-island.controller.js';
export const fractionIslandRouter = Router({ mergeParams: true });
fractionIslandRouter.use(requireUser);
fractionIslandRouter.post('/sessions', postSession);
fractionIslandRouter.post('/sessions/:sessionId/attempts', postAttempt);
