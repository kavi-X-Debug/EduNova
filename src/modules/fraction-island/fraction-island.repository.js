import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';

function unwrap(result) {
  if (result.error) throw new HttpError(500, 'DATABASE_ERROR', 'Could not complete the request.');
  return result.data;
}
export async function findApprovedQuestion(locale, level) {
  const { data, error } = await supabaseAdmin.from('fraction_questions').select('id, concept_id, prompt_key, numerator, denominator, options, answer_numerator, answer_denominator, version').eq('locale', locale).eq('level', level).eq('status', 'approved').eq('is_active', true).limit(20);
  const rows = unwrap({ data, error });
  return rows.length ? rows[Math.floor(Math.random() * rows.length)] : null;
}
export async function createSession(studentId, question, locale, level) {
  const { data, error } = await supabaseAdmin.from('fraction_sessions').insert({ student_id: studentId, question_id: question.id, locale, level, question_version: question.version }).select('id').single();
  return unwrap({ data, error });
}
export async function findOwnedSession(sessionId, studentId) {
  const { data, error } = await supabaseAdmin.from('fraction_sessions').select('id, student_id, question_id, question_version, locale, level').eq('id', sessionId).eq('student_id', studentId).maybeSingle();
  return unwrap({ data, error });
}
export async function findQuestion(questionId, version) {
  const { data, error } = await supabaseAdmin.from('fraction_questions').select('id, concept_id, prompt_key, numerator, denominator, options, answer_numerator, answer_denominator, version').eq('id', questionId).eq('version', version).maybeSingle();
  return unwrap({ data, error });
}
export async function getAttempt(sessionId, attemptId) {
  const { data, error } = await supabaseAdmin.from('fraction_attempts').select('id, correctness, feedback_key, recommendation, recall_due_at').eq('session_id', sessionId).eq('idempotency_key', attemptId).maybeSingle();
  return unwrap({ data, error });
}
export async function saveAttempt(payload) {
  const { data, error } = await supabaseAdmin.from('fraction_attempts').insert(payload).select('id, correctness, feedback_key, recommendation, recall_due_at').single();
  return unwrap({ data, error });
}
