# EduNova

EduNova is a learning platform for Grade 6 students in Sri Lanka, covering Mathematics, Science,
English, Sinhala and ICT. It pairs a game-based, source-backed learning experience for students
with oversight tools for teachers and admins, built on an official-curriculum-aligned content
pipeline (Educational Publications Department / NIE).

This repository is a monorepo with two independently run projects:

```
edunova/
├── backend/    Node.js + Express API, Supabase/Postgres
└── frontend/   React + TypeScript + Tailwind client ("EduNova Sahayaka")
```

## What's inside

### `backend/` — API and data layer
Node.js (Express 5) + Supabase/Postgres. Owns:
- **Fraction Island**: gameplay sessions, attempts, idempotent scoring, and spaced-recall scheduling.
- **Content review**: a two-person author/reviewer workflow for questions and learning resources;
  students only ever see approved, active content.
- **Teacher oversight**: concept-level evidence, recommendation rationale, and auditable overrides
  for a teacher's own students.
- **Learning path & Learning Twin**: per-student progress through the Grade 6 curriculum and
  practice-readiness indicators derived from recorded attempts (not grades).
- **Tutor**: answers sourced only from approved, localized learning resources — no free-form LLM
  generation, no invented answers.

See [`backend/README.md`](backend/README.md) for the full route reference, environment setup, and
Supabase migration instructions.

### `frontend/` — student, teacher and admin client
React 19 + TypeScript + Tailwind + React Router + Zustand + i18next (English, Sinhala, Tamil) +
Recharts, named **EduNova Sahayaka**. Includes:
- Student experience: diagnostic, learning path, AI tutor, exams, quests, spaced revision, a games
  library, badges and profile.
- Nova, the talking tutor (`server/`): a small local server that answers from 90 Grade 6 lessons in three
  languages and shows its sources. Start it with `npm run server`; see
  [`frontend/docs/TUTOR.md`](frontend/docs/TUTOR.md).
- Teacher and admin dashboards: class overviews, student detail, curriculum and audit views.
- `curriculum/grade6/<subject>/`: curriculum analysis and learning paths derived from official
  Grade 6 textbooks and teacher's guides, one folder per subject.
- An extensive `docs/` set covering accessibility, i18n, game authoring, QA and the frontend↔backend
  contract.

The frontend currently runs against **mock data behind service interfaces** (see
[`frontend/README.md`](frontend/README.md) for the plan to swap in the `backend/` API).

## Getting started

Each project is set up and run independently.

**Backend**
```bash
cd backend
npm install
cp .env.example .env   # configure Supabase credentials
npm run dev
```

**Frontend**
```bash
cd frontend
npm install
npm run dev             # http://localhost:5173
```

Demo logins and mock-data toggles for the frontend are documented in `frontend/README.md`.

## Repository history

This repo was consolidated from three branches that were developed and merged separately:
- `main` — backend (previously merged from `Backend`)
- `Frontend` — frontend client (previously merged from `fraction-island-frontend`)

Both are now combined here under `backend/` and `frontend/` with their full commit history
preserved.

## Contributing

- Keep backend and frontend changes in their respective directories; each has its own
  `package.json`, lint/test scripts and `.gitignore`.
- See `frontend/docs/CONTRACT.md` for the data contract the frontend expects once it's wired up to
  the live backend API.
- Follow each project's own `README.md` for environment setup before opening a PR.
