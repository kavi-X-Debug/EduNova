import * as repo from './content.repository.js';
import { HttpError } from '../../shared/errors/http-error.js';
function requirePermission(permissions, key) {
  if (!permissions?.[key]) throw new HttpError(403, 'FORBIDDEN', 'You are not authorized for this content action.');
}
function present(row) {
  return { id: row.id, version: row.version, conceptId: row.concept_id, locale: row.locale, level: row.level, promptKey: row.prompt_key, display: { numerator: row.numerator, denominator: row.denominator }, options: row.options, answer: { numerator: row.answer_numerator, denominator: row.answer_denominator }, status: row.status, active: row.is_active, createdBy: row.created_by, reviewedBy: row.reviewed_by, reviewedAt: row.reviewed_at, createdAt: row.created_at };
}
export async function createDraft(authorId, content, questionId = null) {
  requirePermission(await repo.getPermissions(authorId), 'can_author');
  const result = await repo.createDraft(authorId, questionId, content);
  if (!result) throw new HttpError(409, 'DRAFT_NOT_CREATED', 'Could not create a draft version.');
  return { questionId: result.question_id, version: result.question_version, status: result.question_status };
}
export async function submitForReview(authorId, questionId, version) {
  requirePermission(await repo.getPermissions(authorId), 'can_author');
  await repo.submitForReview(authorId, questionId, version);
  return { questionId, version, status: 'in_review' };
}
export async function approve(reviewerId, questionId, version) {
  requirePermission(await repo.getPermissions(reviewerId), 'can_review');
  const result = await repo.approve(reviewerId, questionId, version);
  if (!result) throw new HttpError(409, 'APPROVAL_FAILED', 'Could not approve this content version.');
  return { questionId: result.question_id, version: result.question_version, status: 'approved', reviewedAt: result.reviewed_at };
}
export async function requestChanges(reviewerId, questionId, version, note) {
  requirePermission(await repo.getPermissions(reviewerId), 'can_review');
  await repo.requestChanges(reviewerId, questionId, version, note);
  return { questionId, version, status: 'draft', reviewAction: 'changes_requested' };
}
export async function listQuestions(userId, filters) {
  const permissions = await repo.getPermissions(userId);
  if (!permissions?.can_author && !permissions?.can_review) throw new HttpError(403, 'FORBIDDEN', 'Content reviewer access is required.');
  const rows = await repo.listQuestions(filters);
  const events = await Promise.all(rows.map((row) => repo.listReviewEvents(row.id, row.version)));
  return { items: rows.map((row, index) => ({ ...present(row), reviewHistory: events[index] })) };
}
export async function createResourceDraft(authorId, content) {
  requirePermission(await repo.getPermissions(authorId), 'can_author');
  const result = await repo.createResourceDraft(authorId, content);
  if (!result) throw new HttpError(409, 'DRAFT_NOT_CREATED', 'Could not create a learning resource draft.');
  return { resourceId: result.resource_id, status: result.resource_status };
}
export async function submitResource(authorId, resourceId) {
  requirePermission(await repo.getPermissions(authorId), 'can_author');
  await repo.submitResource(authorId, resourceId);
  return { resourceId, status: 'in_review' };
}
export async function updateResourceDraft(authorId, resourceId, content) {
  requirePermission(await repo.getPermissions(authorId), 'can_author');
  const updatedId = await repo.updateResourceDraft(authorId, resourceId, content);
  if (!updatedId) throw new HttpError(409, 'DRAFT_NOT_UPDATED', 'Could not update this learning resource draft.');
  return { resourceId: updatedId, status: 'draft' };
}
export async function approveResource(reviewerId, resourceId) {
  requirePermission(await repo.getPermissions(reviewerId), 'can_review');
  const result = await repo.approveResource(reviewerId, resourceId);
  if (!result) throw new HttpError(409, 'APPROVAL_FAILED', 'Could not approve this learning resource.');
  return { resourceId, status: 'approved', reviewedAt: result.reviewed_at };
}
export async function requestResourceChanges(reviewerId, resourceId, note) {
  requirePermission(await repo.getPermissions(reviewerId), 'can_review');
  await repo.requestResourceChanges(reviewerId, resourceId, note);
  return { resourceId, status: 'draft', reviewAction: 'changes_requested' };
}
export async function listResources(userId, filters) {
  const permissions = await repo.getPermissions(userId);
  if (!permissions?.can_author && !permissions?.can_review) throw new HttpError(403, 'FORBIDDEN', 'Content reviewer access is required.');
  const rows = await repo.listResources(filters);
  const events = await Promise.all(rows.map((row) => repo.listResourceReviewEvents(row.id)));
  return { items: rows.map((row,index) => ({ id:row.id,conceptId:row.concept_id,locale:row.locale,title:row.title,body:row.body,status:row.status,active:row.is_active,createdBy:row.created_by,reviewedBy:row.reviewed_by,reviewedAt:row.reviewed_at,createdAt:row.created_at,reviewHistory:events[index] })) };
}
