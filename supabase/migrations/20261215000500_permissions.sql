grant select(id,team_id,redeemed_at,redeemed_by,revoked_at,created_at) on invitations to authenticated;
create policy code_status on invitations for select to authenticated using (app_private.manages(team_id));
create function is_disabled() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=auth.uid() and not active)
$$;
revoke all on function is_disabled() from public,anon;
grant execute on function is_disabled() to authenticated;
-- Initial provisioning requires a registered, confirmed identity and a privileged operator.
create function provision_admin(subject_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(81131);
 if exists(select from public.user_roles where role='admin') or not exists(select from auth.users a join public.profiles p on p.id=a.id where a.id=subject_id and a.email_confirmed_at is not null and p.active) then raise exception 'denied';end if;
 insert into public.user_roles values(subject_id,'admin');
 insert into public.audit(actor,action,target) values(subject_id,'bootstrap',subject_id::text);
end $$;
revoke all on function provision_admin(uuid) from public,anon,authenticated;
grant execute on function provision_admin(uuid) to service_role;
