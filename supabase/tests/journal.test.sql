-- Fictional records only.
begin;
select plan(14);

insert into auth.users (id) values ('aaa00000-0000-4000-8000-000000000001'), ('aaa00000-0000-4000-8000-000000000002');
insert into public.circles(id, owner_id, content) values
  ('bbb00000-0000-4000-8000-000000000001','aaa00000-0000-4000-8000-000000000001','{"person_name":"One"}'),
  ('bbb00000-0000-4000-8000-000000000002','aaa00000-0000-4000-8000-000000000002','{"person_name":"Two"}');
insert into public.circles(owner_id, content) select 'aaa00000-0000-4000-8000-000000000001','{"person_name":"Another"}' from generate_series(1,9);
select throws_ok($$insert into public.circles(owner_id, content) values ('aaa00000-0000-4000-8000-000000000001','{"person_name":"Eleven"}')$$,
  'P0010', null, 'an owner cannot add an eleventh live circle');
update public.circles set deleted_at = now() where id = (select id from public.circles where content->>'person_name' = 'Another' limit 1);
select lives_ok($$insert into public.circles(owner_id, content) values ('aaa00000-0000-4000-8000-000000000001','{"person_name":"Ten"}')$$,
  'deleting a circle frees a place');

insert into public.members(circle_id, name, role, token_hash, expires_at)
  select 'bbb00000-0000-4000-8000-000000000001','Person','family','journal-' || i,now() + interval '1 day' from generate_series(1,49) i;
select throws_ok($$insert into public.members(circle_id, name, role, token_hash, expires_at)
  values ('bbb00000-0000-4000-8000-000000000001','Extra','family','journal-extra',now() + interval '1 day')$$,
  'P0050', null, 'the caregiver counts toward 50');
update public.members set revoked_at = now() where token_hash = 'journal-1';
select lives_ok($$insert into public.members(circle_id, name, role, token_hash, expires_at)
  values ('bbb00000-0000-4000-8000-000000000001','Extra','family','journal-extra',now() + interval '1 day')$$, 'removal frees a place');
select throws_ok($$update public.members set revoked_at = null where token_hash = 'journal-1'$$, 'P0050', null, 'restoring a link cannot bypass capacity');
update public.members set expires_at = now() where token_hash = 'journal-2';
select lives_ok($$update public.members set revoked_at = null where token_hash = 'journal-1'$$, 'expired people do not count');

insert into public.journal_posts(id,circle_id,body,audience)
  values ('ccc00000-0000-4000-8000-000000000001','bbb00000-0000-4000-8000-000000000001','A walk','family');
select throws_ok($$insert into public.journal_replies(circle_id,post_id,body)
  values ('bbb00000-0000-4000-8000-000000000002','ccc00000-0000-4000-8000-000000000001','Wrong circle')$$,
  '23503', null, 'a reply cannot cross circles');
insert into public.journal_replies(circle_id,post_id,body)
  values ('bbb00000-0000-4000-8000-000000000001','ccc00000-0000-4000-8000-000000000001','Nice!');
select ok(not has_table_privilege('anon','public.journal_posts','select'), 'no public read');
select ok(not has_table_privilege('authenticated','public.journal_posts','insert'), 'no direct impersonation');
set local role authenticated;
set local request.jwt.claim.sub = 'aaa00000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.journal_posts), 0, 'another owner cannot see posts');
select is((select count(*)::int from public.journal_replies), 0, 'another owner cannot see replies');
set local request.jwt.claim.sub = 'aaa00000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.journal_posts), 0, 'ownership without a caregiver row does not grant access');
reset role;
insert into public.circle_caregivers(circle_id,user_id,role) values
  ('bbb00000-0000-4000-8000-000000000001','aaa00000-0000-4000-8000-000000000001','owner');
set local role authenticated;
select is((select count(*)::int from public.journal_posts), 1, 'owner sees their feed');
delete from public.journal_posts where id = 'ccc00000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.journal_replies), 0, 'removing a post removes replies');
select * from finish();
rollback;
