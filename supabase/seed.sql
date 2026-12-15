-- Local sandbox only. The password is shared by fictional local identities.
set timezone='Asia/Jerusalem';
insert into courses values(1,current_date-24,current_date+66);
insert into battalions values(1,'גדוד הדגמה',1);
insert into companies(name,color) values ('ארבל','#e14346'),('בנטל','#facc15'),('גולן','#15805e'),('דותן','#3566df'),('הראל','#ffffff');
insert into teams(name,company_id) select 'צוות '||n,1+(n-1)*5/21 from generate_series(1,21)n;
insert into positions(name) select 'קצין '||x from unnest(array['הדרכה','לוגיסטיקה','סימולציות','דיגיטל','אימון גופני','חינוך','בטיחות','אימונים בשטח','מנהלות'])x;
with pw as materialized (select extensions.crypt('fictional-local-only',extensions.gen_salt('bf')) val)
insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
select '00000000-0000-0000-0000-000000000000',('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'authenticated','authenticated','demo'||n||'@example.test',pw.val,now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','' from generate_series(1,301)n,pw;
insert into auth.identities(user_id,provider_id,identity_data,provider,created_at,updated_at)
select id,id::text,jsonb_build_object('sub',id,'email',email,'email_verified',true),'email',now(),now() from auth.users where email like 'demo%@example.test';
insert into profiles select id,(array['נועה','איתי','יעל','עומר','גל','אביב','רוני','טל','אורי','איילה','שיר','אופק','אור','עדן','זיו','ליה','תמר','אריאל','נועם','יובל'])[(n-1)%20+1],(array['כהן','שחר','ברק','לביא','אלון','רז','ניצן','גפן','לוי','גבאי','רוזן','סלע','דגן','כרמי','גלילי','בירן','אדר'])[(n-1)%17+1],case when n<=4 then 1 else (n-4)%21+1 end,true from (select id,row_number() over(order by id)::int n from auth.users where email like 'demo%@example.test')u where n<=300;
insert into user_roles select id,case email when 'demo2@example.test' then 'manager' when 'demo3@example.test' then 'deputy' else 'admin' end from auth.users where email in ('demo2@example.test','demo3@example.test','demo4@example.test');
insert into user_positions select id,1,'team' from profiles where first_name='נועה';
insert into work_items(kind,title,description,instructions,url) values
('task','הכנה למפגש הצוות','לקראת המפגש הקרוב','בחרו נושא אחד שתרצו להעלות והכינו שתי שאלות לדיון.',null),
('task','עדכון פרטים אישיים','בדיקת שיוך ותפקידים','פתחו את הפרופיל ובדקו את התפקידים שלכם.',null),
('assignment','סיכום שבוע למידה','מבט על השבוע האחרון','כתבו שלוש נקודות שלמדתם השבוע ודוגמה ליישום.',null),
('assignment','קריאת רקע למפגש','עבודת צוות','קראו את חומר הרקע והכינו שאלה אחת למפגש.','https://he.wikipedia.org/wiki/עבודת_צוות');
insert into deadlines select w.id,t.id,current_date+time '18:00'+(case when title like 'עדכון%' then -1 when kind='task' then 0 when title like 'סיכום%' then 1 else 3 end)*interval '1 day'+(t.id-1)*interval '15 minutes' from work_items w cross join teams t;
insert into experiences(title,objectives,instructions,notes) values ('הנחיית דיון קבוצתי','תרגול הקשבה והובלת דיון','בחרו נושא, הגדירו שאלה פתוחה והזמינו את חברי הצוות לשתף.','הקדישו את חמש הדקות האחרונות לסיכום.'),('עמידה מול קהל','תרגול הצגה ברורה ותמציתית','הכינו הרצאה קצרה בנושא לבחירתכם.','משך ההצגה עד חמש דקות.');
insert into events(team_id,company_id,title,location,starts,ends)
select u.t,u.c,e.title,e.place,current_date+d+e.s,current_date+d+e.f
from generate_series(-10,20)d cross join (select id t,null::int c from teams union all select null,id from companies)u
join (values (true,'פתיחת יום','רחבת המפגש',time '07:30',time '08:00'),(false,'סדנת עבודת צוות','חדר צוות',time '08:15',time '10:00'),(true,'הרצאת אורח','אולם מרכזי',time '10:15',time '11:45'),(false,'הפסקת צהריים','חדר אוכל',time '12:00',time '13:00'),(false,'למידה בקבוצות','מרחב למידה',time '13:15',time '15:30'),(true,'מפגש פלוגתי','אולם מרכזי',time '15:15',time '16:30'),(false,'סיכום יום','חדר צוות',time '17:00',time '17:30')) e(company,title,place,s,f) on e.company=(u.c is not null);
insert into publishers values('00000000-0000-4000-8000-000000000004','battalion:1'),('00000000-0000-4000-8000-000000000004','team:1');
insert into announcements(audience,author,author_name,title,body,important,visible,published_at)
select a,u::uuid,p.first_name||' '||p.last_name,t,b,i,true,now()-h*interval '1 hour' from (values
 ('battalion:1','00000000-0000-4000-8000-000000000004','ברוכים הבאים למצפן','כאן יפורסמו הודעות הגדוד, הפלוגה והצוות. הודעות חשובות יופיעו גם בדף הבית.',true,30),
 ('team:1','00000000-0000-4000-8000-000000000004','שינוי חדר למפגש הצוות','מפגש הצוות מחר יתקיים בחדר 4 במקום בחדר הצוות.',false,3)
) v(a,u,t,b,i,h) join profiles p on p.id=v.u::uuid;
with p as (insert into knowledge_packages(week,title,description,published) values
 (1,'פתיחת הקורס','חומרי היכרות לשבוע הראשון.',true),(2,'עבודת צוות','רקע וכלים להובלת צוות.',true) returning id,week)
insert into learning_resources(package_id,week,title,description,kind,url,published)
select p.id,p.week,r.title,r.description,r.kind,r.url,true from p join (values
 (1,'מבוא לעבודת צוות','קריאת רקע קצרה.','reading','https://he.wikipedia.org/wiki/עבודת_צוות'),
 (2,'מנהיגות','סקירה כללית.','link','https://he.wikipedia.org/wiki/מנהיגות'),
 (2,'הקשבה פעילה','כלים לשיחה אפקטיבית.','reading','https://he.wikipedia.org/wiki/הקשבה_פעילה')
) r(w,title,description,kind,url) on r.w=p.week;
