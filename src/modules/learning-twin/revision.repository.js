import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';

function unwrap({ data,error }) { if(error) throw new HttpError(error.code==='P0002'?404:500,error.code==='P0002'?'REVISION_NOT_FOUND':'DATABASE_ERROR',error.code==='P0002'?'Revision item was not found.':'Could not complete the request.'); return data; }

export async function listRevisionItems(studentId, now) {
  const result = await supabaseAdmin.from('recall_schedules')
    .select('id,due_at,interval_days,question_id,question_version,fraction_questions(concept_id)')
    .eq('student_id',studentId).is('completed_at',null).gte('due_at',now)
    .order('due_at',{ascending:true}).limit(100);
  return unwrap(result);
}

export async function recordReview(studentId, itemId, quality) {
  return unwrap(await supabaseAdmin.rpc('record_recall_review',{p_student_id:studentId,p_recall_id:itemId,p_quality:quality}))?.[0] ?? null;
}
