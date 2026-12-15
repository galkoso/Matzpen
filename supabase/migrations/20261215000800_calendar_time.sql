-- All-day dates are local calendar boundaries, with an exclusive end.
alter function public.calendar_job(uuid,text,text,jsonb) set timezone='Asia/Jerusalem';
select cron.schedule('matzpen-calendar-sync','*/5 * * * *',$job$
 select net.http_post(url:=u.decrypted_secret||'/functions/v1/calendar-sync',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||k.decrypted_secret),body:='{}'::jsonb,timeout_milliseconds:=140000)
 from vault.decrypted_secrets u cross join vault.decrypted_secrets k where u.name='maintenance_url' and k.name='maintenance_token';
$job$);
