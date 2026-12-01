-- Notifications on phones and computers (the Home Screen app, and browsers that allow them).
--
-- notify_devices: one row per device that turned notifications on, per circle. The browser's push
--   address (endpoint) and the two keys it gave for encrypting what is sent. A row belongs to the
--   caregiver (user_id, no member) or to one person's row in members (member_id), and records how
--   that device opened the circle: with the person's link (link_tag, the first characters of the
--   link's hash) or signed in with the account the link is saved to (user_id). The server checks
--   that again at every send, as it does on every page (lib/helper-actor.ts).
-- notify_settings: per person, per circle. Everything on or off, each kind on or off, and quiet
--   hours. Medicine times start off; the rest start on.
-- notify_sent: what was sent to whom. A send is claimed here first (the primary key), so a timed
--   run that happens twice never sends the same thing twice.
--
-- Rows go:
-- - when a circle is deleted (right away, not only when it is erased 30 days later);
-- - when a person's link is turned off;
-- - a device's row when its way in stops working: a new link for the person, or their link being
--   saved to an account or that tie undone;
-- - when the push service says a device is gone (the server deletes it).
--
-- Row security (docs/decisions/0004-rls-hybrid.md): the caregiver reads and writes only their own
-- devices and settings, in circles they run. People with a link go through the server after the
-- permission check. Nobody but the server reads or writes notify_sent.
--
-- Runs after 0025. 0001-0025 are not modified. Only adds things. Safe to re-run.

create table if not exists public.notify_devices (
  id           uuid primary key default gen_random_uuid(),
  circle_id    uuid not null references public.circles (id) on delete cascade,
  member_id    uuid references public.members (id) on delete cascade,
  user_id      uuid references auth.users (id) on delete cascade,
  link_tag     text check (char_length(link_tag) between 8 and 64),
  endpoint     text not null check (char_length(endpoint) between 20 and 1000 and endpoint like 'https://%'),
  p256dh       text not null check (char_length(p256dh) between 20 and 200),
  auth         text not null check (char_length(auth) between 8 and 100),
  time_zone    text check (char_length(time_zone) <= 64),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- The caregiver: their account, no link. A person: their row, and exactly one way in.
  constraint notify_devices_who check (
    (member_id is null and user_id is not null and link_tag is null)
    or (member_id is not null and ((user_id is null) <> (link_tag is null)))
  ),
  constraint notify_devices_one_per_circle unique (circle_id, endpoint)
);

create index if not exists notify_devices_member_idx on public.notify_devices (member_id) where member_id is not null;
create index if not exists notify_devices_user_idx on public.notify_devices (user_id) where user_id is not null;
create index if not exists notify_devices_endpoint_idx on public.notify_devices (endpoint);

create table if not exists public.notify_settings (
  id            uuid primary key default gen_random_uuid(),
  circle_id     uuid not null references public.circles (id) on delete cascade,
  member_id     uuid references public.members (id) on delete cascade,
  user_id       uuid references auth.users (id) on delete cascade,
  enabled       boolean not null default true,
  changes       boolean not null default true,
  appointments  boolean not null default true,
  reminders     boolean not null default true,
  needs_someone boolean not null default true,
  medicines     boolean not null default false,
  quiet_start   text default '21:00' check (quiet_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  quiet_end     text default '07:00' check (quiet_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  -- When they last turned notifications on. Nothing from before then is sent.
  turned_on_at  timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint notify_settings_who check ((member_id is null) <> (user_id is null)),
  constraint notify_settings_quiet check ((quiet_start is null) = (quiet_end is null)),
  constraint notify_settings_one unique nulls not distinct (circle_id, user_id, member_id)
);

create index if not exists notify_settings_member_idx on public.notify_settings (member_id) where member_id is not null;

create table if not exists public.notify_sent (
  circle_id uuid not null references public.circles (id) on delete cascade,
  recipient text not null check (recipient ~ '^(caregiver|member):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  kind      text not null check (kind in ('changes', 'appointments', 'reminders', 'needs_someone', 'medicines')),
  slot      text not null check (char_length(slot) between 1 and 120),
  sent_at   timestamptz not null default now(),
  primary key (circle_id, recipient, kind, slot)
);

create index if not exists notify_sent_sent_at_idx on public.notify_sent (sent_at);

alter table public.notify_devices enable row level security;
alter table public.notify_settings enable row level security;
alter table public.notify_sent enable row level security;

drop policy if exists notify_devices_own on public.notify_devices;
create policy notify_devices_own on public.notify_devices
  for all to authenticated
  using (member_id is null and user_id = auth.uid() and public.is_circle_caregiver(circle_id))
  with check (member_id is null and user_id = auth.uid() and link_tag is null and public.is_circle_caregiver(circle_id));

drop policy if exists notify_settings_own on public.notify_settings;
create policy notify_settings_own on public.notify_settings
  for all to authenticated
  using (member_id is null and user_id = auth.uid() and public.is_circle_caregiver(circle_id))
  with check (member_id is null and user_id = auth.uid() and public.is_circle_caregiver(circle_id));

revoke all on public.notify_devices from anon, authenticated;
revoke all on public.notify_settings from anon, authenticated;
revoke all on public.notify_sent from anon, authenticated;
grant select, insert, update, delete on public.notify_devices to authenticated, service_role;
grant select, insert, update, delete on public.notify_settings to authenticated, service_role;
grant select, insert, update, delete on public.notify_sent to service_role;

-- A device row stays in its circle and with its person; a person's row must be in that circle.
create or replace function public.notify_rows_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (
    new.circle_id is distinct from old.circle_id
    or (tg_table_name = 'notify_settings' and (new.member_id is distinct from old.member_id or new.user_id is distinct from old.user_id))
  ) then
    raise exception 'notification settings cannot move to another circle or person';
  end if;
  if new.member_id is not null and not exists (
    select 1 from public.members m where m.id = new.member_id and m.circle_id = new.circle_id and m.revoked_at is null
  ) then
    raise exception 'that person is not on this circle';
  end if;
  if not exists (select 1 from public.circles c where c.id = new.circle_id and c.deleted_at is null) then
    raise exception 'that circle is not open';
  end if;
  if tg_table_name = 'notify_settings' then
    new.updated_at := pg_catalog.now();
  end if;
  return new;
end;
$$;

revoke all on function public.notify_rows_guard() from public, anon, authenticated, service_role;

drop trigger if exists notify_devices_guard on public.notify_devices;
create trigger notify_devices_guard
  before insert or update on public.notify_devices
  for each row execute function public.notify_rows_guard();

drop trigger if exists notify_settings_guard on public.notify_settings;
create trigger notify_settings_guard
  before insert or update on public.notify_settings
  for each row execute function public.notify_rows_guard();

-- A deleted circle sends nothing more, from the moment it is deleted.
create or replace function public.notify_circle_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notify_devices where circle_id = new.id;
  delete from public.notify_settings where circle_id = new.id;
  return null;
end;
$$;

revoke all on function public.notify_circle_deleted() from public, anon, authenticated, service_role;

drop trigger if exists notify_circle_deleted on public.circles;
create trigger notify_circle_deleted
  after update of deleted_at on public.circles
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.notify_circle_deleted();

-- A person's link turned off: their devices and settings go. A new link, or their link being saved
-- to an account (or that undone), ends the way in of the devices that used the old one.
create or replace function public.notify_member_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.revoked_at is not null and old.revoked_at is null then
    delete from public.notify_devices where member_id = new.id;
    delete from public.notify_settings where member_id = new.id;
    return null;
  end if;
  if new.user_id is distinct from old.user_id then
    delete from public.notify_devices where member_id = new.id;
  elsif new.token_hash is distinct from old.token_hash then
    delete from public.notify_devices where member_id = new.id and link_tag is not null;
  end if;
  return null;
end;
$$;

revoke all on function public.notify_member_changed() from public, anon, authenticated, service_role;

drop trigger if exists notify_member_changed on public.members;
create trigger notify_member_changed
  after update of revoked_at, user_id, token_hash on public.members
  for each row execute function public.notify_member_changed();
