import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import { fractionQuestionSchema, listQuestionsSchema, questionVersionSchema, reviewNoteSchema, learningResourceSchema, resourceIdSchema, listResourcesSchema } from './content.schemas.js';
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
contentRouter.get('/learning-resources', async (req, res, next) => {
  try { res.json(await service.listResources(req.user.id, listResourcesSchema.parse(req.query))); } catch (e) { next(e); }
});
contentRouter.post('/learning-resources', async (req, res, next) => {
  try { res.status(201).json(await service.createResourceDraft(req.user.id, learningResourceSchema.parse(req.body))); } catch (e) { next(e); }
});
contentRouter.put('/learning-resources/:resourceId', async (req, res, next) => {
  try { const { resourceId } = resourceIdSchema.parse(req.params); res.json(await service.updateResourceDraft(req.user.id, resourceId, learningResourceSchema.parse(req.body))); } catch (e) { next(e); }
});
contentRouter.post('/learning-resources/:resourceId/submit', async (req, res, next) => {
  try { const { resourceId } = resourceIdSchema.parse(req.params); res.json(await service.submitResource(req.user.id, resourceId)); } catch (e) { next(e); }
});
contentRouter.post('/learning-resources/:resourceId/approve', async (req, res, next) => {
  try { const { resourceId } = resourceIdSchema.parse(req.params); res.json(await service.approveResource(req.user.id, resourceId)); } catch (e) { next(e); }
});
contentRouter.post('/learning-resources/:resourceId/request-changes', async (req, res, next) => {
  try { const { resourceId } = resourceIdSchema.parse(req.params); const { note } = reviewNoteSchema.parse(req.body); res.json(await service.requestResourceChanges(req.user.id, resourceId, note)); } catch (e) { next(e); }
});
