-- Standalone PostgreSQL schema. Database credentials stay on the application server.

create table public.accounts(id uuid primary key default gen_random_uuid(),login text not null unique check(login=lower(login) and login ~ '^[a-z0-9_.-]{3,32}$'),password_hash text not null,created_at timestamptz not null default now());
create table public.profiles (
 id uuid primary key references public.accounts on delete cascade,
 nickname text not null default 'Новый участник' check (length(nickname) between 2 and 30 and nickname !~ '[<>]'),
 public_ranking boolean not null default false, blocked boolean not null default false,
 xp integer not null default 0 check(xp>=0),
 progress jsonb not null default '{"lessons":[],"perfect":[],"studied":[],"correct":0,"total":0,"mistakes":{},"history":[],"exam_best":0,"achievement_dates":{}}',
 created_at timestamptz not null default now()
);
create table public.admin_members(user_id uuid primary key references public.accounts on delete cascade);
create table public.sections(id uuid primary key default gen_random_uuid(),slug text unique not null,title text not null,description text not null default '',icon text not null default 'landmark',color text not null default '#1456cc',sort_order integer not null default 0,published boolean not null default false,created_at timestamptz not null default now());
create table public.people(id uuid primary key default gen_random_uuid(),first_name text not null,last_name text not null,patronymic text not null default '',role text not null,department text not null default '',section_id uuid not null references public.sections,photo_url text not null default '',focus_x integer not null default 50 check(focus_x between 0 and 100),focus_y integer not null default 50 check(focus_y between 0 and 100),bio text not null default '',source text not null default '',published boolean not null default false,archived boolean not null default false,demo boolean not null default false,sort_order integer not null default 0,created_at timestamptz not null default now());
create table public.lessons(id uuid primary key default gen_random_uuid(),slug text not null,section_id uuid not null references public.sections,title text not null,description text not null default '',person_ids uuid[] not null default '{}',question_count integer not null default 10 check(question_count between 1 and 100),types text[] not null default '{name,role}',sort_order integer not null default 0,published boolean not null default false,unlocked boolean not null default false,created_at timestamptz not null default now(),unique(section_id,slug));
create table public.app_settings(id integer primary key check(id=1),value jsonb not null default '{}');
insert into public.app_settings values(1,'{}');
create table public.game_sessions(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles on delete cascade,mode text not null check(mode in ('lesson','practice','mistakes','exam')),lesson_id uuid references public.lessons on delete set null,questions jsonb not null,public_questions jsonb not null,settings jsonb not null,index integer not null default 0,answers jsonb not null default '{}',attempts jsonb not null default '{}',complete boolean not null default false,result jsonb,total_lessons integer not null default 0,earned integer not null default 0,created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '7 days');
create table public.question_attempts(id uuid primary key,user_id uuid not null references public.profiles on delete cascade,session_id uuid not null references public.game_sessions on delete cascade,question_key text not null,question_index integer not null,answer text not null,correct boolean not null,skipped boolean not null default false,response jsonb not null,created_at timestamptz not null default now());
create table public.xp_ledger(id bigint generated always as identity primary key,user_id uuid not null references public.profiles on delete cascade,event_key text not null,amount integer not null check(amount>=0),session_id uuid references public.game_sessions on delete set null,created_at timestamptz not null default now(),unique(user_id,event_key));
create table public.lesson_completions(user_id uuid references public.profiles on delete cascade,lesson_id uuid references public.lessons on delete cascade,perfect boolean not null default false,created_at timestamptz not null default now(),primary key(user_id,lesson_id));
create table public.audit_log(id bigint generated always as identity primary key,actor uuid references public.accounts on delete set null,action text not null,entity text not null,payload jsonb not null default '{}',created_at timestamptz not null default now());
create table public.rate_limits(user_id uuid references public.profiles on delete cascade,action text,minute timestamptz,count integer not null,primary key(user_id,action));
create index people_section_idx on public.people(section_id,published,archived);
create index lessons_section_idx on public.lessons(section_id,sort_order);
create index sessions_user_idx on public.game_sessions(user_id,created_at desc);
create index attempts_question_idx on public.question_attempts(user_id,question_key);
create index rank_xp_idx on public.profiles(xp desc) where public_ranking and not blocked;
create index xp_user_idx on public.xp_ledger(user_id,created_at desc);
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$begin insert into profiles(id) values(new.id);return new;end;$$;
create trigger auth_user_created after insert on public.accounts for each row execute function public.handle_new_user();
create or replace function public.consume_rate_limit(p_user uuid,p_action text,p_limit integer) returns boolean language plpgsql security definer set search_path=public as $$
declare n integer;begin
 insert into rate_limits values(p_user,p_action,date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set minute=excluded.minute,count=case when rate_limits.minute=excluded.minute then rate_limits.count+1 else 1 end returning count into n;
 return n<=p_limit;end;$$;
create or replace function public.award_xp(p_user uuid,p_key text,p_amount integer,p_session uuid) returns integer language plpgsql security definer set search_path=public as $$declare n integer;begin
 insert into xp_ledger(user_id,event_key,amount,session_id) values(p_user,p_key,p_amount,p_session) on conflict(user_id,event_key) do nothing;
 get diagnostics n=row_count;if n=1 then update profiles set xp=xp+p_amount where id=p_user;return p_amount;end if;return 0;end;$$;
create or replace function public.submit_game_answer(p_user uuid,p_session uuid,p_index integer,p_answer text,p_request uuid,p_skip boolean default false) returns jsonb language plpgsql security definer set search_path=public as $$
declare s game_sessions%rowtype; pr profiles%rowtype;q jsonb;old_response jsonb;response jsonb;attempt integer;global_attempt integer;ok boolean;retry boolean;next_index integer;points integer:=0;bonus integer:=0;total integer;correct_count integer:=0;accuracy integer;prog jsonb;review jsonb:='[]';studied jsonb;mistakes jsonb;item jsonb;person_id text;k text;first_ok boolean;v integer;i integer;aid text;goals integer[];vals integer[];
begin
 -- Serializes all scoring for one account, including concurrent tabs/sessions.
 select * into pr from profiles where id=p_user for update;
 if not found or pr.blocked then raise exception 'forbidden';end if;
 select qa.response into old_response from question_attempts qa where qa.id=p_request and qa.user_id=p_user and qa.session_id=p_session;
 if found then return old_response;end if;
 select * into s from game_sessions where id=p_session and user_id=p_user for update;
 if not found or s.complete or s.expires_at<now() or s.index<>p_index then raise exception 'invalid session state';end if;
 q=s.questions->p_index;total=jsonb_array_length(s.questions);attempt=coalesce((s.attempts->>p_index::text)::integer,0);
 if p_skip and attempt=0 then raise exception 'cannot skip before attempting';end if;
 if not p_skip and q->>'type'<>'matching' and not exists(select 1 from jsonb_array_elements(q->'options') o where o->>'id'=p_answer) then raise exception 'invalid option';end if;
 ok=not p_skip and p_answer=q->>'answer';retry=not ok and not p_skip and s.mode<>'exam';
 select count(*)+1 into global_attempt from question_attempts where user_id=p_user and question_key=q->>'key' and not skipped;
 if not p_skip then attempt=attempt+1;end if;
 if ok and s.mode<>'exam' then points=award_xp(p_user,'question:'||(q->>'key'),case when global_attempt=1 then coalesce((s.settings->>'xp_first')::integer,10) when global_attempt=2 then coalesce((s.settings->>'xp_second')::integer,5) else 0 end,s.id);end if;
 next_index=case when retry then p_index else p_index+1 end;
 s.attempts=jsonb_set(s.attempts,array[p_index::text],to_jsonb(attempt),true);
 s.answers=jsonb_set(s.answers,array[p_index::text],jsonb_build_object('correct',ok,'first',ok and attempt=1),true);
 s.earned=s.earned+points;
 response=jsonb_build_object('xp',points,'next',next_index,'finished',next_index=total,'retry',retry);
 if s.mode<>'exam' then response=response||jsonb_build_object('correct',ok,'answer',q->>'answer','explanation',q->>'explanation');end if;
 if next_index=total then
  prog=pr.progress;studied=prog->'studied';mistakes=prog->'mistakes';
  for i in 0..total-1 loop
   item=s.questions->i;k=item->>'key';first_ok=coalesce((s.answers->i::text->>'first')::boolean,false);
   if first_ok then correct_count=correct_count+1;end if;
   if coalesce((s.answers->i::text->>'correct')::boolean,false) then
    for person_id in select jsonb_array_elements_text(item->'person_ids') loop if not studied ? person_id then studied=studied||to_jsonb(person_id);end if;end loop;
   end if;
   if first_ok then if mistakes ? k then v=(mistakes->>k)::integer+1;if v>=2 then mistakes=mistakes-k;else mistakes=jsonb_set(mistakes,array[k],to_jsonb(v));end if;end if;
   else mistakes=jsonb_set(mistakes,array[k],'0',true);end if;
   review=review||jsonb_build_array(jsonb_build_object('prompt',item->>'prompt','explanation',item->>'explanation','correct',first_ok));
  end loop;
  accuracy=round(correct_count*100.0/total);
  prog=jsonb_set(prog,'{studied}',studied);prog=jsonb_set(prog,'{mistakes}',mistakes);
  prog=jsonb_set(prog,'{total}',to_jsonb((prog->>'total')::integer+total));prog=jsonb_set(prog,'{correct}',to_jsonb((prog->>'correct')::integer+correct_count));
  if s.lesson_id is not null then
   if not (prog->'lessons') ? s.lesson_id::text then prog=jsonb_set(prog,'{lessons}',(prog->'lessons')||to_jsonb(s.lesson_id::text));end if;
   bonus=bonus+award_xp(p_user,'lesson:'||s.lesson_id,coalesce((s.settings->>'xp_lesson')::integer,20),s.id);
   if correct_count=total then
    if not (prog->'perfect') ? s.lesson_id::text then prog=jsonb_set(prog,'{perfect}',(prog->'perfect')||to_jsonb(s.lesson_id::text));end if;
    bonus=bonus+award_xp(p_user,'perfect:'||s.lesson_id,coalesce((s.settings->>'xp_perfect')::integer,30),s.id);
   end if;
   insert into lesson_completions(user_id,lesson_id,perfect) values(p_user,s.lesson_id,correct_count=total) on conflict(user_id,lesson_id) do update set perfect=lesson_completions.perfect or excluded.perfect;
  end if;
  if s.mode='exam' then
   prog=jsonb_set(prog,'{exam_best}',to_jsonb(greatest((prog->>'exam_best')::integer,accuracy)));
   if accuracy>=80 then bonus=bonus+award_xp(p_user,'exam:first-pass',coalesce((s.settings->>'xp_exam')::integer,100),s.id);end if;
  end if;
  select coalesce(jsonb_agg(x),'[]') into item from (select value x from jsonb_array_elements(jsonb_build_array(jsonb_build_object('date',now(),'title',case when s.mode='exam' then 'Проверка знаний' when s.lesson_id is not null then 'Учебный урок' else 'Свободная тренировка' end,'accuracy',accuracy,'mode',s.mode))||(prog->'history')) limit 100) h;
  prog=jsonb_set(prog,'{history}',item);
  goals=array[1,5,1,10,90,s.total_lessons];vals=array[jsonb_array_length(prog->'lessons'),jsonb_array_length(prog->'lessons'),jsonb_array_length(prog->'perfect'),jsonb_array_length(studied),(prog->>'exam_best')::integer,jsonb_array_length(prog->'lessons')];
  i=1;foreach aid in array array['first','expert','perfect','explorer','exam','encyclopedia'] loop
   if goals[i]>0 and vals[i]>=goals[i] and not (prog->'achievement_dates') ? aid then prog=jsonb_set(prog,array['achievement_dates',aid],to_jsonb(now()),true);end if;i=i+1;
  end loop;
  update profiles set progress=prog where id=p_user;
  s.earned=s.earned+bonus;
  s.result=jsonb_build_object('total',total,'correct',correct_count,'accuracy',accuracy,'xp',s.earned,'people',(select count(distinct pid) from jsonb_array_elements(s.questions) z cross join lateral jsonb_array_elements_text(z->'person_ids') pid),'review',review);
 end if;
 update game_sessions set index=next_index,attempts=s.attempts,answers=s.answers,earned=s.earned,complete=next_index=total,result=s.result where id=s.id;
 insert into question_attempts(id,user_id,session_id,question_key,question_index,answer,correct,skipped,response) values(p_request,p_user,s.id,q->>'key',p_index,p_answer,ok,p_skip,response);
 return response;
end;$$;
create or replace function public.get_leaderboard(p_offset integer default 0,p_limit integer default 20) returns table(id uuid,nickname text,xp integer,accuracy integer,rank bigint) language sql stable security definer set search_path=public as $$
 select r.id,r.nickname,r.xp,r.accuracy,r.rank from (select p.id,p.nickname,p.xp,case when (progress->>'total')::integer>0 then round((progress->>'correct')::numeric*100/(progress->>'total')::integer)::integer else 0 end accuracy,row_number() over(order by p.xp desc,case when (progress->>'total')::integer>0 then (progress->>'correct')::numeric/(progress->>'total')::integer else 0 end desc,p.created_at,p.id) rank from profiles p where public_ranking and not blocked) r order by r.rank offset greatest(p_offset,0) limit least(greatest(p_limit,1),50);$$;
create or replace function public.my_rank(p_user uuid) returns table(id uuid,nickname text,xp integer,accuracy integer,rank bigint) language sql stable security definer set search_path=public as $$select * from (select p.id,p.nickname,p.xp,case when (progress->>'total')::integer>0 then round((progress->>'correct')::numeric*100/(progress->>'total')::integer)::integer else 0 end accuracy,row_number() over(order by p.xp desc,case when (progress->>'total')::integer>0 then (progress->>'correct')::numeric/(progress->>'total')::integer else 0 end desc,p.created_at,p.id) rank from profiles p where public_ranking and not blocked) ranked where id=p_user;$$;

create unique index only_one_owner on public.admin_members ((true));
create table public.auth_sessions(token_hash text primary key,user_id uuid not null references public.accounts on delete cascade,expires_at timestamptz not null,created_at timestamptz not null default now());
create index auth_sessions_user_idx on public.auth_sessions(user_id);
create table public.auth_limits(key text primary key,window_start timestamptz not null default now(),attempts integer not null default 1);
create table public.uploads(id uuid primary key default gen_random_uuid(),content bytea not null,content_type text not null default 'image/webp',created_at timestamptz not null default now());
revoke all on all tables in schema public from public;
revoke execute on all functions in schema public from public;
