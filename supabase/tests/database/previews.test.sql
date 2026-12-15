begin;
select plan(5);
insert into media_files(id,uploader,uploader_name,team_id,company_id,week,taken_on,name,mime,size,fingerprint,provider,remote_id,upload)
values ('00000000-0000-4000-8000-0000000000aa','00000000-0000-4000-8000-000000000001','x',1,1,1,current_date,'a.heic','image/heic',10,repeat('e',64),'mock','uploads/aa','stored');
insert into storage.objects(bucket_id,name) values ('thumbs','t/00000000-0000-4000-8000-0000000000aa.jpg');
set local role service_role;
select throws_ok($$select media_derived('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-0000000000aa',true,true)$$,'42501',null,'only the uploader attaches derivatives');
select ok(media_derived('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000aa',true,true),'uploader attaches derivatives');
select is((select thumb::text||preview::text from media_files where id='00000000-0000-4000-8000-0000000000aa'),'truefalse','a missing preview object is not recorded');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select throws_ok($$select media_derived(auth.uid(),'00000000-0000-4000-8000-0000000000aa',true,true)$$,'42501',null,'clients cannot call it directly');
select throws_ok('update media_files set thumb=true','42501',null,'no direct writes');
select * from finish();
rollback;
