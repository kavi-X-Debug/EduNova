import { recommendationParamsSchema, overrideSchema, revertOverrideSchema, teacherRouteParamsSchema } from './teacher.schemas.js';
import * as service from './teacher.service.js';
import { HttpError } from '../../shared/errors/http-error.js';
function verifyTeacher(req,teacherId){if(req.user.id!==teacherId) throw new HttpError(403,'FORBIDDEN','Teachers may only act as their authenticated account.');}
export async function getEvidence(req,res,next){try{const {teacherId,studentId}=teacherRouteParamsSchema.parse(req.params);verifyTeacher(req,teacherId);res.json(await service.studentEvidence(teacherId,studentId));}catch(e){next(e);}}
export async function postOverride(req,res,next){try{const params=recommendationParamsSchema.parse(req.params);verifyTeacher(req,params.teacherId);const body=overrideSchema.parse(req.body);res.status(201).json(await service.overrideRecommendation(params.teacherId,params.studentId,params.recommendationId,body));}catch(e){next(e);}}
export async function postRevertOverride(req,res,next){try{const params=recommendationParamsSchema.parse(req.params);verifyTeacher(req,params.teacherId);const {reasonCode}=revertOverrideSchema.parse(req.body ?? {});res.json(await service.revertRecommendation(params.teacherId,params.studentId,params.recommendationId,reasonCode));}catch(e){next(e);}}
