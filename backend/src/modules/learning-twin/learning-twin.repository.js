import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';

function unwrap({ data, error }) {
  if (error) throw new HttpError(500, 'DATABASE_ERROR', 'Could not complete the request.');
  return data;
}

export async function getEvidence(studentId) {
  const [attempts, completions] = await Promise.all([
    supabaseAdmin.from('fraction_attempts').select('question_id,question_version,correctness,answered_at,fraction_questions(concept_id)').eq('student_id', studentId),
    supabaseAdmin.from('learning_path_completions').select('concept_id,completed_at').eq('student_id', studentId),
  ]);
  return { attempts: unwrap(attempts), completions: unwrap(completions) };
}
