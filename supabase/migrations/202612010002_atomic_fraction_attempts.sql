-- Atomic, idempotent attempt persistence and recall scheduling.
create or replace function public.submit_fraction_attempt(
  p_student_id uuid, p_session_id uuid, p_attempt_id uuid, p_question_id uuid,
  p_question_version integer, p_phase text, p_response jsonb, p_support_action text,
  p_answered_at timestamptz, p_correct boolean, p_feedback_key text, p_recommendation jsonb
) returns table(attempt_id uuid, correctness boolean, feedback_key text, recommendation jsonb, recall_due_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_session public.fraction_sessions%rowtype;
  v_attempt public.fraction_attempts%rowtype;
  v_due timestamptz;
begin
  select * into v_session from public.fraction_sessions
    where id = p_session_id and student_id = p_student_id for update;
  if not found or v_session.question_id <> p_question_id or v_session.question_version <> p_question_version then
    return;
  end if;
  if p_phase not in ('diagnostic','guided','retry','recall') then
    raise exception 'Invalid attempt phase' using errcode = '22023';
  end if;

  -- A successful non-recall attempt schedules one-day spaced recall in this transaction.
  if p_correct and p_phase <> 'recall' then v_due := now() + interval '1 day'; end if;
  insert into public.fraction_attempts(
    idempotency_key, session_id, student_id, question_id, question_version, phase,
    response, support_action, answered_at, correctness, feedback_key, recommendation, recall_due_at
  ) values (
    p_attempt_id, p_session_id, p_student_id, p_question_id, p_question_version, p_phase,
    p_response, p_support_action, p_answered_at, p_correct, p_feedback_key, p_recommendation, v_due
  ) on conflict (session_id, idempotency_key) do nothing returning * into v_attempt;

  if not found then
    select * into v_attempt from public.fraction_attempts
      where session_id = p_session_id and idempotency_key = p_attempt_id;
    return query select p_attempt_id, v_attempt.correctness, v_attempt.feedback_key, v_attempt.recommendation, v_attempt.recall_due_at;
    return;
  end if;

  if v_due is not null then
    insert into public.recall_schedules(student_id, question_id, question_version, due_at, source_session_id)
    values (p_student_id, p_question_id, p_question_version, v_due, p_session_id);
  elsif p_phase = 'recall' then
    if p_correct then
      update public.recall_schedules set completed_at = now()
      where id = (
        select id from public.recall_schedules where student_id = p_student_id
          and question_id = p_question_id and question_version = p_question_version
          and source_session_id = p_session_id and completed_at is null and due_at <= now()
        order by due_at limit 1 for update
      );
    else
      update public.recall_schedules set due_at = now() + interval '1 day'
      where id = (
        select id from public.recall_schedules where student_id = p_student_id
          and question_id = p_question_id and question_version = p_question_version
          and source_session_id = p_session_id and completed_at is null and due_at <= now()
        order by due_at limit 1 for update
      );
    end if;
  end if;

  insert into public.recommendations(student_id, concept_id, action, reason, evidence)
  select p_student_id, q.concept_id, p_recommendation->>'action', p_recommendation->>'reason',
    jsonb_build_object('sessionId', p_session_id, 'attemptId', p_attempt_id, 'phase', p_phase, 'correct', p_correct)
  from public.fraction_questions q where q.id = p_question_id and q.version = p_question_version;

  return query select p_attempt_id, v_attempt.correctness, v_attempt.feedback_key, v_attempt.recommendation, v_attempt.recall_due_at;
end;
$$;
revoke all on function public.submit_fraction_attempt(uuid,uuid,uuid,uuid,integer,text,jsonb,text,timestamptz,boolean,text,jsonb) from public, anon, authenticated;
grant execute on function public.submit_fraction_attempt(uuid,uuid,uuid,uuid,integer,text,jsonb,text,timestamptz,boolean,text,jsonb) to service_role;

