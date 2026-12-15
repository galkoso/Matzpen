-- Phase 4 · Learning center. Content managers (role 'content') and administrators edit; everyone reads what is published.
create table public.knowledge_packages(
 id uuid primary key default gen_random_uuid(),
 week int not null check(week between 1 and 99),
 title text not null check(length(trim(title)) between 1 and 160),
 description text not null default '' check(length(description)<=4000),
 published boolean not null default false,
 updated_at timestamptz not null default now()
);
create table public.learning_resources(
 id uuid primary key default gen_random_uuid(),
 package_id uuid references public.knowledge_packages on delete set null,
 week int not null check(week between 1 and 99),
 title text not null check(length(trim(title)) between 1 and 160),
 description text not null default '' check(length(description)<=4000),
 kind text not null check(kind in ('pdf','presentation','link','reading')),
 url text check(url ~ '^https?://' and length(url)<=2048),
 path text unique check(path ~ '^files/[a-f0-9-]{36}\.(pdf|pptx|ppt|docx)$'),
 file_name text check(length(file_name) between 1 and 160),
 size bigint check(size>0),
 published boolean not null default false,
 updated_at timestamptz not null default now(),
 check(num_nonnulls(url,path)=1 and (path is null)=(file_name is null))
);
create table public.learning_resource_reads(
 user_id uuid references public.profiles on delete cascade,
 resource_id uuid references public.learning_resources on delete cascade,
 read_at timestamptz not null default now(),
 primary key(user_id,resource_id)
);
create index on public.knowledge_packages(week);
create index on public.learning_resources(week);
create index on public.learning_resources(package_id);
create index on public.learning_resource_reads(resource_id);
alter table public.knowledge_packages enable row level security;
alter table public.learning_resources enable row level security;
alter table public.learning_resource_reads enable row level security;
revoke all on public.knowledge_packages,public.learning_resources,public.learning_resource_reads from anon,authenticated;
grant select on public.knowledge_packages,public.learning_resources,public.learning_resource_reads to authenticated;
grant all on public.knowledge_packages,public.learning_resources,public.learning_resource_reads to service_role;

create function app_private.edits_content() returns boolean language sql stable security definer set search_path='' as $$
 select app_private.has_role('content') or app_private.has_role('admin')
$$;
create policy published on public.knowledge_packages for select to authenticated
 using ((select app_private.me()) is not null and (published or (select app_private.edits_content())));
-- A resource inside a draft package stays hidden until the package is published too.
create policy published on public.learning_resources for select to authenticated
 using ((select app_private.me()) is not null and ((published and (package_id is null or exists(
  select from public.knowledge_packages p where p.id=package_id and p.published))) or (select app_private.edits_content())));
create policy own on public.learning_resource_reads for select to authenticated
 using (user_id=(select auth.uid()) and (select app_private.me()) is not null);

create function public.mark_read(resource uuid,done boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if app_private.me() is null then raise insufficient_privilege;end if;
 if done then
  -- Visibility is checked under the caller's own policy.
  if not exists(select from public.learning_resources r where r.id=resource and r.published and (r.package_id is null or exists(
   select from public.knowledge_packages p where p.id=r.package_id and p.published))) then raise insufficient_privilege;end if;
  insert into public.learning_resource_reads(user_id,resource_id) values(auth.uid(),resource) on conflict do nothing;
 else delete from public.learning_resource_reads where user_id=auth.uid() and resource_id=resource;end if;
 return done;
end $$;

create function public.save_package(package uuid,week_no int,heading text,summary text,shown boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
 if not app_private.edits_content() then raise insufficient_privilege;end if;
 insert into public.knowledge_packages(id,week,title,description,published) values(coalesce(package,gen_random_uuid()),week_no,heading,summary,shown)
 on conflict(id) do update set week=excluded.week,title=excluded.title,description=excluded.description,published=excluded.published,updated_at=now()
 returning id into saved;
 -- Resources follow their package's week.
 update public.learning_resources set week=week_no where package_id=saved and week<>week_no;
 insert into public.audit(actor,action,target) values(auth.uid(),'save_package',saved::text);
 return saved;
end $$;

-- File paths are only accepted after the API has validated the object and moved it under files/.
create function public.save_resource(resource uuid,package uuid,week_no int,heading text,summary text,resource_kind text,link text,file_path text,original text,shown boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid; bytes bigint; old_path text;
begin
 if not app_private.edits_content() then raise insufficient_privilege;end if;
 if package is not null then select week into strict week_no from public.knowledge_packages where id=package;end if;
 if file_path is not null then
  select (metadata->>'size')::bigint into bytes from storage.objects where bucket_id='learning' and name=file_path;
  if bytes is null then raise invalid_parameter_value;end if;
 end if;
 select path into old_path from public.learning_resources where id=resource;
 if file_path is null and link is null and old_path is not null then
  -- Editing details only keeps the existing file.
  select path,file_name,size into file_path,original,bytes from public.learning_resources where id=resource;
 end if;
 insert into public.learning_resources(id,package_id,week,title,description,kind,url,path,file_name,size,published)
 values(coalesce(resource,gen_random_uuid()),package,week_no,heading,summary,resource_kind,link,file_path,original,bytes,shown)
 on conflict(id) do update set package_id=excluded.package_id,week=excluded.week,title=excluded.title,description=excluded.description,
  kind=excluded.kind,url=excluded.url,path=excluded.path,file_name=excluded.file_name,size=excluded.size,published=excluded.published,updated_at=now()
 returning id into saved;
 insert into public.audit(actor,action,target) values(auth.uid(),'save_resource',saved::text);
 return saved;
end $$;

create function public.delete_learning(item uuid) returns text language plpgsql security definer set search_path='' as $$
declare old_path text;
begin
 if not app_private.edits_content() then raise insufficient_privilege;end if;
 delete from public.learning_resources where id=item returning path into old_path;
 if not found then
  -- Orphaned resources return to draft instead of surfacing on their own.
  update public.learning_resources set published=false where package_id=item;
  delete from public.knowledge_packages where id=item;
  if not found then raise no_data_found;end if;
 end if;
 insert into public.audit(actor,action,target) values(auth.uid(),'delete_learning',item::text);
 return old_path;
end $$;
revoke all on function public.mark_read(uuid,boolean),public.save_package(uuid,int,text,text,boolean),
 public.save_resource(uuid,uuid,int,text,text,text,text,text,text,boolean),public.delete_learning(uuid),app_private.edits_content() from public,anon;
grant execute on function public.mark_read(uuid,boolean),public.save_package(uuid,int,text,text,boolean),
 public.save_resource(uuid,uuid,int,text,text,text,text,text,text,boolean),public.delete_learning(uuid) to authenticated;
grant execute on function app_private.edits_content() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('learning','learning',false,26214400,array[
 'application/pdf','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-powerpoint',
 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
