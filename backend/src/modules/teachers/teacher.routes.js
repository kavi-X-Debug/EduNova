import { Router } from 'express';
import { requireUser } from '../../middleware/require-user.js';
import { getEvidence, postOverride, postRevertOverride } from './teacher.controller.js';
export const teacherRouter=Router({mergeParams:true});
teacherRouter.use(requireUser);
teacherRouter.get('/:teacherId/students/:studentId/fraction-island/evidence',getEvidence);
teacherRouter.post('/:teacherId/students/:studentId/fraction-island/recommendations/:recommendationId/override',postOverride);
teacherRouter.post('/:teacherId/students/:studentId/fraction-island/recommendations/:recommendationId/override/revert',postRevertOverride);
