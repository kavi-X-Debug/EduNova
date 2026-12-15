import * as repo from './revision.repository.js';

export async function getRevisionQueue(studentId) {
  const rows = await repo.listRevisionItems(studentId,new Date(0).toISOString());
  return rows.map((row)=>({ id:row.id,conceptId:row.fraction_questions?.concept_id,dueAt:row.due_at,intervalDays:row.interval_days }));
}

export async function recordReview(studentId,itemId,quality) {
  const row=await repo.recordReview(studentId,itemId,quality);
  return { id:row.revision_item_id,conceptId:row.concept_id,dueAt:row.next_due_at,intervalDays:row.interval_days };
}
