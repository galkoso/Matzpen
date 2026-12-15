begin;
select plan(13);
-- Exercise the same service-only transaction interface used by the Edge Function.
create function pg_temp.run_job(op text,p jsonb default '{}') returns jsonb language sql as $$
 select public.calendar_job('00000000-0000-4000-8000-000000000002','team:1',op,p)
$$;
create function pg_temp.publish_calendar(changes jsonb,extra jsonb default '{}') returns jsonb language sql as $$
 select pg_temp.run_job('publish',jsonb_build_object('lease',lease,'changes',changes,'token',jsonb_build_object('refresh','fictional_secret'),'cursor','v1')||extra)
 from app_private.calendars where scope='team:1'
$$;
select ok(pg_temp.run_job('claim','{"replace":true}')?'lease','first worker acquires lease');
select is(pg_temp.run_job('claim','{"replace":true}'),'false'::jsonb,'overlap rejected');
select is(pg_temp.run_job('publish','{"lease":"00000000-0000-4000-8000-000000000001"}'),'false'::jsonb,'stale writer rejected');
select is(pg_temp.publish_calendar('[{"id":"a","start":"2026-10-24","end":"2026-10-26","allDay":true,"title":"meeting"},{"id":"b","start":"2026-10-24","end":"2026-10-26","allDay":true,"title":"meeting"}]','{"full":true,"replacement":{"id":"fictional-id","label":"example","provider":"mock"}}'),'true'::jsonb,'first verified snapshot');
select is((select count(*) from events where source='team:1'),2::bigint,'identical titles and times remain distinct');
select is((select ends-starts from events where source='team:1' and remote_id='a'),interval '49 hours','exclusive all-day end crosses Jerusalem DST');
select ok((select position('fictional_secret' in secret::text)=0 from app_private.calendars where scope='team:1'),'encrypted credentials');
select is(pg_temp.run_job('claim')->>'cursor','v1','incremental cursor saved');
select is(pg_temp.publish_calendar('[{"id":"a","cancelled":true},{"id":"b","title":"moved","start":"2026-11-04T10:00:00Z","end":"2026-11-04T12:00:00Z","allDay":false}]'),'true'::jsonb,'publish delta');
select is((select string_agg(title,',') from events where source='team:1'),'moved','change and cancellation applied');
select pg_temp.run_job('claim')?'lease';
select pg_temp.run_job('fail',jsonb_build_object('lease',lease,'problem','temporary')) from app_private.calendars where scope='team:1';
select ok((select next_at>now() and failures=1 and synced_at is not null from app_private.calendars where scope='team:1'),'failure schedules retry');
select is((select count(*) from events where source='team:1'),1::bigint,'failure keeps known events');
delete from user_roles where role='manager' and user_id='00000000-0000-4000-8000-000000000002';
select throws_ok($$select pg_temp.run_job('disconnect')$$,'42501',null,'revocation blocks operation');
rollback;
