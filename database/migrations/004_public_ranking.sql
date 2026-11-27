-- All active non-admin accounts participate, regardless of legacy visibility flags.
alter table profiles alter column public_ranking set default true;
create or replace view ranking_entries as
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
where not p.blocked and not exists(select 1 from admin_members a where a.user_id=p.id);
