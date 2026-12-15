-- A null timestamp means off. Existing subscribers keep their previous choices.
-- The app sets the timestamp on opt-in so old posts never become new alerts.
alter table public.notify_settings add column if not exists feed_since timestamptz;

alter table public.notify_sent drop constraint if exists notify_sent_kind_check;
alter table public.notify_sent add constraint notify_sent_kind_check
  check (kind in ('changes', 'appointments', 'reminders', 'needs_someone', 'medicines', 'feed'));

create index if not exists notify_sent_feed_recent on public.notify_sent (circle_id, sent_at)
  where kind = 'feed';
