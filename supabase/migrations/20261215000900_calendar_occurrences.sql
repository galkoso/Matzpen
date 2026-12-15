-- Keep provider IDs as source-specific update keys. Only a digest of the
-- shared iCalendar UID and original recurrence time is needed for display.
alter table public.events add column occurrence text;
alter function public.calendar_job(uuid,text,text,jsonb) set schema app_private;
revoke all on function app_private.calendar_job(uuid,text,text,jsonb) from service_role;
create function public.calendar_job(actor_id uuid,resource text,operation text,args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 result:=app_private.calendar_job(actor_id,resource,operation,args);
 if operation='publish' and result='true'::jsonb then
  update public.events e set occurrence=case when v->>'identity' is not null
    then encode(extensions.digest(v->>'identity','sha256'),'hex') end
  from jsonb_array_elements(args->'changes') v where e.source=resource and e.remote_id=v->>'id';
 end if;
 return result;
end $$;
revoke all on function public.calendar_job(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.calendar_job(uuid,text,text,jsonb) to service_role;
