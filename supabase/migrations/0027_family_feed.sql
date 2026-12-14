-- One free plan. Serialize admissions per owner or circle, including link reactivation.
-- Existing circles and links keep working even if already over these limits.
create index if not exists circles_live_owner_idx on public.circles(owner_id) where deleted_at is null;
create or replace function public.check_circle_capacity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'circles' then
    if new.deleted_at is not null then return new; end if;
    if tg_op = 'UPDATE' and old.deleted_at is null and old.owner_id = new.owner_id then return new; end if;
    perform pg_advisory_xact_lock(hashtextextended('owner:' || new.owner_id::text, 0));
    if (select count(*) from public.circles where owner_id = new.owner_id and deleted_at is null) >= 10 then
      raise exception using errcode = 'P0010', message = 'circle limit reached';
    end if;
  else
    if new.revoked_at is not null or new.expires_at <= now() then return new; end if;
    if tg_op = 'UPDATE' and old.circle_id = new.circle_id and old.revoked_at is null and old.expires_at > now() then return new; end if;
    perform pg_advisory_xact_lock(hashtextextended('members:' || new.circle_id::text, 0));
    -- One place for the caregiver and 49 for current personal links.
    if (select count(*) from public.members where circle_id = new.circle_id and revoked_at is null and expires_at > now()) >= 49 then
      raise exception using errcode = 'P0050', message = 'member limit reached';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.check_circle_capacity() from public, anon, authenticated;
drop trigger if exists check_circle_capacity on public.circles;
create trigger check_circle_capacity before insert or update of deleted_at, owner_id on public.circles
  for each row execute function public.check_circle_capacity();
drop trigger if exists check_member_capacity on public.members;
create trigger check_member_capacity before insert or update of circle_id, revoked_at, expires_at on public.members
  for each row execute function public.check_circle_capacity();

-- Preserve existing restricted sharing choices (including calendar-only links).
-- Run this backfill only on the first installation, never over a later explicit choice.
do $$
begin
  if to_regclass('public.journal_posts') is null then
    update public.members set visibility = jsonb_set(visibility, '{hidden}', (visibility->'hidden') || '["updates"]'::jsonb)
    where jsonb_typeof(visibility->'hidden') = 'array' and visibility->'hidden' <> '[]'::jsonb
      and not ((visibility->'hidden') ? 'updates');
  end if;
end;
$$;

-- Null author_member_id means the caregiver. Inserts go through the server, which
-- identifies the author and wraps each photo's independent key before storing it.
create unique index if not exists members_circle_and_id on public.members(circle_id, id);
create table if not exists public.journal_posts (
  id uuid primary key,
  circle_id uuid not null references public.circles(id) on delete cascade,
  author_member_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  audience text not null check (audience in ('family','team')),
  body text not null check (length(body) <= 2000),
  mood text check (mood in ('Good','Mixed','Low')),
  symptoms text[] not null default '{}' check (cardinality(symptoms) <= 8),
  photo text check (length(photo) between 40 and 340000),
  photo_key text,
  has_photo boolean generated always as (photo is not null) stored,
  check ((photo is null) = (photo_key is null)),
  check (btrim(body) <> '' or mood is not null or cardinality(symptoms) > 0 or photo is not null),
  unique(circle_id, id),
  foreign key(circle_id, author_member_id) references public.members(circle_id, id) on delete cascade
);
create index if not exists journal_posts_recent on public.journal_posts(circle_id, created_at desc, id desc);

create table if not exists public.journal_replies (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null,
  post_id uuid not null,
  author_member_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  body text not null check (length(btrim(body)) between 1 and 1000),
  foreign key(circle_id, post_id) references public.journal_posts(circle_id, id) on delete cascade,
  foreign key(circle_id, author_member_id) references public.members(circle_id, id) on delete cascade
);
create index if not exists journal_replies_thread on public.journal_replies(circle_id, post_id, created_at);

alter table public.journal_posts enable row level security;
alter table public.journal_replies enable row level security;
revoke all on public.journal_posts, public.journal_replies from public, anon, authenticated;
grant select, delete on public.journal_posts, public.journal_replies to authenticated;
grant select, insert, delete on public.journal_posts, public.journal_replies to service_role;
drop policy if exists journal_owner on public.journal_posts;
create policy journal_owner on public.journal_posts to authenticated using (public.is_circle_owner(circle_id) and public.is_circle_caregiver(circle_id));
drop policy if exists journal_owner on public.journal_replies;
create policy journal_owner on public.journal_replies to authenticated using (public.is_circle_owner(circle_id) and public.is_circle_caregiver(circle_id));
