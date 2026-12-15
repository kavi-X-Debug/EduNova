create or replace function public.update_learning_resource_draft(p_author_id uuid,p_resource_id uuid,p_content jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_resource public.learning_resources%rowtype;
begin
  if not exists (select 1 from public.content_reviewers where user_id=p_author_id and can_author) then
    raise exception 'Content author permission required' using errcode = '42501';
  end if;
  select * into v_resource from public.learning_resources where id=p_resource_id for update;
  if not found or v_resource.created_by <> p_author_id or v_resource.status <> 'draft' or v_resource.is_active then
    raise exception 'Only your inactive draft can be edited' using errcode = '42501';
  end if;
  update public.learning_resources set locale=p_content->>'locale',concept_id=p_content->>'conceptId',
    title=p_content->>'title',body=p_content->>'body' where id=p_resource_id;
  return p_resource_id;
end;
$$;
revoke all on function public.update_learning_resource_draft(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.update_learning_resource_draft(uuid,uuid,jsonb) to service_role;

-- Serialize approvals for one concept/language pair to prevent two active versions.
create or replace function public.approve_learning_resource(p_reviewer_id uuid,p_resource_id uuid)
returns table(resource_id uuid,reviewed_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_resource public.learning_resources%rowtype; v_time timestamptz := now();
begin
  if not exists (select 1 from public.content_reviewers where user_id=p_reviewer_id and can_review) then
    raise exception 'Content reviewer permission required' using errcode = '42501';
  end if;
  select * into v_resource from public.learning_resources where id=p_resource_id for update;
  if not found or v_resource.status <> 'in_review' then
    raise exception 'Only a submitted resource can be approved' using errcode = '22023';
  end if;
  if v_resource.created_by is null or v_resource.created_by=p_reviewer_id then
    raise exception 'A different reviewer must approve this resource' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_resource.concept_id || ':' || v_resource.locale, 0));
  update public.learning_resources set status='retired',is_active=false
    where concept_id=v_resource.concept_id and locale=v_resource.locale and status='approved' and is_active;
  update public.learning_resources set status='approved',is_active=true,reviewed_by=p_reviewer_id,reviewed_at=v_time
    where id=p_resource_id;
  insert into public.learning_resource_review_events(resource_id,actor_id,action) values(p_resource_id,p_reviewer_id,'approved');
  return query select p_resource_id,v_time;
end;
$$;
revoke all on function public.approve_learning_resource(uuid,uuid) from public,anon,authenticated;
grant execute on function public.approve_learning_resource(uuid,uuid) to service_role;
