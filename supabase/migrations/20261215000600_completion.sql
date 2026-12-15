-- Let PostgREST verify the JWT once. Callers cannot supply a profile ID.
create function set_completion(item uuid, completed boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare person uuid:=auth.uid();
begin
 perform pg_advisory_xact_lock_shared(81131);
 if person is null or app_private.me() is null or completed is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(81132,hashtext(person::text));
 if completed then
  insert into public.completions(user_id,item_id) values(person,item) on conflict do nothing;
 else
  delete from public.completions where user_id=person and item_id=item;
 end if;
 return true;
end $$;
revoke all on function set_completion(uuid,boolean) from public,anon;
grant execute on function set_completion(uuid,boolean) to authenticated;
