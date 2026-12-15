create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table app_private.jobs(name text primary key, lease_until timestamptz, finished_at timestamptz, removed int);
create function cleanup_batch() returns text[] language plpgsql security invoker set search_path='' as $$
begin
 insert into app_private.jobs(name,lease_until) values('cleanup',now()+interval '5 minutes')
 on conflict(name) do update set lease_until=excluded.lease_until where app_private.jobs.lease_until<now();
 if not found then return null; end if;
 delete from public.attempts where since<now()-interval '1 day';
 return array(select name from storage.objects o where bucket_id='pdf' and created_at<now()-interval '24 hours'
 and not exists(select from public.attachments where path=o.name) order by created_at limit 100);
end $$;
create function finish_cleanup(total int) returns void language sql security definer set search_path='' as $$
 update app_private.jobs set lease_until=now(),finished_at=now(),removed=total where name='cleanup'
$$;
alter function cleanup_batch() security definer;
revoke all on function cleanup_batch(),finish_cleanup(int) from public,anon,authenticated;
grant execute on function cleanup_batch(),finish_cleanup(int) to service_role;
-- This job is dormant until environment-specific secrets are provisioned.
select cron.schedule('matzpen-cleanup','20 2 * * *',$job$
 select net.http_post(url:=u.decrypted_secret||'/functions/v1/maintenance',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||k.decrypted_secret),body:='{}'::jsonb,timeout_milliseconds:=30000)
 from vault.decrypted_secrets u cross join vault.decrypted_secrets k where u.name='maintenance_url' and k.name='maintenance_token';
$job$);
