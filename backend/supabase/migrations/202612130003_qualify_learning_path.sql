-- Qualify completion columns to avoid collisions with the function's output names.
create or replace function public.complete_learning_path_step(
  p_student_id uuid,
  p_step_id text,
  p_concept_id text,
  p_kind text,
  p_previous_step_ids text[],
  p_unit_complete boolean,
  p_term_complete boolean
) returns table(step_id text, completed_at timestamptz, was_already_done boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_completed_at timestamptz;
begin
  if p_kind not in ('lesson','practice','quiz','revision') then
    raise exception 'Invalid learning path step kind' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_student_id::text || ':learning-path', 0));
  select c.completed_at into v_completed_at from public.learning_path_completions c
    where c.student_id = p_student_id and c.step_id = p_step_id;
  if found then
    return query select p_step_id, v_completed_at, true;
    return;
  end if;
  if exists (
    select 1 from unnest(coalesce(p_previous_step_ids, array[]::text[])) required(step_id)
    where not exists (select 1 from public.learning_path_completions c where c.student_id = p_student_id and c.step_id = required.step_id)
  ) then
    raise exception 'Previous learning path steps must be completed first' using errcode = '22023';
  end if;
  insert into public.learning_path_completions(student_id, step_id, concept_id, kind)
  values (p_student_id, p_step_id, p_concept_id, p_kind)
  returning learning_path_completions.completed_at into v_completed_at;
  insert into public.reward_events(student_id, event_type, event_key, payload)
  values (p_student_id, 'path_step_done', p_step_id,
    jsonb_build_object('stepId',p_step_id,'kind',p_kind,'unitComplete',p_unit_complete,'termComplete',p_term_complete))
  on conflict (student_id, event_type, event_key) do nothing;
  return query select p_step_id, v_completed_at, false;
end;
$$;
revoke all on function public.complete_learning_path_step(uuid,text,text,text,text[],boolean,boolean) from public, anon, authenticated;
grant execute on function public.complete_learning_path_step(uuid,text,text,text,text[],boolean,boolean) to service_role;
