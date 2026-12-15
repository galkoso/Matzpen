begin;
select plan(3);
insert into storage.objects(bucket_id,name,created_at) values ('learning','incoming/old.pdf',now()-interval '2 days'),('learning','incoming/new.pdf',now()),
 ('learning','files/kept.pdf',now()-interval '2 days'),('media','uploads/stray',now()-interval '2 days'),('thumbs','t/00000000-0000-4000-8000-000000000000.jpg',now()-interval '2 days');
select is(upload_orphans(),'{"media":["uploads/stray"],"learning":["incoming/old.pdf"],"thumbs":["t/00000000-0000-4000-8000-000000000000.jpg"]}'::jsonb,'only abandoned uploads older than a day');
set local role authenticated;
select throws_ok('select upload_orphans()','42501',null,'clients cannot list storage');
reset role;
set local role service_role;
select lives_ok('select upload_orphans()','maintenance worker can list');
select * from finish();
rollback;
