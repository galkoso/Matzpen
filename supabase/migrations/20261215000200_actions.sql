-- Only the trusted API can call these functions. Its actor comes from Auth, never the request body.
create function mutate(actor_id uuid, op text, payload jsonb) returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare
 team int; is_admin boolean; manager boolean; target int:=(payload->>'team')::int;
 item uuid:=(payload->>'id')::uuid; person uuid:=(payload->>'user')::uuid;
 old_due timestamptz; new_due timestamptz:=(payload->>'due')::timestamptz;
 code invitations; tries_now int; entry jsonb; k int:=(payload->>'key')::int;
begin
-- Keep grant changes exclusive without serializing independent student writes.
if op in ('role','profile','team','company','work') then
 perform pg_advisory_xact_lock(81131);
else
 perform pg_advisory_xact_lock_shared(81131);
 perform pg_advisory_xact_lock(81132,hashtext(actor_id::text));
end if;
if op='register' then
 if exists(select from profiles where id=actor_id) then raise exception 'denied'; end if;
 insert into attempts values(actor_id,now(),1) on conflict(actor) do update set
 tries=case when attempts.since<now()-interval '10 minutes' then 1 else attempts.tries+1 end,
 since=case when attempts.since<now()-interval '10 minutes' then now() else attempts.since end returning tries into tries_now;
 if tries_now>8 then return '"limited"'; end if;
 select * into code from invitations where digest=payload->>'hash' and cipher is not null for update;
 if not found then return '"invalid"'; end if;
 insert into profiles values(actor_id,payload->>'first',payload->>'last',code.team_id,true);
 update invitations set redeemed_by=actor_id, redeemed_at=now(),cipher=null where id=code.id;
 insert into audit(actor,action,target) values(actor_id,op,code.id::text);
 return 'true';
end if;
select team_id into team from profiles where id=actor_id and active;
if team is null then raise exception 'denied'; end if;
select exists(select from user_roles where user_id=actor_id and role='admin'),exists(select from user_roles where user_id=actor_id and role='manager') into is_admin,manager;
if op='positions' then
 if person is distinct from actor_id and not is_admin then raise exception 'denied'; end if;
 delete from user_positions where user_id=person;
 insert into user_positions select person,(v->>'position')::int,v->>'scope' from jsonb_array_elements(payload->'values') v;
elsif op='deadline' and (is_admin or (manager and target=team)) then
 select due into strict old_due from deadlines where item_id=item and team_id=target for update;
 if old_due is distinct from (payload->>'previous')::timestamptz then return '"conflict"'; end if;
 update deadlines set due=new_due where item_id=item and team_id=target;
 insert into history(item_id,team_id,previous,due,actor) values(item,target,old_due,new_due,actor_id);
elsif op='reveal' and (is_admin or manager) then
 select * into strict code from invitations where id=item and (is_admin or team_id=team) and cipher is not null;
 insert into audit(actor,action,target) values(actor_id,op,item::text);
 return to_jsonb(code.cipher);
elsif not is_admin then raise exception 'denied';
elsif op='generate' then
 for entry in select * from jsonb_array_elements(payload->'codes') loop
 insert into invitations(team_id,digest,cipher) values(target,entry->>'hash',entry->>'cipher');
 end loop;
elsif op='revoke' then
 update invitations set revoked_at=now(),cipher=null where id=item and cipher is not null;
 if not found then return '"conflict"'; end if;
elsif op='profile' then
 if person=actor_id then raise exception 'denied'; end if;
 if (select team_id from profiles where id=person)<>target or not (payload->>'active')::boolean then
 delete from user_roles where user_id=person and role<>'admin';
 end if;
 update profiles set team_id=target,active=(payload->>'active')::boolean where id=person;
elsif op='role' then
 if person=actor_id then raise exception 'denied'; end if;
 if (payload->>'grant')::boolean then insert into user_roles values(person,payload->>'role') on conflict do nothing;
 else delete from user_roles where user_id=person and role=payload->>'role';end if;
elsif op='course' then
 update courses set starts=(payload->>'starts')::date,ends=(payload->>'ends')::date where id=1;
elsif op='company' then
 if k is null then insert into companies(name,color) values(payload->>'name',payload->>'color');
 else update companies set name=payload->>'name', color=payload->>'color' where id=k; end if;
elsif op='team' then
 if k is null then
 insert into teams(name,company_id) values(payload->>'name',(payload->>'company')::int) returning id into k;
 insert into deadlines select item_id,k,min(due) from deadlines group by item_id;
 else
 if (select company_id from teams where id=k)<>(payload->>'company')::int then delete from user_roles where role='deputy' and user_id in (select id from profiles where team_id=k); end if;
 update teams set name=payload->>'name',company_id=(payload->>'company')::int where id=k;
 end if;
elsif op='position' then
 if k is null then insert into positions(name) values(payload->>'name');else update positions set name=payload->>'name' where id=k;end if;
elsif op='work' then
 if item is null then
 insert into work_items(kind,title,description,instructions,url) values(payload->>'kind',payload->>'title',payload->>'description',payload->>'instructions',nullif(payload->>'url','')) returning id into item;
 insert into deadlines select item,id,new_due from teams;
 insert into history(item_id,team_id,due,actor) select item,id,new_due,actor_id from teams;
 else update work_items set title=payload->>'title',description=payload->>'description',instructions=payload->>'instructions',url=nullif(payload->>'url','') where id=item; end if;
elsif op='experience' then
 insert into experiences values(coalesce(item,gen_random_uuid()),payload->>'title',payload->>'objectives',payload->>'instructions',payload->>'notes')
 on conflict(id) do update set title=excluded.title,objectives=excluded.objectives,instructions=excluded.instructions,notes=excluded.notes returning id into item;
elsif op='attach' then
 insert into attachments values(payload->>'path',payload->>'name',case when payload->>'kind'='work' then item end,case when payload->>'kind'='experience' then item end);
elsif op='detach' then delete from attachments where path=payload->>'path';
else raise exception 'denied';
end if;
insert into audit(actor,action,target) values(actor_id,op,coalesce(item::text,person::text,k::text,target::text,'')||coalesce(':'||(payload->>'role')||':'||(payload->>'grant'),''));
return 'true';
end $$;
revoke all on function mutate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function mutate(uuid,text,jsonb) to service_role;
