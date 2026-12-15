-- Run in the private Supabase SQL editor as an administrator. No schema changes,
-- new identifiers or third-party events. One row per UTC signup week.
-- Counts reflect surviving, non-deleted circles. Opening an invitation means
-- the helper actually visited the circle. The same member is counted only once.
-- A return means a recorded action, post or reply on or after day two, or a
-- helper visit at least 24 hours after that helper was invited. This is a
-- measure of continued circle use, not a count of distinct returning users.
with cohorts as (
  select date_trunc('week', c.created_at at time zone 'UTC')::date as week,
         c.created_at <= now() - interval '24 hours' as eligible,
         m.invites, m.opened,
         exists (select 1 from public.journal_posts p where p.circle_id = c.id) as shared,
         m.returned
         or exists (select 1 from public.activity a where a.circle_id = c.id
                    and a.at >= c.created_at + interval '24 hours')
         or exists (select 1 from public.journal_posts p where p.circle_id = c.id
                    and p.created_at >= c.created_at + interval '24 hours')
         or exists (select 1 from public.journal_replies r where r.circle_id = c.id
                    and r.created_at >= c.created_at + interval '24 hours') as continued
  from public.circles c
  cross join lateral (
    select count(*) as invites, count(last_seen_at) as opened,
           coalesce(bool_or(last_seen_at >= created_at + interval '24 hours'), false) as returned
    from public.members where circle_id = c.id
  ) m
  where c.deleted_at is null
)
select week, count(*) as circles_started, sum(invites) as invitations_created,
       sum(opened) as invitations_opened, count(*) filter (where opened > 0) as circles_with_helpers,
       count(*) filter (where shared) as circles_with_posts,
       count(*) filter (where eligible) as circles_at_least_one_day_old,
       count(*) filter (where eligible and continued) as circles_used_again
from cohorts group by week order by week desc;
