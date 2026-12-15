-- Cache invariant policy lookups once per statement, never across requests.
alter policy due on deadlines using (team_id=(select app_private.me()) or (select app_private.has_role('admin')));
alter policy org on teams using (id=(select app_private.me()) or (company_id=(select app_private.company()) and (select app_private.has_role('deputy'))) or (select app_private.has_role('admin')));
alter policy org on companies using (id=(select app_private.company()) or (select app_private.has_role('admin')));
alter policy schedule on events using (team_id=(select app_private.me()) or company_id=(select app_private.company()));
alter policy members on profiles using ((id=(select auth.uid()) and active) or (select app_private.has_role('admin')) or ((select app_private.has_role('manager')) and team_id=(select app_private.me())));
create function dashboard(week_start date) returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare me profiles;
begin
 select * into me from profiles where id=auth.uid() and active;
 if not found then return jsonb_build_object('state','register');end if;
 return jsonb_build_object(
 'state','ready','profile',to_jsonb(me),'uid',me.id,
 'roles',array(select role from user_roles where user_id=me.id),
 'teams',array(select t from teams t order by id),
 'companies',array(select c from companies c order by id),
 'dates',(select to_jsonb(c) from courses c where id=1),
 'events',array(select e from events e where starts<((week_start+7)::timestamp at time zone 'Asia/Jerusalem') and ends>(week_start::timestamp at time zone 'Asia/Jerusalem') order by starts),
 'work',array(select w from work_items w order by title),
 'deadlines',array(select d from deadlines d order by due),
 'done',array(select c from completions c),
 'experiences',array(select e from experiences e order by title),
 'attachments',array(select a from attachments a)
 );
end $$;
revoke all on function dashboard(date) from public,anon;
grant execute on function dashboard(date) to authenticated;
