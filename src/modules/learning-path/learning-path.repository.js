import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';

function unwrap({ data, error }) {
  if (error) throw new HttpError(500, 'DATABASE_ERROR', 'Could not complete the request.');
  return data;
}

export async function listCompletedSteps(studentId) {
  return unwrap(await supabaseAdmin.from('learning_path_completions')
    .select('step_id,concept_id,kind,completed_at').eq('student_id', studentId));
}

export async function completeStep(payload) {
  return unwrap(await supabaseAdmin.rpc('complete_learning_path_step', payload))?.[0] ?? null;
}
