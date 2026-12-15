create table public.notes(
 owner_id uuid references public.profiles on delete cascade,
 kind text check(kind in ('day','week')), on_date date,
 body text not null check(char_length(body)<=20000),
 adjustments jsonb not null default '[]' check(jsonb_typeof(adjustments)='array' and jsonb_array_length(adjustments)<=100 and pg_column_size(adjustments)<100000),
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 primary key(owner_id,on_date,kind),
 check(kind='day' or (extract(dow from on_date)=0 and adjustments='[]'::jsonb))
);
alter table public.notes enable row level security;
revoke all on public.notes from anon,authenticated;
grant select on public.notes to authenticated;
create policy private_read on public.notes for select to authenticated
 using(owner_id=(select auth.uid()) and (select app_private.me()) is not null);

-- A zero revision means the client has never seen a draft. Never upsert over a concurrent insert.
create function public.save_note(note_kind text,day_key date,expected int,content text,changes jsonb)
returns int language plpgsql security definer set search_path='' as $$
declare saved int;
begin
 if app_private.me() is null then raise insufficient_privilege; end if;
 if expected=0 then
  insert into public.notes(owner_id,kind,on_date,body,adjustments)
  values(auth.uid(),note_kind,day_key,content,changes) on conflict do nothing returning revision into saved;
 else
  update public.notes set body=content,adjustments=changes,revision=revision+1,updated_at=now()
  where owner_id=auth.uid() and kind=note_kind and on_date=day_key and revision=expected returning revision into saved;
 end if;
 return coalesce(saved,0);
end $$;
revoke all on function public.save_note(text,date,int,text,jsonb) from public,anon;
grant execute on function public.save_note(text,date,int,text,jsonb) to authenticated;
