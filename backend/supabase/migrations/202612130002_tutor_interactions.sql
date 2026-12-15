-- Keep tutor usage metadata without retaining student prompt text.
create table if not exists public.tutor_interactions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  locale text not null check (locale in ('en','si','ta')),
  concept_id text,
  source_resource_id uuid references public.learning_resources(id),
  answered_from_reviewed_resource boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists tutor_interactions_student on public.tutor_interactions(student_id, created_at desc);
alter table public.tutor_interactions enable row level security;
