import curriculum from './grade6-curriculum.json' with { type: 'json' };
import * as repo from './learning-path.repository.js';
import { HttpError } from '../../shared/errors/http-error.js';

const SUBJECT_ORDER = ['maths', 'science', 'sinhala', 'english', 'ict'];
const allSteps = SUBJECT_ORDER.flatMap((subject) => curriculum
  .filter((concept) => concept.subject === subject)
  .flatMap((concept) => concept.steps.map((step, index) => ({
    id: `step-${concept.id}-${index + 1}`,
    conceptId: concept.id,
    subject: concept.subject,
    term: concept.term,
    unit: concept.unit,
    kind: step.kind,
    estimatedMinutes: step.estimatedMinutes,
  }))));

function getStatuses(completedRows) {
  const completed = new Set(completedRows.map((row) => row.step_id));
  const nextSubjects = new Set();
  return allSteps.map((step) => {
    let status = 'locked';
    if (completed.has(step.id)) status = 'done';
    else if (!nextSubjects.has(step.subject)) {
      status = 'next';
      nextSubjects.add(step.subject);
    }
    return { id: step.id, conceptId: step.conceptId, kind: step.kind, status, estimatedMinutes: step.estimatedMinutes };
  });
}

export async function getLearningPath(studentId) {
  const completedRows = await repo.listCompletedSteps(studentId);
  return getStatuses(completedRows);
}

export async function completeLearningPathStep(studentId, stepId) {
  const index = allSteps.findIndex((step) => step.id === stepId);
  if (index < 0) throw new HttpError(404, 'STEP_NOT_FOUND', 'Learning path step was not found.');
  const step = allSteps[index];
  const sameSubject = allSteps.filter((candidate) => candidate.subject === step.subject);
  const subjectIndex = sameSubject.findIndex((candidate) => candidate.id === step.id);
  const prior = sameSubject.slice(0, subjectIndex);
  const completedRows = await repo.listCompletedSteps(studentId);
  const completed = new Set(completedRows.map((row) => row.step_id));
  if (completed.has(stepId)) return getStatuses(completedRows).find((item) => item.id === stepId);
  const firstPending = sameSubject.find((candidate) => !completed.has(candidate.id));
  if (firstPending?.id !== stepId) throw new HttpError(409, 'STEP_LOCKED', 'Complete the earlier steps in this subject first.');

  const conceptSteps = allSteps.filter((candidate) => candidate.conceptId === step.conceptId);
  const unitConcepts = curriculum.filter((concept) => concept.subject === step.subject && concept.unit === step.unit);
  const termConcepts = curriculum.filter((concept) => concept.subject === step.subject && concept.term === step.term);
  const unitComplete = unitConcepts.every((concept) => allSteps.filter((candidate) => candidate.conceptId === concept.id).every((candidate) => completed.has(candidate.id) || candidate.id === stepId));
  const termComplete = termConcepts.every((concept) => allSteps.filter((candidate) => candidate.conceptId === concept.id).every((candidate) => completed.has(candidate.id) || candidate.id === stepId));
  const row = await repo.completeStep({
    p_student_id: studentId,
    p_step_id: step.id,
    p_concept_id: step.conceptId,
    p_kind: step.kind,
    p_previous_step_ids: prior.map((candidate) => candidate.id),
    p_unit_complete: unitComplete,
    p_term_complete: termComplete,
  });
  if (!row) throw new HttpError(409, 'STEP_NOT_COMPLETED', 'The learning path step could not be completed.');
  return { id: step.id, conceptId: step.conceptId, kind: step.kind, status: 'done', estimatedMinutes: step.estimatedMinutes };
}

export { curriculum };
