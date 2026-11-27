-- New rewards apply to future completions; existing XP and visibility are preserved.
update app_settings set value='{"xp_exam_50":20,"xp_exam_65":50,"xp_exam_90":120}'::jsonb||value;
alter table game_sessions add column completed_at timestamptz;
update game_sessions s set completed_at=coalesce((select max(a.created_at) from question_attempts a where a.session_id=s.id),s.created_at) where complete;
create index completed_exams_idx on game_sessions(user_id,completed_at desc) where complete and mode='exam';
create or replace function public.submit_game_answer(p_user uuid,p_session uuid,p_index integer,p_answer text,p_request uuid,p_skip boolean default false) returns jsonb language plpgsql security definer set search_path=public as $$
declare s game_sessions%rowtype; pr profiles%rowtype;q jsonb;old_response jsonb;response jsonb;attempt integer;global_attempt integer;ok boolean;retry boolean;next_index integer;points integer:=0;previous_points integer:=0;target_points integer:=0;bonus integer:=0;total integer;correct_count integer:=0;accuracy integer;prog jsonb;review jsonb:='[]';studied jsonb;mistakes jsonb;item jsonb;person_id text;k text;first_ok boolean;v integer;i integer;aid text;goals integer[];vals integer[];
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
 select count(*)+1 into global_attempt from question_attempts qa join game_sessions gs on gs.id=qa.session_id where qa.user_id=p_user and qa.question_key=q->>'key' and not qa.skipped and gs.mode<>'exam';
 if not p_skip then attempt=attempt+1;end if;
 if ok and s.mode<>'exam' then
  if s.mode='mistakes' and attempt=1 and (pr.progress->'mistakes') ? (q->>'key') then
   -- The profile lock serializes sessions. Recovery only pays the missing difference.
   select coalesce(sum(amount),0) into previous_points from xp_ledger
    where user_id=p_user and event_key='question:'||(q->>'key');
   target_points=coalesce((s.settings->>'xp_first')::integer,10);
   points=greatest(target_points-previous_points,0);
   if points>0 then
    insert into xp_ledger(user_id,event_key,amount,session_id)
     values(p_user,'question:'||(q->>'key'),target_points,s.id)
     on conflict(user_id,event_key) do update set amount=excluded.amount;
    update profiles set xp=xp+points where id=p_user;
   end if;
  else
   points=award_xp(p_user,'question:'||(q->>'key'),case when global_attempt=1 then coalesce((s.settings->>'xp_first')::integer,10) when global_attempt=2 then least(coalesce((s.settings->>'xp_second')::integer,5),coalesce((s.settings->>'xp_first')::integer,10)) else 0 end,s.id);
  end if;
 end if;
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
  if s.mode='lesson' and s.lesson_id is not null then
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
   if correct_count*100>=total*50 then
    bonus=bonus+award_xp(p_user,'exam:'||s.id,
     case when correct_count=total then coalesce((s.settings->>'xp_exam_perfect')::integer,150)
      when correct_count*100>=total*90 then coalesce((s.settings->>'xp_exam_90')::integer,120)
      when correct_count*100>=total*80 then coalesce((s.settings->>'xp_exam')::integer,100)
      when correct_count*100>=total*65 then coalesce((s.settings->>'xp_exam_65')::integer,50)
      else coalesce((s.settings->>'xp_exam_50')::integer,20) end,s.id);
   end if;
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
 update game_sessions set index=next_index,attempts=s.attempts,answers=s.answers,earned=s.earned,complete=next_index=total,completed_at=case when next_index=total then now() else null end,result=s.result where id=s.id;
 insert into question_attempts(id,user_id,session_id,question_key,question_index,answer,correct,skipped,response) values(p_request,p_user,s.id,q->>'key',p_index,p_answer,ok,p_skip,response);
 return response;
end;$$;

-- Only explicitly visible profiles are exposed. No account credentials or login names.
create view ranking_entries as
select p.id,p.nickname,p.xp,
 case when (p.progress->>'total')::integer>0 then round((p.progress->>'correct')::numeric*100/(p.progress->>'total')::integer)::integer else 0 end accuracy,
 row_number() over(order by p.xp desc,case when (p.progress->>'total')::integer>0 then (p.progress->>'correct')::numeric/(p.progress->>'total')::integer else 0 end desc,p.created_at,p.id) rank,
 exams.exam_accuracy,exams.exam_count
from profiles p
cross join lateral (
 select round(avg(recent.accuracy))::integer exam_accuracy,count(*)::integer exam_count
 from (select (s.result->>'accuracy')::integer accuracy from game_sessions s
 where s.user_id=p.id and s.mode='exam' and s.complete
 order by s.completed_at desc,s.id desc limit 5) recent
) exams
where p.public_ranking and not p.blocked;
drop function public.get_leaderboard(integer,integer);
drop function public.my_rank(uuid);
create function public.get_leaderboard(p_offset integer default 0,p_limit integer default 20)
returns table(id uuid,nickname text,xp integer,accuracy integer,rank bigint,exam_accuracy integer,exam_count integer)
language sql stable security definer set search_path=public as $$
select * from ranking_entries order by rank offset greatest(p_offset,0) limit least(greatest(p_limit,1),50);$$;
create function public.my_rank(p_user uuid)
returns table(id uuid,nickname text,xp integer,accuracy integer,rank bigint,exam_accuracy integer,exam_count integer)
language sql stable security definer set search_path=public as $$select * from ranking_entries where id=p_user;$$;
revoke all on ranking_entries from public;
revoke all on function public.get_leaderboard(integer,integer),public.my_rank(uuid) from public;