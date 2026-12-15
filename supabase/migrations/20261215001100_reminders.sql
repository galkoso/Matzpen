create table public.reminders(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.profiles on delete cascade,
 kind text not null check(kind in ('task','assignment','event')),
 item_id uuid references public.work_items on delete cascade,
 event_id uuid, source text, remote_id text,
 fixed_at timestamptz, minutes_before int check(minutes_before between 0 and 525600),
 check(num_nonnulls(fixed_at,minutes_before)=1),
 check((kind='event' and event_id is not null and item_id is null) or (kind<>'event' and item_id is not null and event_id is null))
);
create index on public.reminders(owner_id);
create index on public.reminders(source) where source is not null;
alter table public.reminders enable row level security;
revoke all on public.reminders from authenticated,anon;
grant select,delete on public.reminders to authenticated;
create policy personal on public.reminders to authenticated using(owner_id=(select auth.uid()) and (select app_private.me()) is not null);

-- A full sync may regenerate local event UUIDs. Match provider occurrences within the same connection only.
create function app_private.detach_reminders() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.remote_id is distinct from new.remote_id or old.provider is distinct from new.provider then
  update public.reminders set source=null,remote_id=null where source=old.scope;
 end if;
 return new;
end $$;
create trigger detach_reminders before update of remote_id,provider on app_private.calendars for each row execute function app_private.detach_reminders();

create function public.save_reminder(reminder uuid,category text,target uuid,instant timestamptz,lead_minutes int)
returns uuid language plpgsql security definer set search_path='' as $$
declare e public.events; item uuid; saved uuid; t int:=app_private.me();
begin
 if t is null then raise insufficient_privilege;end if;
 if category='event' then
  select * into e from public.events where id=target and (team_id=t or company_id=app_private.company())
   and (source is not null or not jsonb_path_exists(public.calendar_summary(),'$[*] ? (@.provider != null)'));
  if not found then raise insufficient_privilege;end if;
 else
  select w.id into item from public.work_items w join public.deadlines d on w.id=d.item_id
    where w.id=target and w.kind=category and d.team_id=t;
  if not found then raise insufficient_privilege;end if;
 end if;
 if reminder is null then
  insert into public.reminders(owner_id,kind,item_id,event_id,source,remote_id,fixed_at,minutes_before)
  values(auth.uid(),category,item,e.id,e.source,e.remote_id,instant,lead_minutes) returning id into saved;
 else
  update public.reminders set kind=category,item_id=item,event_id=e.id,source=e.source,remote_id=e.remote_id,
   fixed_at=instant,minutes_before=lead_minutes where id=reminder and owner_id=auth.uid() returning id into saved;
  if not found then raise insufficient_privilege;end if;
 end if;
 return saved;
end $$;
create function public.reminder_list() returns table(
 id uuid,kind text,target uuid,title text,target_at timestamptz,fire_at timestamptz,minutes_before int)
language sql stable security invoker set search_path='' as $$
 select r.id,r.kind,coalesce(e.id,w.id),coalesce(e.title,w.title),coalesce(e.starts,d.due),
  case when coalesce(e.starts,d.due) is not null then coalesce(r.fixed_at,coalesce(e.starts,d.due)-make_interval(mins=>r.minutes_before)) end,
  r.minutes_before
 from public.reminders r
 left join public.work_items w on w.id=r.item_id
 left join public.deadlines d on d.item_id=w.id and d.team_id=(select app_private.me())
 left join public.events e on (r.source is null and r.event_id=e.id) or (r.source=e.source and r.remote_id=e.remote_id)
 order by 6 nulls last
$$;
revoke all on function public.save_reminder(uuid,text,uuid,timestamptz,int), public.reminder_list() from public,anon;
grant execute on function public.save_reminder(uuid,text,uuid,timestamptz,int), public.reminder_list() to authenticated;
