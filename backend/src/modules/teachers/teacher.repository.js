import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';
function unwrap({ data, error }) {
  if (error) {
    if (error.code === '42501') throw new HttpError(403, 'FORBIDDEN', 'You are not authorized to access this student or recommendation.');
    if (error.code === 'P0002') throw new HttpError(404, 'NOT_FOUND', 'Student or recommendation was not found.');
    if (error.code === '22023') throw new HttpError(409, 'INVALID_OVERRIDE', error.message);
    throw new HttpError(500, 'DATABASE_ERROR', 'Could not complete the teacher request.');
  }
  return data;
}
export async function teacherHasStudent(teacherId, studentId) {
  const teachers = unwrap(await supabaseAdmin.from('class_memberships').select('class_id').eq('user_id',teacherId).eq('role','teacher'));
  const classIds = [...new Set(teachers.map((row) => row.class_id))];
  if (!classIds.length) return false;
  const students = unwrap(await supabaseAdmin.from('class_memberships').select('class_id').eq('user_id',studentId).eq('role','student').in('class_id',classIds));
  return students.length > 0;
}
export async function getStudentAttempts(studentId) {
  return unwrap(await supabaseAdmin.from('fraction_attempts').select('id,idempotency_key,session_id,question_id,question_version,phase,response,support_action,answered_at,correctness,recommendation').eq('student_id',studentId).order('answered_at',{ascending:false}).limit(200));
}
export async function getStudentQuestions(questionIds) {
  if (!questionIds.length) return [];
  return unwrap(await supabaseAdmin.from('fraction_questions').select('id,version,concept_id,locale,level,prompt_key').in('id',questionIds));
}
export async function getStudentRecalls(studentId) {
  return unwrap(await supabaseAdmin.from('recall_schedules').select('id,question_id,question_version,due_at,completed_at').eq('student_id',studentId).order('due_at',{ascending:false}).limit(200));
}
export async function getStudentRecommendations(studentId) {
  return unwrap(await supabaseAdmin.from('recommendations').select('id,concept_id,action,reason,evidence,created_at').eq('student_id',studentId).order('created_at',{ascending:false}).limit(200));
}
export async function createOverride(teacherId, studentId, recommendationId, action, reasonCode) {
  const result = await supabaseAdmin.rpc('set_recommendation_override',{p_teacher_id:teacherId,p_student_id:studentId,p_recommendation_id:recommendationId,p_action:action,p_reason_code:reasonCode});
  return unwrap(result)?.[0] ?? null;
}
export async function revertOverride(teacherId, studentId, recommendationId, reasonCode) {
  const result = await supabaseAdmin.rpc('revert_recommendation_override',{p_teacher_id:teacherId,p_student_id:studentId,p_recommendation_id:recommendationId,p_reason_code:reasonCode});
  return unwrap(result)?.[0] ?? null;
}
export async function getOverrideHistory(recommendationId) {
  return unwrap(await supabaseAdmin.from('recommendation_overrides').select('id,teacher_id,reason,decision,created_at').eq('recommendation_id',recommendationId).order('created_at',{ascending:true}));
}
