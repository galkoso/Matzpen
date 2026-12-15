create table public.publishers(
 user_id uuid references public.profiles on delete cascade,
 audience text not null,
 primary key(user_id,audience)
);
create table public.announcements(
 id uuid primary key default gen_random_uuid(),
 audience text not null, author uuid not null references public.profiles,
 author_name text not null, published_at timestamptz not null default now(),
 title text not null check(length(trim(title)) between 1 and 160),
 body text not null check(length(trim(body)) between 1 and 8000),
 important boolean not null, visible boolean not null
);
create index on public.announcements(audience,published_at desc) where visible;
alter table public.announcements enable row level security;
alter table public.publishers enable row level security;
revoke all on public.announcements,public.publishers from anon,authenticated;
grant select on public.announcements,public.publishers to authenticated;

create function app_private.audiences(person uuid) returns text[] language sql stable security definer set search_path='' as $$
 select array['team:'||p.team_id,'company:'||t.company_id,'battalion:'||c.battalion_id]
 from public.profiles p join public.teams t on t.id=p.team_id join public.companies c on c.id=t.company_id
 where p.id=person and p.active
$$;
revoke all on function app_private.audiences(uuid) from public,anon,authenticated;
create function public.my_audiences() returns text[] language sql stable security definer set search_path='' as $$
 select coalesce(app_private.audiences(auth.uid()),'{}'::text[])
$$;
create policy scoped_feed on public.announcements for select to authenticated
 using (visible and audience=any(public.my_audiences()));
create policy own_grants on public.publishers for select to authenticated
 using ((user_id=(select auth.uid()) and audience=any(public.my_audiences())) or (select app_private.has_role('admin')));

create function public.allow_publisher(person uuid,destination text,enabled boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(81131);
 if not app_private.has_role('admin') then raise insufficient_privilege;end if;
 if enabled then
  if not coalesce(destination=any(app_private.audiences(person)),false) then raise insufficient_privilege;end if;
  insert into public.publishers values(person,destination) on conflict do nothing;
 else delete from public.publishers where user_id=person and audience=destination;
 end if;
 insert into public.audit(actor,action,target) values(auth.uid(),case when enabled then 'grant_publishing' else 'revoke_publishing' end,person||'/'||destination);
 return true;
end $$;
create function app_private.reset_publishing() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='profiles' then
  delete from public.publishers where user_id=new.id and (not new.active or not (audience=any(app_private.audiences(new.id))));
 else
  delete from public.publishers g using public.profiles p where g.user_id=p.id and p.team_id=new.id and g.audience like 'company:%';
 end if;
 return new;
end $$;
create trigger publisher_profile after update of active,team_id on public.profiles for each row execute function app_private.reset_publishing();
create trigger publisher_company after update of company_id on public.teams for each row when (old.company_id<>new.company_id) execute function app_private.reset_publishing();

create function public.publish_notice(notice uuid,destination text,heading text,content text,priority boolean,shown boolean)
 returns uuid language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); old_post public.announcements; saved uuid; allowed boolean;
begin
 perform pg_advisory_xact_lock_shared(81131);
 select exists(select from public.publishers where user_id=who and audience=destination
  and audience=any(public.my_audiences())) into allowed;
 if notice is null then
  if not allowed then raise insufficient_privilege;end if;
  insert into public.announcements(author,author_name,audience,title,body,important,visible)
   select who,p.first_name||' '||p.last_name,destination,heading,content,priority,shown from public.profiles p where p.id=who returning id into saved;
 else
  select * into old_post from public.announcements where id=notice for update;
  if not found then raise insufficient_privilege;end if;
  if not (allowed and old_post.author=who and exists(select from public.publishers where user_id=who and audience=old_post.audience and audience=any(public.my_audiences()))) then
   -- Administrators can moderate existing content, but cannot publish or retarget without a grant.
   if not app_private.has_role('admin') or old_post.audience<>destination or (not allowed and (shown or heading<>old_post.title or content<>old_post.body or priority<>old_post.important)) then raise insufficient_privilege;end if;
  end if;
  update public.announcements set audience=destination,title=heading,body=content,important=priority,visible=shown where id=notice returning id into saved;
 end if;
 insert into public.audit(actor,action,target) values(who,case when notice is null then 'publish' else 'edit_announcement' end,saved||'/'||destination);
 return saved;
end $$;
create function public.manage_notices() returns setof public.announcements language sql stable security definer set search_path='' as $$
 select a.* from public.announcements a where app_private.has_role('admin') or
  (a.author=auth.uid() and a.audience=any(public.my_audiences()) and exists(select from public.publishers g where g.user_id=auth.uid() and g.audience=a.audience))
 order by a.published_at desc
$$;
revoke all on function public.my_audiences(),public.allow_publisher(uuid,text,boolean),public.publish_notice(uuid,text,text,text,boolean,boolean),public.manage_notices() from public,anon;
grant execute on function public.my_audiences(),public.allow_publisher(uuid,text,boolean),public.publish_notice(uuid,text,text,text,boolean,boolean),public.manage_notices() to authenticated;
