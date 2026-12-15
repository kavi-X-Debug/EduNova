alter table public.recall_schedules add column if not exists interval_days integer not null default 1 check (interval_days between 1 and 365);
create table if not exists public.recall_review_events (
  id uuid primary key default gen_random_uuid(),
  recall_id uuid not null references public.recall_schedules(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  quality smallint not null check (quality between 0 and 5),
  prior_interval_days integer not null,
  next_interval_days integer not null,
  created_at timestamptz not null default now()
);
create index if not exists recall_review_events_student on public.recall_review_events(student_id,created_at desc);
alter table public.recall_review_events enable row level security;

create or replace function public.record_recall_review(p_student_id uuid,p_recall_id uuid,p_quality smallint)
returns table(revision_item_id uuid,concept_id text,next_due_at timestamptz,interval_days integer)
language plpgsql security definer set search_path = public as $$
declare v_schedule public.recall_schedules%rowtype; v_concept text; v_next integer; v_due timestamptz;
begin
  if p_quality < 0 or p_quality > 5 then raise exception 'Quality must be between 0 and 5' using errcode='22023'; end if;
  select * into v_schedule from public.recall_schedules s
    where s.id=p_recall_id and s.student_id=p_student_id and s.completed_at is null for update;
  if not found then raise exception 'Revision item not found' using errcode='P0002'; end if;
  select q.concept_id into v_concept from public.fraction_questions q
    where q.id=v_schedule.question_id and q.version=v_schedule.question_version;
  if p_quality < 3 then v_next := 1;
  elsif v_schedule.interval_days <= 1 then v_next := 3;
  else v_next := least(30, greatest(1, round(v_schedule.interval_days * p_quality / 3.0)::integer)); end if;
  v_due := now() + make_interval(days => v_next);
  update public.recall_schedules set interval_days=v_next,due_at=v_due where id=p_recall_id;
  insert into public.recall_review_events(recall_id,student_id,quality,prior_interval_days,next_interval_days)
  values(p_recall_id,p_student_id,p_quality,v_schedule.interval_days,v_next);
  return query select p_recall_id,v_concept,v_due,v_next;
end;
$$;
revoke all on function public.record_recall_review(uuid,uuid,smallint) from public,anon,authenticated;
grant execute on function public.record_recall_review(uuid,uuid,smallint) to service_role;
