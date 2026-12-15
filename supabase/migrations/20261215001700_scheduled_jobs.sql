-- System access for scheduled jobs that run in the Next.js API (Drive cleanup, push reminders).
-- Only the service role can call it. There is no user actor.
create function public.drive_maintenance(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare d app_private.drive; k text;
begin
 select decrypted_secret into strict k from vault.decrypted_secrets where name='matzpen_drive_key';
 select * into d from app_private.drive where id=1;
 if op='token' then
  return jsonb_build_object('provider',d.provider,'root',d.root_id,'token',case when d.secret is not null then extensions.pgp_sym_decrypt(d.secret,k)::jsonb end);
 elsif op='refresh' then
  update app_private.drive set secret=extensions.pgp_sym_encrypt((args->'token')::text,k),problem=null where id=1 and provider='google';
 elsif op='problem' then
  update app_private.drive set problem=args->>'problem',secret=case when args->>'problem'='reauth' then null else secret end where id=1;
 elsif op='folder' then
  if args?'remote' then insert into app_private.drive_folders values(args->>'path',args->>'remote') on conflict(path) do update set remote_id=excluded.remote_id;
  else return to_jsonb((select remote_id from app_private.drive_folders where path=args->>'path'));end if;
 elsif op='known' then
  -- Drive files still referenced by a live gallery record or a recent upload that may yet be confirmed.
  return coalesce((select jsonb_agg(f.remote_id) from public.media_files f where f.provider='google' and f.status<>'removed'
   and f.remote_id in (select jsonb_array_elements_text(args->'ids'))),'[]'::jsonb);
 elsif op='folders' then
  return coalesce((select jsonb_agg(remote_id) from app_private.drive_folders),'[]'::jsonb)||to_jsonb(d.root_id);
 elsif op='finish' then
  insert into public.audit(actor,action,target) values(null,'drive_cleanup',args->>'removed');
 else raise insufficient_privilege;
 end if;
 return 'true';
end $$;
revoke all on function public.drive_maintenance(text,jsonb) from public,anon,authenticated;
grant execute on function public.drive_maintenance(text,jsonb) to service_role;

-- Dormant until the environment provisions app_url and cron_secret in Vault.
select cron.schedule('matzpen-drive-cleanup','10 3 * * *',$job$
 select net.http_post(url:=u.decrypted_secret||'/api/jobs/drive-cleanup',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||k.decrypted_secret),body:='{}'::jsonb,timeout_milliseconds:=60000)
 from vault.decrypted_secrets u cross join vault.decrypted_secrets k where u.name='app_url' and k.name='cron_secret';
$job$);
