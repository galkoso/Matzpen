-- Small JPEG derivatives made on the uploader's device: a thumbnail for every file and a full preview for HEIC/HEIF photos.
alter table public.media_files add column thumb boolean not null default false, add column preview boolean not null default false;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('thumbs','thumbs',false,2097152,array['image/jpeg']);

-- Records derivatives the API has validated at the fixed paths t/<id>.jpg and p/<id>.jpg.
create function public.media_derived(actor_id uuid,item uuid,has_thumb boolean,has_preview boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update public.media_files f set thumb=has_thumb and exists(select from storage.objects where bucket_id='thumbs' and name='t/'||item||'.jpg'),
  preview=has_preview and f.mime in ('image/heic','image/heif') and exists(select from storage.objects where bucket_id='thumbs' and name='p/'||item||'.jpg')
 where f.id=item and f.uploader=actor_id and f.upload='stored' and f.status<>'removed'
  and exists(select from public.profiles where id=actor_id and active);
 if not found then raise insufficient_privilege;end if;
 return true;
end $$;
revoke all on function public.media_derived(uuid,uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.media_derived(uuid,uuid,boolean,boolean) to service_role;

create or replace function upload_orphans() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'learning',coalesce((select jsonb_agg(name) from (select name from storage.objects where bucket_id='learning' and name like 'incoming/%'
   and created_at<now()-interval '24 hours' order by created_at limit 100) x),'[]'::jsonb),
  'media',coalesce((select jsonb_agg(name) from (select o.name from storage.objects o where o.bucket_id='media' and o.created_at<now()-interval '24 hours'
   and not exists(select from public.media_files f where f.provider='mock' and f.remote_id=o.name) order by o.created_at limit 100) x),'[]'::jsonb),
  'thumbs',coalesce((select jsonb_agg(name) from (select o.name from storage.objects o where o.bucket_id='thumbs' and o.created_at<now()-interval '24 hours'
   and not exists(select from public.media_files f where f.status<>'removed' and o.name in ('t/'||f.id||'.jpg','p/'||f.id||'.jpg'))
   order by o.created_at limit 100) x),'[]'::jsonb))
$$;
