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
  const old = await repo.getAttempt(sessionId, input.attemptId);
  if (old) return { attemptId: input.attemptId, correctness: old.correctness, feedbackKey: old.feedback_key, recommendation: old.recommendation, nextChallenge: null, recallDueAt: old.recall_due_at };
  const question = await repo.findQuestion(session.question_id, session.question_version);
  if (!question) throw new HttpError(409, 'CONTENT_VERSION_MISSING', 'The reviewed challenge version is unavailable.');
  const correct = fractionMatches(input.response, { numerator: question.answer_numerator, denominator: question.answer_denominator });
  const recommendation = recommend(correct, input.phase);
  const result = await repo.saveAttempt({ idempotency_key: input.attemptId, session_id: sessionId, student_id: studentId, question_id: question.id, question_version: question.version, phase: input.phase, response: input.response, support_action: input.supportAction ?? null, answered_at: input.answeredAt ?? new Date().toISOString(), correctness: correct, feedback_key: correct ? 'games.maths.fractionIsland.correct' : 'games.maths.fractionIsland.tryAgain', recommendation });
  return { attemptId: input.attemptId, correctness: result.correctness, feedbackKey: result.feedback_key, recommendation: result.recommendation, nextChallenge: null, recallDueAt: result.recall_due_at };
}
