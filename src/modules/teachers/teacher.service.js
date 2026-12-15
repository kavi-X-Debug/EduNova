import * as repo from './teacher.repository.js';
import { HttpError } from '../../shared/errors/http-error.js';
export async function studentEvidence(teacherId, studentId) {
  if (!(await repo.teacherHasStudent(teacherId,studentId))) throw new HttpError(404,'STUDENT_NOT_ASSIGNED','Student was not found for this teacher.');
  const [attempts,recalls,recommendations] = await Promise.all([repo.getStudentAttempts(studentId),repo.getStudentRecalls(studentId),repo.getStudentRecommendations(studentId)]);
  const questions = await repo.getStudentQuestions([...new Set(attempts.map((attempt)=>attempt.question_id))]);
  const questionByVersion = new Map(questions.map((question)=>[`${question.id}:${question.version}`,question]));
  const recallByVersion = new Map();
  for (const recall of recalls) {
    const key=`${recall.question_id}:${recall.question_version}`;
    if (!recallByVersion.has(key)) recallByVersion.set(key,[]);
    recallByVersion.get(key).push(recall);
  }
  const recommendationByAttempt = new Map(recommendations.map((recommendation)=>[recommendation.evidence?.attemptId,recommendation]));
  const concepts = new Map();
  for (const attempt of attempts) {
    const question=questionByVersion.get(`${attempt.question_id}:${attempt.question_version}`);
    if (!question) continue;
    const key=question.concept_id;
    if (!concepts.has(key)) concepts.set(key,{conceptId:key,attempts:[],summary:{attemptCount:0,correctCount:0,lastAttemptAt:null}});
    const concept=concepts.get(key);
    const recommendation=recommendationByAttempt.get(attempt.idempotency_key);
    const history=recommendation ? await repo.getOverrideHistory(recommendation.id) : [];
    const latest=history.at(-1);
    const reverted=latest?.decision?.action==='__system__';
    const recallItems=recallByVersion.get(`${attempt.question_id}:${attempt.question_version}`) ?? [];
    const recall=recallItems[0];
    concept.attempts.push({
      attemptId:attempt.idempotency_key, phase:attempt.phase, correctness:attempt.correctness,
      supportAction:attempt.support_action, answeredAt:attempt.answered_at,
      recommendation:recommendation ? { id:recommendation.id, action:recommendation.action, reason:recommendation.reason, effectiveAction:latest ? (reverted ? recommendation.action : latest.decision.action) : recommendation.action, overrideHistory:history.map((event)=>({action:event.decision.action,reasonCode:event.decision.reasonCode,teacherId:event.teacher_id,createdAt:event.created_at})) } : null,
      recall:recall ? { dueAt:recall.due_at, status:recall.completed_at ? 'completed' : new Date(recall.due_at)<=new Date() ? 'due' : 'scheduled' } : null
    });
    concept.summary.attemptCount++;
    if (attempt.correctness) concept.summary.correctCount++;
    if (!concept.summary.lastAttemptAt || attempt.answered_at>concept.summary.lastAttemptAt) concept.summary.lastAttemptAt=attempt.answered_at;
  }
  return { concepts:[...concepts.values()] };
}
export async function overrideRecommendation(teacherId,studentId,recommendationId,{action,reasonCode}) {
  if (!(await repo.teacherHasStudent(teacherId,studentId))) throw new HttpError(404,'STUDENT_NOT_ASSIGNED','Student was not found for this teacher.');
  const result=await repo.createOverride(teacherId,studentId,recommendationId,action,reasonCode);
  if (!result) throw new HttpError(404,'RECOMMENDATION_NOT_FOUND','Recommendation was not found for this student.');
  return { overrideId:result.override_id,recommendationId:result.recommendation_id,action:result.action,reasonCode:result.reason_code,createdAt:result.created_at };
}
export async function revertRecommendation(teacherId,studentId,recommendationId,reasonCode) {
  if (!(await repo.teacherHasStudent(teacherId,studentId))) throw new HttpError(404,'STUDENT_NOT_ASSIGNED','Student was not found for this teacher.');
  const result=await repo.revertOverride(teacherId,studentId,recommendationId,reasonCode);
  if (!result) throw new HttpError(404,'RECOMMENDATION_NOT_FOUND','Recommendation was not found for this student.');
  return { overrideId:result.override_id,recommendationId:result.recommendation_id,effectiveAction:result.restored_action,createdAt:result.created_at };
}
