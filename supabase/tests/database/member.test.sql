begin;
select plan(7);
insert into media_files(id,uploader,uploader_name,team_id,company_id,week,taken_on,name,mime,size,fingerprint,provider,remote_id,upload,status)
values ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-000000000001','x',1,1,1,current_date,'p.jpg','image/jpeg',10,repeat('d',64),'mock','uploads/c1','stored','pending');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select is(whoami(),'00000000-0000-4000-8000-000000000001'::uuid,'active member resolved from the JWT');
select is(jsonb_array_length(media_page('mine')->'items'),1,'own pending upload listed');
select is(jsonb_array_length(media_page('gallery')->'items'),0,'pending media not in the gallery');
select throws_ok($$select media_page('review')$$,'42501',null,'review requires administrator');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000301',true);
select is(whoami(),null,'unregistered users are not members');
select is(learning_snapshot(),null,'no learning data without membership');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
select is(jsonb_array_length(media_page('review','{"status":"pending"}')->'items'),1,'administrator reviews pending media');
select * from finish();
rollback;
