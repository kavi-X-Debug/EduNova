import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';
function unwrap({ data, error }) {
  if (error) {
    if (error.code === '42501') throw new HttpError(403, 'FORBIDDEN', 'You are not authorized for this content action.');
    if (error.code === 'P0002') throw new HttpError(404, 'QUESTION_NOT_FOUND', 'Question was not found.');
    throw new HttpError(500, 'DATABASE_ERROR', 'Could not complete the content request.');
  }
  return data;
}
export async function getPermissions(userId) {
  const result = await supabaseAdmin.from('content_reviewers').select('can_author, can_review').eq('user_id', userId).maybeSingle();
  return unwrap(result);
}
export async function createDraft(authorId, questionId, content) {
  const result = await supabaseAdmin.rpc('create_fraction_question_draft', { p_author_id: authorId, p_question_id: questionId, p_content: content });
  return unwrap(result)?.[0] ?? null;
}
export async function submitForReview(authorId, questionId, version) {
  return unwrap(await supabaseAdmin.rpc('submit_fraction_question_for_review', { p_author_id: authorId, p_question_id: questionId, p_question_version: version }));
}
export async function approve(reviewerId, questionId, version) {
  const result = await supabaseAdmin.rpc('approve_fraction_question_revision', { p_reviewer_id: reviewerId, p_question_id: questionId, p_question_version: version });
  return unwrap(result)?.[0] ?? null;
}
export async function requestChanges(reviewerId, questionId, version, note) {
  return unwrap(await supabaseAdmin.rpc('request_fraction_question_changes', { p_reviewer_id: reviewerId, p_question_id: questionId, p_question_version: version, p_note: note }));
}
export async function listQuestions(filters) {
  let query = supabaseAdmin.from('fraction_questions').select('id,version,concept_id,locale,level,prompt_key,numerator,denominator,options,answer_numerator,answer_denominator,status,is_active,created_by,reviewed_by,reviewed_at,created_at').order('created_at', { ascending: false }).limit(100);
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.locale) query = query.eq('locale', filters.locale);
  if (filters.level) query = query.eq('level', filters.level);
  return unwrap(await query);
}
export async function listReviewEvents(questionId, version) {
  return unwrap(await supabaseAdmin.from('content_review_events').select('actor_id,action,note,created_at').eq('question_id', questionId).eq('question_version', version).order('created_at'));
}
export async function createResourceDraft(authorId, content) {
  return unwrap(await supabaseAdmin.rpc('create_learning_resource_draft', { p_author_id: authorId, p_content: content }))?.[0] ?? null;
}
export async function submitResource(authorId, resourceId) {
  return unwrap(await supabaseAdmin.rpc('submit_learning_resource_for_review', { p_author_id: authorId, p_resource_id: resourceId }));
}
export async function updateResourceDraft(authorId, resourceId, content) {
  return unwrap(await supabaseAdmin.rpc('update_learning_resource_draft', { p_author_id:authorId,p_resource_id:resourceId,p_content:content }));
}
export async function approveResource(reviewerId, resourceId) {
  return unwrap(await supabaseAdmin.rpc('approve_learning_resource', { p_reviewer_id: reviewerId, p_resource_id: resourceId }))?.[0] ?? null;
}
export async function requestResourceChanges(reviewerId, resourceId, note) {
  return unwrap(await supabaseAdmin.rpc('request_learning_resource_changes', { p_reviewer_id: reviewerId, p_resource_id: resourceId, p_note: note }));
}
export async function listResources(filters) {
  let query = supabaseAdmin.from('learning_resources').select('id,locale,concept_id,title,body,status,is_active,created_by,reviewed_by,reviewed_at,created_at').order('created_at', { ascending: false }).limit(100);
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.locale) query = query.eq('locale', filters.locale);
  if (filters.conceptId) query = query.eq('concept_id', filters.conceptId);
  return unwrap(await query);
}
export async function listResourceReviewEvents(resourceId) {
  return unwrap(await supabaseAdmin.from('learning_resource_review_events').select('actor_id,action,note,created_at').eq('resource_id', resourceId).order('created_at'));
}
