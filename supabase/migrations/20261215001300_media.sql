-- Phase 4 · Gallery media stored in the battalion Google Drive (or the local demo store).
-- Writes go through media_job, executable only by the trusted API with an actor taken from Auth.
alter table public.user_roles drop constraint user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check check(role in ('manager','deputy','admin','content'));
-- Content management is not organizational, so a team move keeps it like the admin role.
do $$ declare d text;
begin
 select pg_get_functiondef('public.mutate(uuid,text,jsonb)'::regprocedure) into d;
 if position($q$role<>'admin'$q$ in d)=0 then raise exception 'mutate changed';end if;
 execute replace(d,$q$role<>'admin'$q$,$q$role not in ('admin','content')$q$);
end $$;

create table public.media_categories(id int generated always as identity primary key, name text unique not null check(length(trim(name)) between 1 and 60));
insert into public.media_categories(name) values ('אימונים'),('הווי'),('טקסים'),('שטח');

create table public.media_files(
 id uuid primary key default gen_random_uuid(),
 uploader uuid not null references public.profiles,
 uploader_name text not null,
 team_id int not null references public.teams,
 company_id int not null references public.companies,
 week int not null check(week between 1 and 99),
 taken_on date not null,
 category_id int references public.media_categories on delete set null,
 candidate boolean not null default false,
 name text not null check(length(name) between 1 and 200 and name !~ '[/\\]'),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime','video/webm')),
 size bigint not null check(size>0 and size<=(case when mime like 'video/%' then 2147483648 else 26214400 end)),
 fingerprint text not null check(fingerprint ~ '^[a-f0-9]{64}$'),
 provider text not null check(provider in ('google','mock')),
 remote_id text,
 upload text not null default 'pending' check(upload in ('pending','stored','failed')),
 status text not null default 'pending' check(status in ('pending','approved','rejected','removed')),
 created_at timestamptz not null default now(),
 stored_at timestamptz,
 reviewed_by uuid references public.profiles,
 reviewed_at timestamptz,
 unique(provider,remote_id),
 check((upload='stored')=(remote_id is not null))
);
-- One live copy per file content. Rejected and removed files may be uploaded again.
create unique index media_fingerprint on public.media_files(fingerprint) where status in ('pending','approved');
create index on public.media_files(status,week,created_at desc);
create index on public.media_files(uploader,created_at desc);
create index on public.media_files(team_id);
create index on public.media_files(company_id);
alter table public.media_files enable row level security;
alter table public.media_categories enable row level security;
revoke all on public.media_files,public.media_categories from anon,authenticated;
grant select on public.media_files,public.media_categories to authenticated;
grant all on public.media_files,public.media_categories to service_role;
create policy registered on public.media_categories for select to authenticated using ((select app_private.me()) is not null);
-- Unapproved media is visible only to its uploader and to moderators.
create policy gallery on public.media_files for select to authenticated using (
 (select app_private.me()) is not null and (
  (status='approved' and upload='stored') or (uploader=(select auth.uid()) and status<>'removed') or (select app_private.has_role('admin'))));

create table app_private.drive(
 id int primary key default 1 check(id=1),
 provider text check(provider in ('google','mock')), label text, secret bytea, root_id text,
 connected_by uuid references public.profiles, connected_at timestamptz, problem text
);
insert into app_private.drive(id) values(1);
create table app_private.drive_folders(path text primary key, remote_id text not null);
create table app_private.drive_pending(id uuid primary key, actor uuid not null references public.profiles, secret bytea not null, expires timestamptz not null);
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'matzpen_drive_key');

-- Matches the dashboard: weeks run Sunday to Saturday, counted from the week containing the course start.
create function app_private.course_week(d date) returns int language sql stable security definer set search_path='' as $$
 select greatest(1,least(99,coalesce(((d-extract(dow from d)::int)-(c.starts-extract(dow from c.starts)::int))/7+1,1))) from public.courses c where c.id=1
$$;

create function public.media_job(actor_id uuid,op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me public.profiles; t public.teams; admin boolean; f public.media_files; d app_private.drive; k text; v jsonb; stamp uuid;
 today date:=(now() at time zone 'Asia/Jerusalem')::date;
begin
 perform pg_advisory_xact_lock_shared(81131);
 select * into me from public.profiles where id=actor_id and active;
 if not found then raise insufficient_privilege;end if;
 select * into strict t from public.teams where id=me.team_id;
 admin:=exists(select from public.user_roles where user_id=actor_id and role='admin');
 select decrypted_secret into strict k from vault.decrypted_secrets where name='matzpen_drive_key';
 if op='begin' then
  -- Reopen this uploader's unfinished copy of the same content so a retry never duplicates it.
  select * into f from public.media_files where fingerprint=args->>'fingerprint' and status in ('pending','approved') for update;
  if found then
   if f.uploader<>actor_id or f.upload='stored' then return jsonb_build_object('duplicate',true);end if;
   update public.media_files set upload='pending',provider=args->>'provider',created_at=now() where id=f.id returning * into f;
  else
   if (select count(*) from public.media_files where uploader=actor_id and created_at>now()-interval '1 day')>=200 then return jsonb_build_object('limited',true);end if;
   if (args->>'day')::date>today or (args->>'day')::date<today-365 then raise invalid_parameter_value;end if;
   insert into public.media_files(uploader,uploader_name,team_id,company_id,week,taken_on,category_id,candidate,name,mime,size,fingerprint,provider)
   values(actor_id,me.first_name||' '||me.last_name,me.team_id,t.company_id,app_private.course_week((args->>'day')::date),(args->>'day')::date,
    (args->>'category')::int,coalesce((args->>'candidate')::boolean,false),args->>'name',args->>'mime',(args->>'size')::bigint,args->>'fingerprint',args->>'provider')
   returning * into f;
  end if;
  return jsonb_build_object('id',f.id,'week',f.week,'company',(select name from public.companies where id=f.company_id),
   'team',(select name from public.teams where id=f.team_id),'mime',f.mime,'size',f.size,'name',f.name);
 elsif op in ('stored','failed') then
  select * into strict f from public.media_files where id=(args->>'id')::uuid and uploader=actor_id and upload<>'stored' for update;
  if op='stored' then
   update public.media_files set upload='stored',remote_id=args->>'remote',stored_at=now() where id=f.id;
   insert into public.audit(actor,action,target) values(actor_id,'media_upload',f.id::text);
  else update public.media_files set upload='failed' where id=f.id;end if;
  return 'true';
 elsif op='usage' then
  return jsonb_build_object('used',(select coalesce(sum(size),0) from public.media_files where status<>'removed' and upload<>'failed'),
   'pending',(select count(*) from public.media_files where status='pending' and upload='stored'));
 elsif op='drive_token' then
  select * into d from app_private.drive where id=1;
  return jsonb_build_object('provider',d.provider,'root',d.root_id,'token',case when d.secret is not null then extensions.pgp_sym_decrypt(d.secret,k)::jsonb end);
 elsif op='drive_refresh' then
  update app_private.drive set secret=extensions.pgp_sym_encrypt((args->'token')::text,k),problem=null where id=1 and provider='google';
  return 'true';
 elsif op='drive_problem' then
  update app_private.drive set problem=args->>'problem',secret=case when args->>'problem'='reauth' then null else secret end where id=1;
  return 'true';
 elsif op='folder' then
  if args?'remote' then insert into app_private.drive_folders values(args->>'path',args->>'remote') on conflict(path) do update set remote_id=excluded.remote_id;
  else return to_jsonb((select remote_id from app_private.drive_folders where path=args->>'path'));end if;
  return 'true';
 elsif not admin then raise insufficient_privilege;
 elsif op='moderate' then
  if args->>'status' not in ('approved','rejected','removed') then raise invalid_parameter_value;end if;
  select * into strict f from public.media_files where id=(args->>'id')::uuid and upload='stored' and status<>'removed' for update;
  update public.media_files set status=args->>'status',reviewed_by=actor_id,reviewed_at=now() where id=f.id;
  insert into public.audit(actor,action,target) values(actor_id,'media_'||(args->>'status'),f.id::text);
  return jsonb_build_object('provider',f.provider,'remote',f.remote_id);
 elsif op='candidate' then
  update public.media_files set candidate=(args->>'candidate')::boolean where id=(args->>'id')::uuid and status<>'removed';
  if not found then raise no_data_found;end if;
  insert into public.audit(actor,action,target) values(actor_id,'media_candidate',(args->>'id')||':'||(args->>'candidate'));
  return 'true';
 elsif op='category' then
  insert into public.media_categories(name) values(trim(args->>'name'));
  return 'true';
 elsif op='drive_status' then
  select * into d from app_private.drive where id=1;
  return jsonb_build_object('provider',d.provider,'label',d.label,'problem',d.problem,'connected_at',d.connected_at,
   'by',(select first_name||' '||last_name from public.profiles where id=d.connected_by));
 elsif op='drive_pending' then
  delete from app_private.drive_pending where actor=actor_id or expires<=now();
  stamp:=gen_random_uuid();
  insert into app_private.drive_pending values(stamp,actor_id,extensions.pgp_sym_encrypt(args::text,k),now()+interval '10 minutes');
  return to_jsonb(stamp);
 elsif op='drive_take' then
  delete from app_private.drive_pending where id=(args->>'id')::uuid and actor=actor_id and expires>now() returning extensions.pgp_sym_decrypt(secret,k)::jsonb into v;
  if v is null then raise no_data_found;end if;
  return v;
 elsif op='drive_connect' then
  -- Switching accounts invalidates cached folders. Stored files keep their own remote identifiers.
  delete from app_private.drive_folders;
  update app_private.drive set provider=args->>'provider',label=args->>'label',root_id=args->>'root',connected_by=actor_id,connected_at=now(),problem=null,
   secret=case when args?'token' then extensions.pgp_sym_encrypt((args->'token')::text,k) end where id=1;
  insert into public.audit(actor,action,target) values(actor_id,'drive_connect',args->>'label');
  return 'true';
 elsif op='drive_disconnect' then
  update app_private.drive set provider=null,label=null,secret=null,root_id=null,connected_by=null,connected_at=null,problem=null where id=1;
  delete from app_private.drive_folders;
  insert into public.audit(actor,action,target) values(actor_id,'drive_disconnect',null);
  return 'true';
 end if;
 raise insufficient_privilege;
end $$;
revoke all on function public.media_job(uuid,text,jsonb),app_private.course_week(date) from public,anon,authenticated;
grant execute on function public.media_job(uuid,text,jsonb) to service_role;

-- Local demonstration storage. Production media lives in Google Drive.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('media','media',false,2147483648,array['image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime','video/webm']);
-- Unfinished uploads expire after a day and are retried from the device.
create or replace function cleanup_batch() returns text[] language plpgsql security definer set search_path='' as $$
begin
 insert into app_private.jobs(name,lease_until) values('cleanup',now()+interval '5 minutes')
 on conflict(name) do update set lease_until=excluded.lease_until where app_private.jobs.lease_until<now();
 if not found then return null; end if;
 delete from public.attempts where since<now()-interval '1 day';
 delete from public.media_files where upload<>'stored' and created_at<now()-interval '1 day';
 delete from app_private.drive_pending where expires<now();
 return array(select name from storage.objects o where bucket_id='pdf' and created_at<now()-interval '24 hours'
 and not exists(select from public.attachments where path=o.name) order by created_at limit 100);
end $$;
