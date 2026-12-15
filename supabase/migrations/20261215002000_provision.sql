-- Stores the Vault values scheduled jobs need, over the API, for hosted environments without direct database access.
-- Only the service role can call it. Values are never returned.
create function public.provision_jobs(app_url text,cron_secret text,functions_url text,service_token text) returns text[]
language plpgsql security definer set search_path='' as $$
declare k text; v text; done text[]:='{}';
begin
 if app_url !~ '^https://[a-z0-9.-]+(:[0-9]+)?$' and app_url !~ '^http://(localhost|127\.0\.0\.1|host\.docker\.internal):[0-9]+$' then raise invalid_parameter_value using message='app_url';end if;
 if functions_url !~ '^https?://[a-z0-9.:_-]+$' then raise invalid_parameter_value using message='functions_url';end if;
 if length(cron_secret)<32 or length(service_token)<32 then raise invalid_parameter_value using message='secret';end if;
 foreach k in array array['app_url','cron_secret','maintenance_url','maintenance_token'] loop
  v:=case k when 'app_url' then app_url when 'cron_secret' then cron_secret when 'maintenance_url' then functions_url else service_token end;
  if exists(select from vault.secrets where name=k) then
   perform vault.update_secret((select id from vault.secrets where name=k),v);
  else perform vault.create_secret(v,k);end if;
  done:=done||k;
 end loop;
 return done;
end $$;
revoke all on function public.provision_jobs(text,text,text,text) from public,anon,authenticated;
grant execute on function public.provision_jobs(text,text,text,text) to service_role;
