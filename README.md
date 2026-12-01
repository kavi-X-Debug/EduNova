# EduNova backend

Node.js + Express API backed by Supabase/Postgres. Start with `npm install`, copy `.env.example` to `.env`, configure Supabase, then run `npm run dev`.

The first vertical slice is Fraction Island session creation, attempt submission, and due-recall retrieval. It requires approved question content; no sample answer keys are bundled. Apply migrations in order from `supabase/migrations/` before starting the API. The service-role key is server-only.

Routes:
- `POST /api/students/:studentId/fraction-island/sessions`
- `POST /api/students/:studentId/fraction-island/sessions/:sessionId/attempts` (send `Idempotency-Key` matching body `attemptId`)
- `GET /api/students/:studentId/fraction-island/recall-due`

Attempt persistence, one-day recall scheduling, and recommendation evidence are handled together by a Postgres RPC so retries are idempotent. Teacher review/override endpoints are not implemented yet. Learning Twin, learning path, and tutor folders are planned module boundaries only. Review and apply the SQL migrations to your Supabase project before connecting the frontend.
