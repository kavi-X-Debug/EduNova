# EduNova backend

Node.js + Express API backed by Supabase/Postgres. Start with `npm install`, copy `.env.example` to `.env`, configure Supabase, then run `npm run dev`.

The first vertical slice is Fraction Island session creation and attempt submission. It requires approved question content; no sample answer keys are bundled. Apply `supabase/migrations/202612010001_initial_schema.sql` before starting the API. The service-role key is server-only.

Planned modules: `content`, `fraction-island`, `learning-twin`, `learning-path`, `tutor`, and `teachers`. Teacher review/override and recall-due endpoints are schema/planning follow-ups, not implemented yet. Database writes in the first slice are not transactional; add an RPC transaction before production deployment.
