alter table public.profiles
  add column if not exists grade smallint check (grade between 1 and 13),
  add column if not exists subjects text[] not null default '{}',
  add column if not exists locale text not null default 'en' check (locale in ('en','si','ta'));
