import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import { curriculum } from './learning-path.service.js';

export const curriculumRouter = Router();
curriculumRouter.use(requireUser);
curriculumRouter.get('/concepts', (req, res) => {
  const subject = typeof req.query.subject === 'string' ? req.query.subject : undefined;
  const concepts = curriculum.filter((concept) => !subject || concept.subject === subject)
    .map(({ id, subject: conceptSubject, term, unit, textbookRef, prerequisiteIds }) => ({
      id: String(id), subject: conceptSubject, grade: 6, titleKey: `concept.${id}`,
      prerequisiteIds, term, unit, textbookRef,
    }));
  res.json(concepts);
});
