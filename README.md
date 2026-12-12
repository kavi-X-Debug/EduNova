# EduNova backend

Node.js + Express API backed by Supabase/Postgres. Start with `npm install`, copy `.env.example` to `.env`, configure Supabase, then run `npm run dev`.

The backend currently supports Fraction Island sessions, attempts and recall; reviewed content authoring; teacher evidence and recommendation oversight; student learning-path progress; Learning Twin mastery summaries; and a source-backed tutor response. Apply migrations in order from `supabase/migrations/` before starting the API. The service-role key is server-only.

Routes:
- `POST /api/students/:studentId/fraction-island/sessions`
- `POST /api/students/:studentId/fraction-island/sessions/:sessionId/attempts` (send `Idempotency-Key` matching body `attemptId`)
- `GET /api/students/:studentId/fraction-island/recall-due`

Attempt persistence, one-day recall scheduling, and recommendation evidence are handled together by a Postgres RPC so retries are idempotent. All student routes require a Supabase access token belonging to the `:studentId` in the route.

## Authentication profile lifecycle

Migration `202612110001_auth_profiles.sql` creates a `profiles` row after each Supabase Auth signup, using the optional `display_name` or `full_name` metadata. The local signup-to-profile flow was verified against Supabase; the temporary test user was deleted afterward.

## Fraction Island content review

The API keeps educational content under a two-person review workflow. A trusted project administrator grants author/reviewer access by inserting the user's existing profile ID into `public.content_reviewers`; there is no self-service role-grant endpoint. Authors create draft question versions and submit them. A different reviewer can approve a submitted version or request changes. Approval activates that version and retires the prior active version. Student endpoints only retrieve approved active challenges and never return answer-key fields.

Routes (all require a Supabase access token):
- `GET /api/content/fraction-island/questions?status=draft|in_review|approved|retired`
- `POST /api/content/fraction-island/questions`
- `POST /api/content/fraction-island/questions/:questionId/versions`
- `POST /api/content/fraction-island/questions/:questionId/versions/:version/submit`
- `POST /api/content/fraction-island/questions/:questionId/versions/:version/approve`
- `POST /api/content/fraction-island/questions/:questionId/versions/:version/request-changes` with `{ "note": "..." }`
- `GET /api/content/learning-resources?status=draft|in_review|approved|retired`
- `POST /api/content/learning-resources`
- `PUT /api/content/learning-resources/:resourceId` (author's returned draft)
- `POST /api/content/learning-resources/:resourceId/submit`
- `POST /api/content/learning-resources/:resourceId/approve`
- `POST /api/content/learning-resources/:resourceId/request-changes` with `{ "note": "..." }`

Use `npx supabase migration up` to apply new local migrations without resetting the database. The editor/reviewer workflow has been exercised locally with synthetic content and temporary accounts; all test accounts, questions, sessions, attempts, and recall rows were removed afterward. No educational content is pre-approved in the database.

## Teacher evidence and recommendation oversight

Teachers must authenticate as their own account and share a class with the student (`class_memberships` rows with roles `teacher` and `student`). The evidence endpoint returns concept-level attempt history, support actions, recommendation rationale and recall status. It omits direct student profile details.

- `GET /api/teachers/:teacherId/students/:studentId/fraction-island/evidence`
- `POST /api/teachers/:teacherId/students/:studentId/fraction-island/recommendations/:recommendationId/override` with `{ "action": "show_visual", "reasonCode": "student_response" }`
- `POST /api/teachers/:teacherId/students/:studentId/fraction-island/recommendations/:recommendationId/override/revert` with an optional reason code

Overrides are append-only audit events. Reverting restores the system recommendation without changing official grades or placement. Both the API and database functions verify the teacher/student class assignment.

## Learning path and Learning Twin

`src/modules/learning-path/grade6-curriculum.json` is a backend-owned snapshot of the frontend's 90 Grade 6 concepts and their steps. Steps unlock in subject order and are persisted per student. Completion and its private reward event are written atomically; retrying the same completion is safe.

- `GET /api/students/:studentId/learning-path`
- `POST /api/students/:studentId/learning-path/steps/:stepId/complete`
- `GET /api/students/:studentId/learning-twin/mastery`
- `GET /api/students/:studentId/revision-queue`
- `POST /api/students/:studentId/revision-queue/:revisionItemId/review` with `{ "quality": 0 }` through `{ "quality": 5 }`
- `GET /api/curriculum/concepts?subject=maths` (subject filter is optional)
- `GET /api/students/:studentId/profile`
- `PUT /api/students/:studentId/profile` with `{ "grade": 6, "subjects": ["maths"], "locale": "en" }`

Learning Twin values are derived from recorded Fraction Island attempts and completed path steps. They are practice-readiness indicators, not grades. Concepts without evidence are returned in the `building` band.

Revision items use the Fraction Island recall schedules. A recall quality below 3 schedules another review in one day; successful recall grows the interval, capped at 30 days. Each review is recorded for audit.

## Tutor

- `POST /api/students/:studentId/tutor/messages` with `{ "text": "...", "locale": "en|si|ta", "conceptId": "..." }`

The current tutor only serves approved `learning_resources` for the matching locale. It uses the supplied concept ID when available, or conservative keyword matching against reviewed titles and bodies. It does not call an LLM or invent an answer. Without a matching resource, it returns a localized explanation that reviewed material is not available yet and includes an EduNova study-support source. Tutor usage metadata is recorded without storing the student's prompt text. The localized fallback strings should be reviewed by native speakers before production use.
