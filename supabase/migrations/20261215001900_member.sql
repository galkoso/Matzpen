-- The active member behind the request's verified JWT, resolved inside PostgreSQL like every RLS check.
-- Read-heavy routes use this instead of a network call to the Auth server on each request.
create function public.whoami() returns uuid language sql stable security invoker set search_path='' as $$
 select p.id from public.profiles p where p.id=auth.uid() and p.active
$$;
-- The learning center in one call: visible packages and resources, own read status and edit permission.
create function public.learning_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
 select case when public.whoami() is null then null else jsonb_build_object(
  'packages',coalesce((select jsonb_agg(to_jsonb(p) order by p.week,p.title) from public.knowledge_packages p),'[]'::jsonb),
  'resources',coalesce((select jsonb_agg(to_jsonb(r)-'path' order by r.week,r.title) from public.learning_resources r),'[]'::jsonb),
  'reads',coalesce((select jsonb_agg(resource_id) from public.learning_resource_reads),'[]'::jsonb),
  'editor',(select app_private.edits_content())) end
$$;
revoke all on function public.whoami(),public.learning_snapshot() from public,anon;
grant execute on function public.whoami(),public.learning_snapshot() to authenticated;
-- One gallery page in one call: the member, matching items (RLS still applies) and categories.
create function public.media_page(view text,f jsonb default '{}') returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare uid uuid:=public.whoami(); items jsonb;
begin
 if uid is null then return null;end if;
 if view='review' and not app_private.has_role('admin') then raise insufficient_privilege;end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into items from (
  select m.id,m.name,m.mime,m.size,m.week,m.taken_on,m.team_id,m.company_id,m.category_id,m.candidate,m.status,m.upload,m.uploader_name,m.created_at,m.thumb,m.preview
  from public.media_files m
  where case view
    when 'gallery' then m.status='approved' and m.upload='stored'
    when 'mine' then m.uploader=uid
    when 'review' then m.upload='stored' and m.status=coalesce(f->>'status','pending')
     and (f->>'company' is null or m.company_id=(f->>'company')::int)
     and (f->>'team' is null or m.team_id=(f->>'team')::int)
     and (f->>'candidate' is null or m.candidate=(f->>'candidate')::boolean)
    else false end
   and (f->>'week' is null or m.week=(f->>'week')::int)
   and (f->>'category' is null or m.category_id=(f->>'category')::int)
   and (f->>'before' is null or m.created_at<(f->>'before')::timestamptz)
  order by m.created_at desc limit 48) x;
 return jsonb_build_object('member',uid,'items',items,
  'categories',coalesce((select jsonb_agg(to_jsonb(c) order by c.name) from public.media_categories c),'[]'::jsonb));
end $$;
revoke all on function public.media_page(text,jsonb) from public,anon;
grant execute on function public.media_page(text,jsonb) to authenticated;
