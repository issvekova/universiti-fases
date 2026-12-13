-- Additive migration: preserve people, uploaded photos, progress and XP.
alter table people add column gender text not null default 'auto'
  check (gender in ('auto', 'male', 'female'));

-- Keep awards inside the same transaction as the existing scoring function.
create function public.extend_achievements() returns trigger
language plpgsql set search_path=public as $$
declare aid text; i integer:=1; vals integer[]; goals integer[]:=array[25,50,100,100];
begin
  if new.progress is null then return new; end if;
  new.progress=jsonb_set(new.progress,'{achievement_dates}',coalesce(new.progress->'achievement_dates','{}'::jsonb));
  vals=array[
    jsonb_array_length(coalesce(new.progress->'studied','[]'::jsonb)),
    jsonb_array_length(coalesce(new.progress->'studied','[]'::jsonb)),
    coalesce((new.progress->>'correct')::integer,0),
    coalesce((new.progress->>'exam_best')::integer,0)
  ];
  foreach aid in array array['circle25','circle50','correct100','exam100'] loop
    if vals[i]>=goals[i] and not (new.progress->'achievement_dates') ? aid then
      new.progress=jsonb_set(new.progress,array['achievement_dates',aid],to_jsonb(now()),true);
    end if;
    i=i+1;
  end loop;
  return new;
end;$$;
create trigger extend_profile_achievements before insert or update of progress on profiles
for each row execute function public.extend_achievements();
revoke all on function public.extend_achievements() from public;
-- Existing users receive qualifying new awards without replaying old lessons.
update profiles set progress=progress;
