create table app_private.calendars(
 scope text primary key, team_id int unique references public.teams on delete cascade,
 company_id int unique references public.companies on delete cascade,
 provider text check(provider in ('google','mock')), remote_id text, label text,
 owner_id uuid references public.profiles, secret bytea, cursor_token text, full_at timestamptz,
 synced_at timestamptz, next_at timestamptz default now(), failures int not null default 0,
 problem text, lease uuid, lease_until timestamptz,
 unique(provider,remote_id),check(num_nonnulls(team_id,company_id)=1)
);
alter table public.events add column source text references app_private.calendars(scope) on delete cascade,
 add column remote_id text, add column all_day boolean not null default false,add unique(source,remote_id);
insert into app_private.calendars(scope,team_id) select 'team:'||id,id from public.teams;
insert into app_private.calendars(scope,company_id) select 'company:'||id,id from public.companies;
create function app_private.create_calendar() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='teams' then insert into app_private.calendars(scope,team_id) values('team:'||new.id,new.id);
 else insert into app_private.calendars(scope,company_id) values('company:'||new.id,new.id); end if;
 return new;
end $$;
create trigger team_calendar after insert on public.teams for each row execute function app_private.create_calendar();
create trigger company_calendar after insert on public.companies for each row execute function app_private.create_calendar();

create function app_private.calendar_allowed(actor uuid,resource text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles p join public.teams t on t.id=p.team_id
 join public.user_roles r on r.user_id=p.id join app_private.calendars c on c.scope=resource
 where p.id=actor and p.active and (r.role='admin' or (r.role='manager' and c.team_id=p.team_id)
 or (r.role='deputy' and c.company_id=t.company_id)))
$$;
revoke all on function app_private.calendar_allowed(uuid,text) from public,anon,authenticated;
create function app_private.calendar_status(c app_private.calendars) returns text language sql stable as $$
 select case when c.lease_until>now() then 'syncing'
 when c.problem='reauth' or (c.owner_id is not null and not app_private.calendar_allowed(c.owner_id,c.scope)) then 'reauth'
 when c.problem is not null or c.lease is not null then 'failed'
 when c.remote_id is null then 'disconnected' else 'connected' end
$$;
create function calendar_list() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('scope',c.scope,'name',coalesce(t.name,b.name),
 'status',app_private.calendar_status(c),'provider',c.provider,'label',c.label,
 'owner',p.first_name||' '||p.last_name,'synced',c.synced_at,'problem',c.problem,'retry',c.next_at)
 order by c.team_id nulls first,c.company_id), '[]'::jsonb)
 from app_private.calendars c left join public.teams t on c.team_id=t.id
 left join public.companies b on c.company_id=b.id left join public.profiles p on c.owner_id=p.id
 where app_private.calendar_allowed(auth.uid(),c.scope)
$$;
create function calendar_summary() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('scope',c.scope,'status',app_private.calendar_status(c),
 'synced',c.synced_at,'provider',c.provider)),'[]'::jsonb) from app_private.calendars c
 where c.team_id=app_private.me() or c.company_id=app_private.company()
$$;
revoke all on function calendar_list(),calendar_summary() from public,anon;
grant execute on function calendar_list(),calendar_summary() to authenticated;
-- Demo fixtures are hidden whenever an organizational connection is present.
alter policy schedule on public.events using
 ((team_id=(select app_private.me()) or company_id=(select app_private.company())) and
 (source is not null or not (select jsonb_path_exists(public.calendar_summary(),'$[*] ? (@.provider != null)'))));
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'matzpen_calendar_key');
create table app_private.calendar_pending(
 id uuid primary key, actor uuid references public.profiles,scope text references app_private.calendars,secret bytea not null,expires timestamptz not null
);
create function calendar_job(actor_id uuid,resource text,operation text,args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 c app_private.calendars; key_material text; v jsonb; stamp uuid; problem_code text;
begin
 perform pg_advisory_xact_lock_shared(81131);
 if operation='due' and actor_id is null then
  delete from app_private.calendar_pending where expires<=now();
  return to_jsonb(array(select scope from app_private.calendars where remote_id is not null
   and problem is distinct from 'reauth' and next_at<=now() and coalesce(lease_until,now())<=now() order by next_at limit 26));
 end if;
 select * into strict c from app_private.calendars where scope=resource for update;
 if actor_id is not null and not app_private.calendar_allowed(actor_id,resource) then raise insufficient_privilege;end if;
 select decrypted_secret into strict key_material from vault.decrypted_secrets where name='matzpen_calendar_key';
 if operation='pending' and actor_id is not null then
  delete from app_private.calendar_pending where actor=actor_id or expires<=now();
  stamp=gen_random_uuid();
  insert into app_private.calendar_pending values(stamp,actor_id,resource,extensions.pgp_sym_encrypt(args::text,key_material),now()+interval '10 minutes');
  return to_jsonb(stamp);
 elsif operation in ('take','peek') and actor_id is not null then
  select extensions.pgp_sym_decrypt(secret,key_material)::jsonb into strict v from app_private.calendar_pending
   where id=(args->>'id')::uuid and actor=actor_id and scope=resource and expires>now() for update;
  if operation='take' then delete from app_private.calendar_pending where id=(args->>'id')::uuid;end if;
  return v;
 elsif operation='disconnect' and actor_id is not null then
  delete from public.events where source=resource;
  delete from app_private.calendar_pending where scope=resource;
  update app_private.calendars set provider=null,remote_id=null,label=null,owner_id=null,secret=null,cursor_token=null,
   full_at=null,synced_at=null,problem=null,lease=null,lease_until=null,failures=0,next_at=now() where scope=resource;
  insert into public.audit(actor,action,target) values(actor_id,'calendar_disconnect',resource);
  return 'true';
 elsif operation='claim' then
  if c.lease_until>now() or (actor_id is null and c.next_at>now()) then return 'false';end if;
  if args->>'replace' is distinct from 'true' then
   if c.remote_id is null then return 'false';end if;
   if not app_private.calendar_allowed(c.owner_id,resource) or c.problem='reauth' then
    update app_private.calendars set problem='reauth',secret=null,lease=null,lease_until=null where scope=resource;
    return 'false';
   end if;
  end if;
  stamp=gen_random_uuid();
  update app_private.calendars set lease=stamp,lease_until=now()+interval '3 minutes' where scope=resource;
  if args->>'replace'='true' then return jsonb_build_object('lease',stamp);end if;
  return jsonb_build_object('lease',stamp,'provider',c.provider,'id',c.remote_id,'token',extensions.pgp_sym_decrypt(c.secret,key_material)::jsonb,
   'cursor',case when c.full_at>now()-interval '7 days' then c.cursor_token end);
 end if;
 if c.lease is null or c.lease is distinct from (args->>'lease')::uuid or c.lease_until<=now() then return 'false';end if;
 if operation='fail' then
  problem_code=args->>'problem';
  if args->>'replace'='true' and c.remote_id is not null then
   update app_private.calendars set lease=null,lease_until=null where scope=resource;
  else
   update app_private.calendars set lease=null,lease_until=null,problem=problem_code,failures=failures+1,
    secret=case when problem_code='reauth' then null else secret end,
    next_at=now()+make_interval(secs=>least(3600,60*(2^least(failures,6))::int)+floor(random()*30)::int) where scope=resource;
  end if;
  insert into public.audit(actor,action,target) values(actor_id,'calendar_failed',resource||':'||problem_code);
  return 'true';
 elsif operation='publish' then
  if args?'replacement' then
   if actor_id is null then raise insufficient_privilege;end if;
   v=args->'replacement';
   update app_private.calendars set provider=v->>'provider',remote_id=v->>'id',label=v->>'label',owner_id=actor_id where scope=resource;
   insert into public.audit(actor,action,target) values(actor_id,'calendar_connect',resource);
  elsif not app_private.calendar_allowed(c.owner_id,resource) then raise insufficient_privilege;end if;
  if (args->>'full')::boolean then delete from public.events where source=resource;end if;
  for v in select value from jsonb_array_elements(args->'changes') loop
   if v->>'cancelled'='true' then delete from public.events where source=resource and remote_id=v->>'id';
   else
    insert into public.events(source,remote_id,team_id,company_id,title,location,starts,ends,all_day)
    values(resource,v->>'id',c.team_id,c.company_id,v->>'title',v->>'location',
     (v->>'start')::timestamp with time zone,(v->>'end')::timestamp with time zone,(v->>'allDay')::boolean)
    on conflict(source,remote_id) do update set title=excluded.title,location=excluded.location,starts=excluded.starts,ends=excluded.ends,all_day=excluded.all_day;
   end if;
  end loop;
  update app_private.calendars set cursor_token=args->>'cursor',secret=extensions.pgp_sym_encrypt((args->'token')::text,key_material),
   lease=null,lease_until=null,problem=null,synced_at=now(),failures=0,next_at=now()+interval '4 minutes',
   full_at=case when (args->>'full')::boolean then now() else full_at end where scope=resource;
  return 'true';
 end if;
 raise insufficient_privilege;
end $$;
revoke all on function calendar_job(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function calendar_job(uuid,text,text,jsonb) to service_role;
create or replace function dashboard(week_start date) returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare me profiles;
begin
 select * into me from profiles where id=auth.uid() and active;
 if not found then return jsonb_build_object('state','register');end if;
 return jsonb_build_object(
 'calendars',public.calendar_summary(),'state','ready','profile',to_jsonb(me),'uid',me.id,
 'roles',array(select role from user_roles where user_id=me.id),
 'teams',array(select t from teams t order by id),
 'companies',array(select c from companies c order by id),
 'dates',(select to_jsonb(c) from courses c where id=1),
 'events',array(select e from events e where starts<((week_start+7)::timestamp at time zone 'Asia/Jerusalem') and ends>(week_start::timestamp at time zone 'Asia/Jerusalem') order by starts),
 'work',array(select w from work_items w order by title),
 'deadlines',array(select d from deadlines d order by due),
 'done',array(select c from completions c),
 'experiences',array(select e from experiences e order by title),
 'attachments',array(select a from attachments a)
 );
end $$;
revoke all on function dashboard(date) from public,anon;
grant execute on function dashboard(date) to authenticated;
