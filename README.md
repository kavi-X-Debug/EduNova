# EduNova backend

Node.js + Express API backed by Supabase/Postgres. Start with `npm install`, copy `.env.example` to `.env`, configure Supabase, then run `npm run dev`.

The first vertical slice is Fraction Island session creation, attempt submission, and due-recall retrieval. It requires approved question content; no sample answer keys are bundled. Apply migrations in order from `supabase/migrations/` before starting the API. The service-role key is server-only.

Routes:
- `POST /api/students/:studentId/fraction-island/sessions`
- `POST /api/students/:studentId/fraction-island/sessions/:sessionId/attempts` (send `Idempotency-Key` matching body `attemptId`)
- `GET /api/students/:studentId/fraction-island/recall-due`

Attempt persistence, one-day recall scheduling, and recommendation evidence are handled together by a Postgres RPC so retries are idempotent. Teacher review/override endpoints are not implemented yet. Learning Twin, learning path, and tutor folders are planned module boundaries only. Review and apply the SQL migrations to your Supabase project before connecting the frontend.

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

Use `npx supabase migration up` to apply new local migrations without resetting the database. The editor/reviewer workflow has been exercised locally with synthetic content and temporary accounts; all test accounts, questions, sessions, attempts, and recall rows were removed afterward. No educational content is pre-approved in the database.
