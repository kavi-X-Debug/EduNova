-- Two-person editorial workflow for reviewed Fraction Island question versions.
alter table public.fraction_questions
  add column if not exists created_by uuid references public.profiles(id);

create table if not exists public.content_reviewers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  can_author boolean not null default false,
  can_review boolean not null default false,
  granted_by uuid references public.profiles(id),
  granted_at timestamptz not null default now(),
  check (can_author or can_review)
);

create table if not exists public.content_review_events (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null,
  question_version integer not null,
  actor_id uuid not null references public.profiles(id),
  action text not null check (action in ('submitted','approved','changes_requested')),
  note text,
  created_at timestamptz not null default now(),
  foreign key (question_id, question_version) references public.fraction_questions(id, version)
);
create index if not exists content_review_events_question on public.content_review_events(question_id, question_version, created_at);
alter table public.content_reviewers enable row level security;
alter table public.content_review_events enable row level security;

create or replace function public.create_fraction_question_draft(
  p_author_id uuid, p_question_id uuid, p_content jsonb
) returns table(question_id uuid, question_version integer, question_status public.content_status)
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := coalesce(p_question_id, gen_random_uuid());
  v_version integer;
begin
  if not exists (select 1 from public.content_reviewers where user_id = p_author_id and can_author) then
    raise exception 'Content author permission required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));
  if p_question_id is null then
    v_version := 1;
  else
    select coalesce(max(version), 0) + 1 into v_version from public.fraction_questions where id = v_id;
    if v_version = 1 then raise exception 'Question not found' using errcode = 'P0002'; end if;
  end if;
  insert into public.fraction_questions(
    id, version, concept_id, locale, level, prompt_key, numerator, denominator,
    options, answer_numerator, answer_denominator, status, is_active, created_by
  ) values (
    v_id, v_version, p_content->>'conceptId', p_content->>'locale', (p_content->>'level')::smallint,
    p_content->>'promptKey', (p_content->>'numerator')::integer, (p_content->>'denominator')::integer,
    p_content->'options', (p_content->>'answerNumerator')::integer, (p_content->>'answerDenominator')::integer,
    'draft', false, p_author_id
  );
  return query select v_id, v_version, 'draft'::public.content_status;
end;
$$;

create or replace function public.submit_fraction_question_for_review(
  p_author_id uuid, p_question_id uuid, p_question_version integer
) returns void
language plpgsql security definer set search_path = public as $$
declare v_question public.fraction_questions%rowtype;
begin
  if not exists (select 1 from public.content_reviewers where user_id = p_author_id and can_author) then
    raise exception 'Content author permission required' using errcode = '42501';
  end if;
  select * into v_question from public.fraction_questions
    where id = p_question_id and version = p_question_version for update;
  if not found or v_question.created_by <> p_author_id or v_question.status <> 'draft' then
    raise exception 'Only your draft can be submitted for review' using errcode = '42501';
  end if;
  update public.fraction_questions set status = 'in_review' where id = p_question_id and version = p_question_version;
  insert into public.content_review_events(question_id, question_version, actor_id, action)
  values (p_question_id, p_question_version, p_author_id, 'submitted');
end;
$$;

create or replace function public.approve_fraction_question_revision(
  p_reviewer_id uuid, p_question_id uuid, p_question_version integer
) returns table(question_id uuid, question_version integer, reviewed_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_question public.fraction_questions%rowtype;
  v_reviewed_at timestamptz := now();
begin
  if not exists (select 1 from public.content_reviewers where user_id = p_reviewer_id and can_review) then
    raise exception 'Content reviewer permission required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_question_id::text, 0));
  select * into v_question from public.fraction_questions
    where id = p_question_id and version = p_question_version for update;
  if not found or v_question.status <> 'in_review' then
    raise exception 'Only a submitted draft can be approved' using errcode = '22023';
  end if;
  if v_question.created_by is null or v_question.created_by = p_reviewer_id then
    raise exception 'A different reviewer must approve this version' using errcode = '42501';
  end if;
  update public.fraction_questions set status = 'retired', is_active = false
    where id = p_question_id and status = 'approved' and is_active;
  update public.fraction_questions set status = 'approved', is_active = true,
    reviewed_by = p_reviewer_id, reviewed_at = v_reviewed_at
    where id = p_question_id and version = p_question_version;
  insert into public.content_review_events(question_id, question_version, actor_id, action)
  values (p_question_id, p_question_version, p_reviewer_id, 'approved');
  return query select p_question_id, p_question_version, v_reviewed_at;
end;
$$;

create or replace function public.request_fraction_question_changes(
  p_reviewer_id uuid, p_question_id uuid, p_question_version integer, p_note text
) returns void
language plpgsql security definer set search_path = public as $$
declare v_question public.fraction_questions%rowtype;
begin
  if not exists (select 1 from public.content_reviewers where user_id = p_reviewer_id and can_review) then
    raise exception 'Content reviewer permission required' using errcode = '42501';
  end if;
  select * into v_question from public.fraction_questions
    where id = p_question_id and version = p_question_version for update;
  if not found or v_question.status <> 'in_review' then
    raise exception 'Only a submitted draft can be returned for changes' using errcode = '22023';
  end if;
  if v_question.created_by = p_reviewer_id then
    raise exception 'A different reviewer must review this version' using errcode = '42501';
  end if;
  update public.fraction_questions set status = 'draft' where id = p_question_id and version = p_question_version;
  insert into public.content_review_events(question_id, question_version, actor_id, action, note)
  values (p_question_id, p_question_version, p_reviewer_id, 'changes_requested', p_note);
end;
$$;

revoke all on function public.create_fraction_question_draft(uuid,uuid,jsonb) from public, anon, authenticated;
revoke all on function public.submit_fraction_question_for_review(uuid,uuid,integer) from public, anon, authenticated;
revoke all on function public.approve_fraction_question_revision(uuid,uuid,integer) from public, anon, authenticated;
revoke all on function public.request_fraction_question_changes(uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.create_fraction_question_draft(uuid,uuid,jsonb) to service_role;
grant execute on function public.submit_fraction_question_for_review(uuid,uuid,integer) to service_role;
grant execute on function public.approve_fraction_question_revision(uuid,uuid,integer) to service_role;
grant execute on function public.request_fraction_question_changes(uuid,uuid,integer,text) to service_role;
