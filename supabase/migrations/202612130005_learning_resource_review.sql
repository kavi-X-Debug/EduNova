alter table public.learning_resources
  add column if not exists created_by uuid references public.profiles(id),
  add column if not exists is_active boolean not null default false;
update public.learning_resources set is_active = true where status = 'approved' and reviewed_by is not null;

create table if not exists public.learning_resource_review_events (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.learning_resources(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  action text not null check (action in ('submitted','approved','changes_requested')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists learning_resource_review_events_resource on public.learning_resource_review_events(resource_id, created_at);
alter table public.learning_resource_review_events enable row level security;

create or replace function public.create_learning_resource_draft(p_author_id uuid, p_content jsonb)
returns table(resource_id uuid, resource_status public.content_status)
language plpgsql security definer set search_path = public as $$
declare v_id uuid := gen_random_uuid();
begin
  if not exists (select 1 from public.content_reviewers where user_id = p_author_id and can_author) then
    raise exception 'Content author permission required' using errcode = '42501';
  end if;
  insert into public.learning_resources(id,locale,concept_id,title,body,status,is_active,created_by)
  values (v_id,p_content->>'locale',p_content->>'conceptId',p_content->>'title',p_content->>'body','draft',false,p_author_id);
  return query select v_id, 'draft'::public.content_status;
end;
$$;

create or replace function public.submit_learning_resource_for_review(p_author_id uuid,p_resource_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_resource public.learning_resources%rowtype;
begin
  if not exists (select 1 from public.content_reviewers where user_id = p_author_id and can_author) then
    raise exception 'Content author permission required' using errcode = '42501';
  end if;
  select * into v_resource from public.learning_resources where id=p_resource_id for update;
  if not found or v_resource.created_by <> p_author_id or v_resource.status <> 'draft' then
    raise exception 'Only your draft can be submitted for review' using errcode = '42501';
  end if;
  update public.learning_resources set status='in_review' where id=p_resource_id;
  insert into public.learning_resource_review_events(resource_id,actor_id,action) values(p_resource_id,p_author_id,'submitted');
end;
$$;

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
  update public.learning_resources set status='retired',is_active=false
    where concept_id=v_resource.concept_id and locale=v_resource.locale and status='approved' and is_active;
  update public.learning_resources set status='approved',is_active=true,reviewed_by=p_reviewer_id,reviewed_at=v_time
    where id=p_resource_id;
  insert into public.learning_resource_review_events(resource_id,actor_id,action) values(p_resource_id,p_reviewer_id,'approved');
  return query select p_resource_id,v_time;
end;
$$;

create or replace function public.request_learning_resource_changes(p_reviewer_id uuid,p_resource_id uuid,p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare v_resource public.learning_resources%rowtype;
begin
  if not exists (select 1 from public.content_reviewers where user_id=p_reviewer_id and can_review) then
    raise exception 'Content reviewer permission required' using errcode = '42501';
  end if;
  select * into v_resource from public.learning_resources where id=p_resource_id for update;
  if not found or v_resource.status <> 'in_review' then
    raise exception 'Only a submitted resource can be returned for changes' using errcode = '22023';
  end if;
  if v_resource.created_by=p_reviewer_id then
    raise exception 'A different reviewer must review this resource' using errcode = '42501';
  end if;
  update public.learning_resources set status='draft' where id=p_resource_id;
  insert into public.learning_resource_review_events(resource_id,actor_id,action,note)
  values(p_resource_id,p_reviewer_id,'changes_requested',p_note);
end;
$$;

revoke all on function public.create_learning_resource_draft(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.submit_learning_resource_for_review(uuid,uuid) from public,anon,authenticated;
revoke all on function public.approve_learning_resource(uuid,uuid) from public,anon,authenticated;
revoke all on function public.request_learning_resource_changes(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_learning_resource_draft(uuid,jsonb) to service_role;
grant execute on function public.submit_learning_resource_for_review(uuid,uuid) to service_role;
grant execute on function public.approve_learning_resource(uuid,uuid) to service_role;
grant execute on function public.request_learning_resource_changes(uuid,uuid,text) to service_role;
