-- EduNova Sahayaka: secure schema for Supabase (PostgreSQL 15+).
--
-- Rules this file enforces, whatever the app or an attacker sends:
--   1. Nobody reads a table unless a policy allows that row. Signed-out visitors read nothing.
--   2. Students never write progress directly. They call functions, and the database marks the answers,
--      checks the order of steps and works out the points.
--   3. A person cannot change their own role. New accounts are always students.
--   4. Wellbeing prompts are visible to the child's own teachers only: not to admins, not to the child.
--   5. The audit log can only grow, and each entry is chained to the one before it, so edits can be detected.
--
-- supabase/tests/security.test.ts runs this file against a real Postgres engine and attacks it.

create schema if not exists private; -- never exposed through the API
revoke all on schema private from public;

-- ---------- types ----------
create type public.app_role as enum ('student', 'teacher', 'admin');
create type public.doc_status as enum ('draft', 'in_review', 'published');

-- ---------- people ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'student',
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60 and display_name !~ '[[:cntrl:]]'),
  locale text not null default 'en' check (locale in ('en', 'si', 'ta')),
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  grade int not null check (grade between 1 and 13)
);

create table public.class_teachers (
  class_id uuid not null references public.classes (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  primary key (class_id, teacher_id)
);
create index on public.class_teachers (teacher_id);

create table public.enrolments (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  primary key (class_id, student_id)
);
create index on public.enrolments (student_id);

-- ---------- content ----------
create table public.concepts (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  subject text not null check (subject in ('maths', 'science', 'sinhala', 'english', 'ict')),
  grade int not null check (grade between 1 and 13)
);

create table public.path_steps (
  id text primary key check (id ~ '^[a-z0-9-]{1,100}$'),
  concept_id text not null references public.concepts (id),
  subject text not null check (subject in ('maths', 'science', 'sinhala', 'english', 'ict')),
  position int not null check (position > 0),
  kind text not null check (kind in ('lesson', 'practice', 'quiz', 'revision')),
  unique (subject, position)
);

create table public.questions (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  concept_id text not null references public.concepts (id),
  prompt_key text not null
);

-- Answers live in the private schema, so no API request can read them.
create table private.question_answers (
  question_id text primary key references public.questions (id) on delete cascade,
  answer text not null
);

create table public.curriculum_docs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  status public.doc_status not null default 'draft',
  updated_at timestamptz not null default now()
);

-- ---------- student records (written only by the functions below) ----------
create table public.mastery (
  student_id uuid not null references public.profiles (id) on delete cascade,
  concept_id text not null references public.concepts (id),
  level numeric(4, 3) not null check (level between 0 and 1),
  updated_at timestamptz not null default now(),
  primary key (student_id, concept_id)
);

create table public.path_progress (
  student_id uuid not null references public.profiles (id) on delete cascade,
  step_id text not null references public.path_steps (id),
  done_at timestamptz not null default now(),
  primary key (student_id, step_id)
);

create table public.quiz_attempts (
  id uuid primary key, -- chosen by the app, so a retry after a dropped connection is recorded once
  student_id uuid not null references public.profiles (id) on delete cascade,
  submitted_at timestamptz not null default now()
);
create index on public.quiz_attempts (student_id, submitted_at);

create table public.quiz_answers (
  attempt_id uuid not null references public.quiz_attempts (id) on delete cascade,
  question_id text not null references public.questions (id),
  response text not null check (char_length(response) <= 200),
  correct boolean not null,
  primary key (attempt_id, question_id)
);

create table public.revision_items (
  student_id uuid not null references public.profiles (id) on delete cascade,
  concept_id text not null references public.concepts (id),
  interval_days int not null default 1 check (interval_days in (1, 3, 7, 14, 30)),
  due_at timestamptz not null default now(),
  primary key (student_id, concept_id)
);

-- Points are a ledger: one row per real event, and the unique key stops anything being counted twice.
create table public.reward_ledger (
  student_id uuid not null references public.profiles (id) on delete cascade,
  event_key text not null check (char_length(event_key) <= 200),
  xp int not null check (xp between 0 and 500),
  created_at timestamptz not null default now(),
  primary key (student_id, event_key)
);

create table public.game_plays (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles (id) on delete cascade,
  game_id text not null check (game_id ~ '^[a-z0-9-]{1,60}$'),
  stars int not null check (stars between 1 and 3),
  played_at timestamptz not null default now()
);
create index on public.game_plays (student_id, played_at);

create table public.wellbeing_prompts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  prompt_key text not null,
  created_at timestamptz not null default now()
);
create index on public.wellbeing_prompts (student_id);

-- ---------- audit log ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid, -- no foreign key: entries must outlive the account
  action text not null,
  target text not null,
  at timestamptz not null default clock_timestamp(),
  prev_hash text not null,
  hash text not null
);

create function private.audit_hash(prev text, actor uuid, action text, target text, at timestamptz)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(
    jsonb_build_array(prev, actor, action, target, extract(epoch from at)::text)::text, 'UTF8')), 'hex')
$$;

create function private.audit_chain() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(727001); -- one writer at a time, so the chain cannot fork
  new.at := clock_timestamp();
  new.prev_hash := coalesce((select hash from public.audit_log order by id desc limit 1), 'start');
  new.hash := private.audit_hash(new.prev_hash, new.actor_id, new.action, new.target, new.at);
  return new;
end $$;
create trigger audit_chain before insert on public.audit_log for each row execute function private.audit_chain();

create function private.audit_is_append_only() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'The audit log is append-only' using errcode = '42501';
end $$;
create trigger audit_no_change before update or delete on public.audit_log
  for each row execute function private.audit_is_append_only();
create trigger audit_no_truncate before truncate on public.audit_log
  for each statement execute function private.audit_is_append_only();

create function private.audit(p_action text, p_target text) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target, prev_hash, hash) values (auth.uid(), p_action, p_target, '', '')
$$;

-- ---------- who is asking ----------
-- security definer: these read the membership tables without triggering their policies again.
create function private.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create function private.teaches_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_role() = 'teacher'
    and exists (select 1 from public.class_teachers where class_id = p_class and teacher_id = auth.uid())
$$;

create function private.teaches_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_role() = 'teacher' and exists (
    select 1 from public.enrolments e
    join public.class_teachers t on t.class_id = e.class_id
    where e.student_id = p_student and t.teacher_id = auth.uid())
$$;

create function private.in_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enrolments where class_id = p_class and student_id = auth.uid())
$$;

create function private.require_student() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.my_role() is distinct from 'student' then
    raise exception 'Only a signed-in student can do this' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create function private.award(p_student uuid, p_key text, p_xp int) returns void
language sql security definer set search_path = '' as $$
  insert into public.reward_ledger (student_id, event_key, xp) values (p_student, p_key, p_xp) on conflict do nothing
$$;

-- ---------- new accounts ----------
-- The role is never read from the sign-up form. Whatever the form says, a new account is a student.
create function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(btrim(regexp_replace(coalesce(new.raw_user_meta_data ->> 'display_name', ''), '[[:cntrl:]]', '', 'g')), 60);
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(nullif(btrim(v_name), ''), 'Student'));
  return new;
end $$;
create trigger on_new_user after insert on auth.users for each row execute function private.on_new_user();

-- ---------- student actions ----------
create function public.complete_path_step(p_step text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_student uuid := private.require_student();
  v_step public.path_steps;
begin
  select * into v_step from public.path_steps where id = p_step;
  if not found then raise exception 'Unknown step' using errcode = '22023'; end if;
  if exists (
    select 1 from public.path_steps s
    where s.subject = v_step.subject and s.position < v_step.position
      and not exists (select 1 from public.path_progress p where p.student_id = v_student and p.step_id = s.id)
  ) then
    raise exception 'This step is still locked' using errcode = '42501';
  end if;
  insert into public.path_progress (student_id, step_id) values (v_student, p_step) on conflict do nothing;
  perform private.award(v_student, 'step:' || p_step, 10);
end $$;

-- p_answers: [{"question_id": "...", "response": "..."}]. A "correct" field, if sent, is ignored.
create function public.submit_quiz(p_attempt uuid, p_answers jsonb) returns table (question_id text, correct boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_student uuid := private.require_student();
  v_owner uuid;
begin
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) not between 1 and 50 then
    raise exception 'Send between 1 and 50 answers' using errcode = '22023';
  end if;
  -- One student's calls run one after another, so the limit and the mastery update cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended(v_student::text, 0));

  select student_id into v_owner from public.quiz_attempts where id = p_attempt;
  if v_owner is not null and v_owner <> v_student then
    raise exception 'Not your attempt' using errcode = '42501';
  end if;
  if v_owner is null then
    if (select count(*) from public.quiz_attempts where student_id = v_student and submitted_at > now() - interval '1 hour') >= 30 then
      raise exception 'Too many quizzes in one hour' using errcode = '54000';
    end if;
    insert into public.quiz_attempts (id, student_id) values (p_attempt, v_student);
    insert into public.quiz_answers (attempt_id, question_id, response, correct)
    select p_attempt, k.question_id, left(a.response, 200), lower(btrim(left(a.response, 200))) = lower(btrim(k.answer))
    from (
      select distinct on (x ->> 'question_id') x ->> 'question_id' as qid, coalesce(x ->> 'response', '') as response
      from jsonb_array_elements(p_answers) with ordinality as t (x, n)
      order by x ->> 'question_id', n
    ) a
    join private.question_answers k on k.question_id = a.qid;

    insert into public.mastery as m (student_id, concept_id, level)
    select v_student, q.concept_id, round(0.21 + 0.3 * avg(r.correct::int), 3)
    from public.quiz_answers r join public.questions q on q.id = r.question_id
    where r.attempt_id = p_attempt
    group by q.concept_id
    on conflict (student_id, concept_id) do update
      set level = round(m.level * 0.7 + (excluded.level - 0.21), 3), updated_at = now();
    -- Points once a day, so repeating an easy quiz does not farm them.
    perform private.award(v_student, 'quiz:' || to_char(now() at time zone 'Asia/Colombo', 'YYYY-MM-DD'), 20);
  end if;
  return query select r.question_id, r.correct from public.quiz_answers r where r.attempt_id = p_attempt;
end $$;

create function public.record_review(p_concept text, p_quality int) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_student uuid := private.require_student();
  v_item public.revision_items;
  v_next int;
begin
  if p_quality is null or p_quality not between 0 and 5 then
    raise exception 'Quality must be from 0 to 5' using errcode = '22023';
  end if;
  select * into v_item from public.revision_items where student_id = v_student and concept_id = p_concept for update;
  if not found then raise exception 'Nothing to revise here' using errcode = '22023'; end if;
  if v_item.due_at > now() then return v_item.due_at; end if; -- already reviewed: nothing changes
  v_next := case when p_quality < 3 then 1
    else case v_item.interval_days when 1 then 3 when 3 then 7 when 7 then 14 else 30 end end;
  update public.revision_items set interval_days = v_next, due_at = now() + make_interval(days => v_next)
    where student_id = v_student and concept_id = p_concept returning due_at into v_item.due_at;
  perform private.award(v_student, 'review:' || p_concept || ':' || to_char(now() at time zone 'Asia/Colombo', 'YYYY-MM-DD'), 5);
  return v_item.due_at;
end $$;

-- Games run in the browser, so their result is self-reported. It is limited and never changes mastery.
create function public.record_game(p_game text, p_stars int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_student uuid := private.require_student();
begin
  perform pg_advisory_xact_lock(hashtextextended(v_student::text, 0));
  if (select count(*) from public.game_plays where student_id = v_student and played_at > now() - interval '1 hour') >= 60 then
    raise exception 'Too many games in one hour' using errcode = '54000';
  end if;
  insert into public.game_plays (student_id, game_id, stars) values (v_student, p_game, p_stars);
  perform private.award(v_student, 'game:' || p_game || ':' || to_char(now() at time zone 'Asia/Colombo', 'YYYY-MM-DD'), 5);
end $$;

-- ---------- admin actions ----------
create function public.set_user_role(p_user uuid, p_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is distinct from 'admin' then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role' using errcode = '42501'; end if;
  update public.profiles set role = p_role where id = p_user;
  if not found then raise exception 'Unknown user' using errcode = '22023'; end if;
  perform private.audit('user.roleChange:' || p_role, p_user::text);
end $$;

create function public.set_curriculum_status(p_doc uuid, p_status public.doc_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is distinct from 'admin' then raise exception 'Admins only' using errcode = '42501'; end if;
  update public.curriculum_docs set status = p_status, updated_at = now() where id = p_doc;
  if not found then raise exception 'Unknown document' using errcode = '22023'; end if;
  perform private.audit('curriculum.' || p_status, p_doc::text);
end $$;

-- Returns the first entry that does not match its hash, or null when the whole log is intact.
create function public.verify_audit_log() returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.audit_log;
  v_prev text := 'start';
begin
  if private.my_role() is distinct from 'admin' then raise exception 'Admins only' using errcode = '42501'; end if;
  for r in select * from public.audit_log order by id loop
    if r.prev_hash <> v_prev or r.hash <> private.audit_hash(r.prev_hash, r.actor_id, r.action, r.target, r.at) then
      return r.id;
    end if;
    v_prev := r.hash;
  end loop;
  return null;
end $$;

-- ---------- row-level security: on for every table ----------
do $$
declare t record;
begin
  for t in select schemaname, tablename from pg_tables where schemaname in ('public', 'private') loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
  end loop;
end $$;

-- Supabase grants table access to API roles by default. Remove it, then give back only what is needed.
revoke all on all tables in schema public, private from public, anon, authenticated;
revoke all on all sequences in schema public, private from public, anon, authenticated;
revoke all on all functions in schema public, private from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

grant usage on schema public to authenticated;
grant usage on schema private to authenticated; -- policies call the helpers; the API does not expose this schema
grant execute on function private.my_role(), private.teaches_class(uuid), private.teaches_student(uuid), private.in_class(uuid)
  to authenticated;
grant select on public.profiles, public.classes, public.class_teachers, public.enrolments, public.concepts, public.path_steps,
  public.questions, public.curriculum_docs, public.mastery, public.path_progress, public.quiz_attempts, public.quiz_answers,
  public.revision_items, public.reward_ledger, public.game_plays, public.wellbeing_prompts, public.audit_log to authenticated;
grant update (display_name, locale) on public.profiles to authenticated; -- not role, not id
grant execute on function public.complete_path_step(text), public.submit_quiz(uuid, jsonb), public.record_review(text, int),
  public.record_game(text, int), public.set_user_role(uuid, public.app_role),
  public.set_curriculum_status(uuid, public.doc_status), public.verify_audit_log() to authenticated;

create policy "own profile, own students, or admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.teaches_student(id) or (select private.my_role()) = 'admin');
create policy "edit own name and language" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "classes I belong to" on public.classes for select to authenticated
  using (private.teaches_class(id) or private.in_class(id) or (select private.my_role()) = 'admin');
create policy "my teaching" on public.class_teachers for select to authenticated
  using (teacher_id = (select auth.uid()) or (select private.my_role()) = 'admin');
create policy "my enrolment or my classes" on public.enrolments for select to authenticated
  using (student_id = (select auth.uid()) or private.teaches_class(class_id) or (select private.my_role()) = 'admin');

create policy "signed in" on public.concepts for select to authenticated using (true);
create policy "signed in" on public.path_steps for select to authenticated using (true);
create policy "signed in" on public.questions for select to authenticated using (true);
create policy "admins" on public.curriculum_docs for select to authenticated using ((select private.my_role()) = 'admin');

-- Learning records: the child, and the child's teachers for mastery only. Admins do not see a child's records.
create policy "own or taught" on public.mastery for select to authenticated
  using (student_id = (select auth.uid()) or private.teaches_student(student_id));
create policy "own" on public.path_progress for select to authenticated using (student_id = (select auth.uid()));
create policy "own" on public.quiz_attempts for select to authenticated using (student_id = (select auth.uid()));
create policy "own" on public.quiz_answers for select to authenticated
  using (exists (select 1 from public.quiz_attempts a where a.id = attempt_id and a.student_id = (select auth.uid())));
create policy "own" on public.revision_items for select to authenticated using (student_id = (select auth.uid()));
create policy "own" on public.reward_ledger for select to authenticated using (student_id = (select auth.uid()));
create policy "own" on public.game_plays for select to authenticated using (student_id = (select auth.uid()));

create policy "own teachers only" on public.wellbeing_prompts for select to authenticated using (private.teaches_student(student_id));
create policy "admins" on public.audit_log for select to authenticated using ((select private.my_role()) = 'admin');
