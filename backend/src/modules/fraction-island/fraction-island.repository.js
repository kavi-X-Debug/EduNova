import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';

function unwrap({ data, error }) {
  if (error) throw new HttpError(500, 'DATABASE_ERROR', 'Could not complete the request.');
  return data;
}
export async function findApprovedQuestion(locale, level) {
  const result = await supabaseAdmin.from('fraction_questions').select('id, concept_id, prompt_key, numerator, denominator, options, answer_numerator, answer_denominator, version').eq('locale', locale).eq('level', level).eq('status', 'approved').eq('is_active', true).limit(20);
  const rows = unwrap(result);
  return rows.length ? rows[Math.floor(Math.random() * rows.length)] : null;
}
export async function createSession(studentId, question, locale, level) {
  const result = await supabaseAdmin.from('fraction_sessions').insert({ student_id: studentId, question_id: question.id, locale, level, question_version: question.version }).select('id').single();
  return unwrap(result);
}
export async function findOwnedSession(sessionId, studentId) {
  const result = await supabaseAdmin.from('fraction_sessions').select('id, student_id, question_id, question_version, locale, level').eq('id', sessionId).eq('student_id', studentId).maybeSingle();
  return unwrap(result);
}
export async function findQuestion(questionId, version) {
  const result = await supabaseAdmin.from('fraction_questions').select('id, concept_id, prompt_key, numerator, denominator, options, answer_numerator, answer_denominator, version').eq('id', questionId).eq('version', version).maybeSingle();
  return unwrap(result);
}
export async function submitAttemptAtomic(payload) {
  const result = await supabaseAdmin.rpc('submit_fraction_attempt', payload);
  return unwrap(result)?.[0] ?? null;
}
export async function findDueRecalls(studentId, now) {
  const result = await supabaseAdmin.from('recall_schedules').select('id, question_id, question_version, due_at, source_session_id').eq('student_id', studentId).is('completed_at', null).lte('due_at', now).order('due_at', { ascending: true }).limit(20);
  const rows = unwrap(result);
  const due = [];
  for (const schedule of rows) {
    const question = await findQuestion(schedule.question_id, schedule.question_version);
    if (!question) continue;
    due.push({ schedule, question });
  }
  return due;
}
