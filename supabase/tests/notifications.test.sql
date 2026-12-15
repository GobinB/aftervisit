-- Notifications (migration 0026): each caregiver reaches only their own devices and settings, in
-- circles they run; people with a link go through the server; nobody signed in reads what was sent.
-- Rows go when a link is turned off, a link's way in changes, or a circle is deleted. A send can be
-- claimed only once. Fictional. Rolls back.

begin;

select plan(32);

create function pg_temp.seed_user(p_id uuid, p_email text, p_token text)
returns void language plpgsql as $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'auth' and table_name = 'users' and column_name = 'email_confirmed_at'
  ) then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, '', now(),
      '{"provider":"google","providers":["google"]}'::jsonb, '{}'::jsonb,
      now(), now(), p_token, p_token || '-recovery', '', p_token || '-email'
    );
  else
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token
    ) values (
      '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, '', now(),
      '{"provider":"google","providers":["google"]}'::jsonb, '{}'::jsonb,
      now(), now(), p_token, p_token || '-recovery', '', p_token || '-email'
    );
  end if;
end $$;

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

-- Two caregivers, each with a circle; Pat has a link in circle A, Lee is signed in through their account.
select pg_temp.seed_user('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1', 'notify.a@example.com', 'notify-a');
select pg_temp.seed_user('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a2', 'notify.b@example.com', 'notify-b');
select pg_temp.seed_user('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a3', 'notify.lee@example.com', 'notify-lee');

insert into public.circles (id, owner_id, content) values
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1', '{"person_name":"Person A"}'::jsonb),
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b020', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a2', '{"person_name":"Person B"}'::jsonb);
insert into public.circle_caregivers (circle_id, user_id, role) values
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1', 'owner'),
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b020', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a2', 'owner');
insert into public.members (id, circle_id, name, role, token_hash, expires_at, user_id) values
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'Pat', 'family', 'notify-hash-11', now() + interval '30 days', null),
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'Lee', 'family', 'notify-hash-12', now() + interval '30 days', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a3'),
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b021', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b020', 'Sam', 'family', 'notify-hash-21', now() + interval '30 days', null);

select ok((select relrowsecurity from pg_class where oid = 'public.notify_devices'::regclass), 'row security is on for devices');
select ok((select relrowsecurity from pg_class where oid = 'public.notify_settings'::regclass), 'row security is on for settings');
select ok((select relrowsecurity from pg_class where oid = 'public.notify_sent'::regclass), 'row security is on for what was sent');

-- The server (service role) writes people's rows.
insert into public.notify_devices (circle_id, member_id, user_id, link_tag, endpoint, p256dh, auth) values
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', null, 'notify-h', 'https://fcm.googleapis.com/fcm/send/pat-phone', repeat('p', 40), repeat('a', 16)),
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a3', null, 'https://web.push.apple.com/lee-phone', repeat('p', 40), repeat('a', 16)),
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b020', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b021', null, 'notify-h', 'https://fcm.googleapis.com/fcm/send/sam-phone', repeat('p', 40), repeat('a', 16));
insert into public.notify_settings (circle_id, member_id) values
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011'),
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012');

select is(
  (select row(changes, appointments, reminders, needs_someone, medicines, quiet_start, quiet_end)::text from public.notify_settings where member_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011'),
  '(t,t,t,t,f,21:00,07:00)',
  'original alert defaults and quiet hours from 9 PM to 7 AM'
);
select throws_ok(
  $$insert into public.notify_settings (circle_id, member_id) values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011')$$,
  '23505', null, 'one settings row per person per circle'
);
select throws_ok(
  $$insert into public.notify_devices (circle_id, member_id, link_tag, endpoint, p256dh, auth)
    values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b021', 'notify-h', 'https://fcm.googleapis.com/fcm/send/x-phone', repeat('p', 40), repeat('a', 16))$$,
  'P0001', 'that person is not on this circle', 'a device cannot be tied to a person in another circle'
);
select throws_ok(
  $$insert into public.notify_devices (circle_id, member_id, link_tag, endpoint, p256dh, auth)
    values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', 'notify-h', 'http://fcm.googleapis.com/fcm/send/plain', repeat('p', 40), repeat('a', 16))$$,
  '23514', null, 'only https push addresses'
);
select throws_ok(
  $$insert into public.notify_devices (circle_id, member_id, user_id, link_tag, endpoint, p256dh, auth)
    values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a3', 'notify-h', 'https://fcm.googleapis.com/fcm/send/both', repeat('p', 40), repeat('a', 16))$$,
  '23514', null, 'a person''s device has exactly one way in'
);

-- A send is claimed once.
insert into public.notify_sent (circle_id, recipient, kind, slot) values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'member:b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', 'medicines', '2026-12-01T08:00');
insert into public.notify_sent (circle_id, recipient, kind, slot) values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'member:b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', 'medicines', '2026-12-01T08:00')
  on conflict do nothing;
select is((select count(*)::int from public.notify_sent where circle_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010'), 1, 'a second run cannot claim the same send');

select ok((select feed_since is null from public.notify_settings where member_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011'),
  'no feed alerts without opt-in');
insert into public.notify_sent (circle_id, recipient, kind, slot)
  select 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'member:' || member_id, 'feed', 'post-a'
  from public.notify_settings where circle_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010' and member_id is not null
  on conflict do nothing;
insert into public.notify_sent (circle_id, recipient, kind, slot) values
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'member:b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', 'feed', 'post-a')
  on conflict do nothing;
select is((select count(*)::int from public.notify_sent where kind = 'feed' and circle_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010'),
  2, 'one claim per post per recipient across runs');
select throws_ok($$insert into public.notify_sent (circle_id, recipient, kind, slot) values
  ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'member:b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', 'unknown', 'post-a')$$,
  '23514', null, 'unknown notification kinds remain invalid');


-- Caregiver A, signed in.
select pg_temp.act_as('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1');
set local role authenticated;

select lives_ok(
  $$insert into public.notify_devices (circle_id, user_id, endpoint, p256dh, auth)
    values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1', 'https://fcm.googleapis.com/fcm/send/owner-laptop', repeat('p', 40), repeat('a', 16))$$,
  'the caregiver turns on their own device'
);
select lives_ok(
  $$insert into public.notify_settings (circle_id, user_id) values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1')
    on conflict (circle_id, user_id, member_id) do update set medicines = true$$,
  'and their own settings'
);
select lives_ok(
  $$insert into public.notify_settings (circle_id, user_id) values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1')
    on conflict (circle_id, user_id, member_id) do update set medicines = true$$,
  'saving them again updates the same row'
);
select is((select count(*)::int from public.notify_settings), 1, 'the caregiver sees only their own settings');
select is((select count(*)::int from public.notify_devices), 1, 'and only their own device, not the people''s');
select throws_ok($$select count(*) from public.notify_sent$$, '42501', null, 'and cannot read what was sent');
select throws_ok(
  $$insert into public.notify_devices (circle_id, member_id, link_tag, endpoint, p256dh, auth)
    values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011', 'notify-h', 'https://fcm.googleapis.com/fcm/send/fake', repeat('p', 40), repeat('a', 16))$$,
  '42501', null, 'the caregiver cannot add a device for a person'
);
select throws_ok(
  $$insert into public.notify_devices (circle_id, user_id, endpoint, p256dh, auth)
    values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b020', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1', 'https://fcm.googleapis.com/fcm/send/other', repeat('p', 40), repeat('a', 16))$$,
  '42501', null, 'nor turn notifications on in a circle they do not run'
);
select throws_ok(
  $$insert into public.notify_sent (circle_id, recipient, kind, slot) values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010', 'caregiver:b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a1', 'medicines', 'x')$$,
  '42501', null, 'nor mark anything as sent'
);
update public.notify_devices set p256dh = repeat('q', 40) where endpoint = 'https://fcm.googleapis.com/fcm/send/pat-phone';
reset role;
select is((select p256dh from public.notify_devices where endpoint = 'https://fcm.googleapis.com/fcm/send/pat-phone'), repeat('p', 40), 'the caregiver cannot change a person''s device');

-- Signed out: nothing.
set local role anon;
select throws_ok($$select count(*) from public.notify_devices$$, '42501', null, 'signed out, devices cannot be read');
reset role;

-- A new link for Pat ends the device that used the old one.
update public.members set token_hash = 'notify-hash-11-new' where id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011';
select is((select count(*)::int from public.notify_devices where member_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011'), 0, 'a new link ends devices that used the old link');
select is((select count(*)::int from public.notify_settings where member_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b011'), 1, 'but keeps their choices');

-- A new link for Lee leaves the device signed in with Lee's account; undoing the account tie ends it.
update public.members set token_hash = 'notify-hash-12-new' where id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012';
select is((select count(*)::int from public.notify_devices where member_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012'), 1, 'a new link does not end a device signed in with the account');
update public.members set user_id = null where id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012';
select is((select count(*)::int from public.notify_devices where member_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012'), 0, 'undoing the account tie ends it');

-- Turning Lee's link off takes their settings too.
update public.members set revoked_at = now() where id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012';
select is((select count(*)::int from public.notify_settings where member_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b012'), 0, 'a link turned off takes the person''s settings');

-- Deleting circle B (by its caregiver, through delete_circle) stops everything there at once.
select pg_temp.act_as('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0a2');
set local role authenticated;
select lives_ok($$select public.delete_circle('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b020')$$, 'the caregiver deletes circle B');
reset role;
select is((select count(*)::int from public.notify_devices where circle_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b020'), 0, 'a deleted circle''s devices go right away');
select throws_ok(
  $$insert into public.notify_settings (circle_id, member_id) values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b020', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b021')$$,
  'P0001', null, 'and nothing can be turned on there again'
);
select is((select count(*)::int from public.notify_devices where circle_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b010'), 1, 'circle A keeps its caregiver''s device');

select * from finish();
rollback;
