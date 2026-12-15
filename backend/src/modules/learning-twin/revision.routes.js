import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../../middleware/require-user.js';
import { HttpError } from '../../shared/errors/http-error.js';
import { getRevisionQueue,recordReview } from './revision.service.js';

export const revisionRouter=Router({mergeParams:true});
revisionRouter.use(requireUser);
revisionRouter.use((req,_res,next)=>req.params.studentId===req.user.id?next():next(new HttpError(403,'FORBIDDEN','Students may only access their own revision queue.')));
revisionRouter.get('/',async(req,res,next)=>{try{res.json(await getRevisionQueue(req.user.id));}catch(error){next(error);}});
revisionRouter.post('/:revisionItemId/review',async(req,res,next)=>{try{
  const {revisionItemId}=z.object({revisionItemId:z.string().uuid()}).parse(req.params);
  const {quality}=z.object({quality:z.number().int().min(0).max(5)}).parse(req.body);
  res.json(await recordReview(req.user.id,revisionItemId,quality));
}catch(error){next(error);}});
