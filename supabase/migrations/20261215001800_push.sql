-- Web Push for personal reminders while the app is closed. Standard VAPID; no third-party service.
create table public.push_subscriptions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles on delete cascade,
 endpoint text unique not null check(endpoint ~ '^https?://' and length(endpoint)<=1024),
 p256dh text not null check(p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
 auth text not null check(auth ~ '^[A-Za-z0-9_-]{16,32}$'),
 created_at timestamptz not null default now()
);
create index on public.push_subscriptions(user_id);
create table public.reminder_deliveries(
 reminder_id uuid references public.reminders on delete cascade,
 fire_at timestamptz,
 sent_at timestamptz not null default now(),
 primary key(reminder_id,fire_at)
);
create index on public.reminder_deliveries(sent_at);
alter table public.push_subscriptions enable row level security;
alter table public.reminder_deliveries enable row level security;
revoke all on public.push_subscriptions,public.reminder_deliveries from anon,authenticated;
grant select on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions,public.reminder_deliveries to service_role;
create policy own on public.push_subscriptions for select to authenticated using (user_id=(select auth.uid()) and (select app_private.me()) is not null);

-- A device moves to the signed-in user. Ten devices per person.
create function public.save_subscription(target text,key text,secret text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if app_private.me() is null then raise insufficient_privilege;end if;
 insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values(auth.uid(),target,key,secret)
 on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,created_at=now();
 delete from public.push_subscriptions where user_id=auth.uid() and id not in
  (select id from public.push_subscriptions where user_id=auth.uid() order by created_at desc limit 10);
 return true;
end $$;
create function public.delete_subscription(target text) returns boolean language sql security definer set search_path='' as $$
 delete from public.push_subscriptions where endpoint=target and user_id=auth.uid() returning true
$$;
revoke all on function public.save_subscription(text,text,text),public.delete_subscription(text) from public,anon;
grant execute on function public.save_subscription(text,text,text),public.delete_subscription(text) to authenticated;

-- Fire times for every active owner, matching reminder_list() but without a session.
create function app_private.due_reminders() returns table(id uuid,owner_id uuid,kind text,fire_at timestamptz)
language sql stable security definer set search_path='' as $$
 select * from (
  select r.id,r.owner_id,r.kind,
   case when coalesce(e.starts,d.due) is not null then coalesce(r.fixed_at,coalesce(e.starts,d.due)-make_interval(mins=>r.minutes_before)) end fire_at
  from public.reminders r
  join public.profiles p on p.id=r.owner_id and p.active
  left join public.work_items w on w.id=r.item_id
  left join public.deadlines d on d.item_id=w.id and d.team_id=p.team_id
  left join public.events e on (r.source is null and r.event_id=e.id) or (r.source=e.source and r.remote_id=e.remote_id)
  where exists(select from public.push_subscriptions s where s.user_id=r.owner_id)
 ) x where x.fire_at<=now() and x.fire_at>now()-interval '10 minutes'
  and not exists(select from public.reminder_deliveries v where v.reminder_id=x.id and v.fire_at=x.fire_at)
$$;
-- Claims due reminders exactly once and returns them with their owners' devices.
create function public.claim_reminders() returns jsonb language plpgsql security definer set search_path='' as $$
declare claimed jsonb;
begin
 delete from public.reminder_deliveries where sent_at<now()-interval '30 days';
 with c as (
  insert into public.reminder_deliveries(reminder_id,fire_at) select id,fire_at from app_private.due_reminders()
  on conflict do nothing returning reminder_id
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'devices',(
  select jsonb_agg(jsonb_build_object('endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth)) from public.push_subscriptions s where s.user_id=r.owner_id)
 )),'[]'::jsonb) into claimed from c join public.reminders r on r.id=c.reminder_id;
 return claimed;
end $$;
create function public.drop_subscription(target text) returns void language sql security definer set search_path='' as $$
 delete from public.push_subscriptions where endpoint=target
$$;
revoke all on function app_private.due_reminders(),public.claim_reminders(),public.drop_subscription(text) from public,anon,authenticated;
grant execute on function public.claim_reminders(),public.drop_subscription(text) to service_role;

-- Every minute, but only calls the app when a reminder is due. Dormant until app_url and cron_secret exist.
select cron.schedule('matzpen-reminders','* * * * *',$job$
 select net.http_post(url:=u.decrypted_secret||'/api/jobs/reminders',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||k.decrypted_secret),body:='{}'::jsonb,timeout_milliseconds:=30000)
 from vault.decrypted_secrets u cross join vault.decrypted_secrets k
 where u.name='app_url' and k.name='cron_secret' and exists(select from app_private.due_reminders());
$job$);
