import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import { fractionQuestionSchema, listQuestionsSchema, questionVersionSchema, reviewNoteSchema } from './content.schemas.js';
import * as service from './content.service.js';
export const contentRouter = Router();
contentRouter.use(requireUser);
contentRouter.get('/fraction-island/questions', async (req, res, next) => {
  try { const filters = listQuestionsSchema.parse(req.query); res.json(await service.listQuestions(req.user.id, filters)); } catch (e) { next(e); }
});
contentRouter.post('/fraction-island/questions', async (req, res, next) => {
  try { const content = fractionQuestionSchema.parse(req.body); res.status(201).json(await service.createDraft(req.user.id, content)); } catch (e) { next(e); }
});
contentRouter.post('/fraction-island/questions/:questionId/versions', async (req, res, next) => {
  try { const { questionId } = questionVersionSchema.pick({ questionId: true }).parse(req.params); const content = fractionQuestionSchema.parse(req.body); res.status(201).json(await service.createDraft(req.user.id, content, questionId)); } catch (e) { next(e); }
});
contentRouter.post('/fraction-island/questions/:questionId/versions/:version/submit', async (req, res, next) => {
  try { const { questionId, version } = questionVersionSchema.parse(req.params); res.json(await service.submitForReview(req.user.id, questionId, version)); } catch (e) { next(e); }
});
contentRouter.post('/fraction-island/questions/:questionId/versions/:version/approve', async (req, res, next) => {
  try { const { questionId, version } = questionVersionSchema.parse(req.params); res.json(await service.approve(req.user.id, questionId, version)); } catch (e) { next(e); }
});
contentRouter.post('/fraction-island/questions/:questionId/versions/:version/request-changes', async (req, res, next) => {
  try { const { questionId, version } = questionVersionSchema.parse(req.params); const { note } = reviewNoteSchema.parse(req.body); res.json(await service.requestChanges(req.user.id, questionId, version, note)); } catch (e) { next(e); }
});
