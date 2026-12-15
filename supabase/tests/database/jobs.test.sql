begin;
select plan(4);
insert into media_files(id,uploader,uploader_name,team_id,company_id,week,taken_on,name,mime,size,fingerprint,provider,remote_id,upload,status)
values ('00000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-000000000001','x',1,1,1,current_date,'a.jpg','image/jpeg',10,repeat('b',64),'google','live','stored','approved'),
 ('00000000-0000-4000-8000-0000000000b2','00000000-0000-4000-8000-000000000001','x',1,1,1,current_date,'b.jpg','image/jpeg',10,repeat('c',64),'google','gone','stored','removed');
set local role service_role;
select is(drive_maintenance('known','{"ids":["live","gone","stray"]}'),'["live"]'::jsonb,'only live records keep their Drive files');
select is((drive_maintenance('token')->>'token'),null,'no token while Drive is disconnected');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
select throws_ok($$select drive_maintenance('token')$$,'42501',null,'administrators cannot read Drive credentials');
reset role;
select is((select count(*) from cron.job where jobname='matzpen-drive-cleanup'),1::bigint,'daily cleanup scheduled');
select * from finish();
rollback;
