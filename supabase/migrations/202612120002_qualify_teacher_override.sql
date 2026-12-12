-- Qualify columns that collide with RETURNS TABLE output names in PL/pgSQL.
create or replace function public.set_recommendation_override(
  p_teacher_id uuid, p_student_id uuid, p_recommendation_id uuid, p_action text, p_reason_code text
) returns table(override_id uuid, recommendation_id uuid, action text, reason_code text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_rec public.recommendations%rowtype;
  v_previous_action text;
  v_id uuid := gen_random_uuid();
  v_created_at timestamptz := now();
begin
  if not exists (
    select 1 from public.class_memberships teacher_membership
    join public.class_memberships student_membership using (class_id)
    where teacher_membership.user_id=p_teacher_id and teacher_membership.role='teacher'
      and student_membership.user_id=p_student_id and student_membership.role='student'
  ) then raise exception 'Teacher is not assigned to this student' using errcode = '42501'; end if;
  if p_action not in ('show_visual','review_equal_parts','guided_practice','fresh_retry','scheduled_recall') then
    raise exception 'Invalid recommendation action' using errcode = '22023';
  end if;
  if p_reason_code not in ('new_evidence','student_response','accessibility_need','lesson_context','other') then
    raise exception 'Invalid override reason' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_recommendation_id::text, 0));
  select r.* into v_rec from public.recommendations r where r.id=p_recommendation_id and r.student_id=p_student_id for update;
  if not found then raise exception 'Recommendation not found for this student' using errcode = 'P0002'; end if;
  select o.decision->>'action' into v_previous_action from public.recommendation_overrides o
    where o.recommendation_id=p_recommendation_id order by o.created_at desc, o.id desc limit 1;
  if v_previous_action is null or v_previous_action='__system__' then v_previous_action := v_rec.action; end if;
  insert into public.recommendation_overrides(id,recommendation_id,teacher_id,reason,decision)
  values (v_id,p_recommendation_id,p_teacher_id,p_reason_code,
    jsonb_build_object('action',p_action,'reasonCode',p_reason_code,'previousAction',v_previous_action));
  return query select v_id,p_recommendation_id,p_action,p_reason_code,v_created_at;
end;
$$;
create or replace function public.revert_recommendation_override(
  p_teacher_id uuid, p_student_id uuid, p_recommendation_id uuid, p_reason_code text default 'teacher_reverted'
) returns table(override_id uuid, recommendation_id uuid, restored_action text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_rec public.recommendations%rowtype;
  v_last public.recommendation_overrides%rowtype;
  v_id uuid := gen_random_uuid();
  v_created_at timestamptz := now();
begin
  if not exists (
    select 1 from public.class_memberships teacher_membership
    join public.class_memberships student_membership using (class_id)
    where teacher_membership.user_id=p_teacher_id and teacher_membership.role='teacher'
      and student_membership.user_id=p_student_id and student_membership.role='student'
  ) then raise exception 'Teacher is not assigned to this student' using errcode = '42501'; end if;
  if p_reason_code not in ('teacher_reverted','new_evidence','student_response','accessibility_need','lesson_context','other') then
    raise exception 'Invalid override reason' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_recommendation_id::text, 0));
  select r.* into v_rec from public.recommendations r where r.id=p_recommendation_id and r.student_id=p_student_id for update;
  if not found then raise exception 'Recommendation not found for this student' using errcode = 'P0002'; end if;
  select o.* into v_last from public.recommendation_overrides o where o.recommendation_id=p_recommendation_id
    order by o.created_at desc,o.id desc limit 1 for update;
  if not found or v_last.decision->>'action'='__system__' then
    raise exception 'There is no active override to revert' using errcode = '22023';
  end if;
  insert into public.recommendation_overrides(id,recommendation_id,teacher_id,reason,decision)
  values (v_id,p_recommendation_id,p_teacher_id,p_reason_code,
    jsonb_build_object('action','__system__','reasonCode',p_reason_code,'revertedOverrideId',v_last.id,'restoredAction',v_rec.action));
  return query select v_id,p_recommendation_id,v_rec.action,v_created_at;
end;
$$;
revoke all on function public.set_recommendation_override(uuid,uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.revert_recommendation_override(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.set_recommendation_override(uuid,uuid,uuid,text,text) to service_role;
grant execute on function public.revert_recommendation_override(uuid,uuid,uuid,text) to service_role;
