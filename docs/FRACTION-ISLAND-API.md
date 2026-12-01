# Fraction Island frontend/backend contract

Status: proposed integration contract for the separate backend project. The current frontend still runs the challenge and scoring locally; these routes describe the production boundary and are not wired to an API yet.

## Student session

1. `POST /api/students/{studentId}/fraction-island/sessions`

   Request: `{ locale: "en" | "si" | "ta", level: 1 | 2 | 3 }`.

   Response: `{ sessionId, challenge: { id, conceptId: "m6-fractions", promptKey, display: { numerator, denominator }, options: string[] }, recommendation }`.

   The response must not include the answer key. The server selects reviewed question variants and retains the answer key for marking.

2. `POST /api/students/{studentId}/fraction-island/sessions/{sessionId}/attempts`

   Request: `{ attemptId, challengeId, phase: "diagnostic" | "guided" | "retry" | "recall", response, supportAction?: "visual" | "equal_parts", answeredAt }` with `Idempotency-Key: attemptId`.

   Response: `{ attemptId, correctness, feedbackKey, recommendation?, nextChallenge?, recallDueAt? }`. Marking and reward eligibility are server-owned. Replaying an `attemptId` returns the saved result and never creates a second attempt, reward, or badge.

3. A `recommendation` identifies a reviewed action such as `show_visual`, `review_equal_parts`, `guided_practice`, `fresh_retry`, or `scheduled_recall`, with a short rationale based on the student's recorded answers and hint use. The client renders approved localized copy and does not accept arbitrary model instructions as UI actions.

4. `GET /api/students/{studentId}/fraction-island/recall-due` returns due recall items; submitting one uses the same attempts endpoint with `phase: "recall"`. The server sets the next due date from its fixed scheduling rule.

## Teacher review

- `GET /api/teachers/{teacherId}/students/{studentId}/fraction-island/evidence` returns only that teacher's assigned student's concept-level attempts, hint/support actions, recommendation rationale, and recall status. It excludes model prompts, direct identifiers sent to a model, and other students' records.
- `POST /api/teachers/{teacherId}/students/{studentId}/fraction-island/recommendations/{recommendationId}/override` accepts `{ action, reasonCode }`; the server verifies teacher/class membership and records an audit event. The override is reversible and does not alter official grades or placement.

## Server requirements

- Verify student, teacher, and class authorization on every request (RLS or equivalent); frontend route guards are not authorization.
- Use reviewed, versioned question and explanation content tagged with concept and locale. If retrieval or a model is unavailable, return a reviewed fallback explanation and fixed-rule next step.
- Keep answer keys, scoring, retry-credit/reward decisions, and scheduling rules server-side. Never send child identifiers to the model. Demo records must be synthetic.
- Return stable ids, timestamps, localized feedback keys, and typed errors. The client can retry with the same `attemptId` after a save failure.
- Track an audit trail for teacher overrides. Teachers may inspect and override recommendations; educators retain authority over grades and placement.

## Frontend work when the backend is available

- Add typed methods to `StudentService` and call them from Fraction Island instead of relying on component state.
- Add the teacher evidence panel to the existing student detail route using `TeacherService`; show rationale and provide the override action.
- Replace the in-session recall demonstration with the due-recall queue and preserve a pending attempt for retry after network failure.
