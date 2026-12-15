import * as repo from './fraction-island.repository.js';
import { fractionMatches, recommend } from './scoring.js';
import { HttpError } from '../../shared/errors/http-error.js';

export async function startSession(studentId, { locale, level }) {
  const question = await repo.findApprovedQuestion(locale, level);
  if (!question) throw new HttpError(409, 'CONTENT_UNAVAILABLE', 'No reviewed challenge is available for this locale and level yet.');
  const session = await repo.createSession(studentId, question, locale, level);
  return { sessionId: session.id, challenge: { id: question.id, conceptId: question.concept_id, promptKey: question.prompt_key, display: { numerator: question.numerator, denominator: question.denominator }, options: question.options }, recommendation: { action: 'begin_diagnostic', reason: 'new_session' } };
}
export async function submitAttempt(studentId, sessionId, idempotencyKey, input) {
  if (idempotencyKey !== input.attemptId) throw new HttpError(400, 'IDEMPOTENCY_KEY_MISMATCH', 'Idempotency-Key must match attemptId.');
  const session = await repo.findOwnedSession(sessionId, studentId);
  if (!session) throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session was not found for this student.');
  if (session.question_id !== input.challengeId) throw new HttpError(400, 'CHALLENGE_MISMATCH', 'Challenge does not belong to this session.');
  const question = await repo.findQuestion(session.question_id, session.question_version);
  if (!question) throw new HttpError(409, 'CONTENT_VERSION_MISSING', 'The reviewed challenge version is unavailable.');
  const correct = fractionMatches(input.response, { numerator: question.answer_numerator, denominator: question.answer_denominator });
  const recommendation = recommend(correct, input.phase, input.supportAction);
  const result = await repo.submitAttemptAtomic({
    p_student_id: studentId, p_session_id: sessionId, p_attempt_id: input.attemptId,
    p_question_id: question.id, p_question_version: question.version, p_phase: input.phase,
    p_response: input.response, p_support_action: input.supportAction ?? null,
    p_answered_at: input.answeredAt ?? new Date().toISOString(), p_correct: correct,
    p_feedback_key: correct ? 'games.maths.fractionIsland.correct' : 'games.maths.fractionIsland.tryAgain',
    p_recommendation: recommendation
  });
  if (!result) throw new HttpError(409, 'ATTEMPT_REJECTED', 'The attempt could not be accepted for this session.');
  return { attemptId: input.attemptId, correctness: result.correctness, feedbackKey: result.feedback_key, recommendation: result.recommendation, nextChallenge: null, recallDueAt: result.recall_due_at };
}
export async function listRecallDue(studentId) {
  const due = await repo.findDueRecalls(studentId, new Date().toISOString());
  return { items: due.map(({ schedule, question }) => ({ recallId: schedule.id, sessionId: schedule.source_session_id, dueAt: schedule.due_at, challenge: { id: question.id, conceptId: question.concept_id, promptKey: question.prompt_key, display: { numerator: question.numerator, denominator: question.denominator }, options: question.options } })) };
}
