import { startSessionSchema, attemptSchema } from './fraction-island.schemas.js';
import * as service from './fraction-island.service.js';
import { HttpError } from '../../shared/errors/http-error.js';
export async function postSession(req, res, next) {
  try {
    if (req.params.studentId !== req.user.id) throw new HttpError(403, 'FORBIDDEN', 'Students may only start their own sessions.');
    const input = startSessionSchema.parse(req.body);
    res.status(201).json(await service.startSession(req.user.id, input));
  } catch (e) { next(e); }
}
export async function postAttempt(req, res, next) {
  try {
    const input = attemptSchema.parse(req.body);
    const key = req.get('Idempotency-Key');
    res.json(await service.submitAttempt(req.user.id, req.params.sessionId, key, input));
  } catch (e) { next(e); }
}
export async function getRecallDue(req, res, next) {
  try {
    if (req.params.studentId !== req.user.id) throw new HttpError(403, 'FORBIDDEN', 'Students may only view their own recall schedule.');
    res.json(await service.listRecallDue(req.user.id));
  } catch (e) { next(e); }
}
