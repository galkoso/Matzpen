-- Abandoned Phase 4 uploads: learning files never saved, and demo media objects without a stored record.
create function upload_orphans() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'learning',coalesce((select jsonb_agg(name) from (select name from storage.objects where bucket_id='learning' and name like 'incoming/%'
   and created_at<now()-interval '24 hours' order by created_at limit 100) x),'[]'::jsonb),
  'media',coalesce((select jsonb_agg(name) from (select o.name from storage.objects o where o.bucket_id='media' and o.created_at<now()-interval '24 hours'
   and not exists(select from public.media_files f where f.provider='mock' and f.remote_id=o.name) order by o.created_at limit 100) x),'[]'::jsonb))
$$;
revoke all on function upload_orphans() from public,anon,authenticated;
grant execute on function upload_orphans() to service_role;
