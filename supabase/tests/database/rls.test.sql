begin;

select plan(45);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'first@example.test', '', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'second@example.test', '', now(), now(), now());

select is(
  (select count(*)::integer from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  1,
  'new auth users receive a profile'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
insert into public.mega_subjects (id, name)
values ('10000000-0000-4000-8000-000000000001', 'First user subject');
insert into public.mini_subjects (id, mega_subject_id, name) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'First topic'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Second topic');
insert into public.topic_relationships (source_mini_subject_id, target_mini_subject_id)
values ('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002');
insert into public.flashcards (id, mini_subject_id, question, answer, due_on)
values ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'First question', 'First answer', current_date);

select is((select count(*)::integer from public.mega_subjects), 1, 'users can see their own subjects');
select is((select count(*)::integer from public.mini_subjects), 2, 'users can see their own topics');
select is((select count(*)::integer from public.topic_relationships), 1, 'users can link their own topics');
select is((select count(*)::integer from public.flashcards), 1, 'users can see their own flashcards');
select is((select version from public.flashcards where id = '30000000-0000-4000-8000-000000000001'), 1, 'new flashcards start at version one');
update public.flashcards set question = 'Updated by owner' where id = '30000000-0000-4000-8000-000000000001';
select is((select version from public.flashcards where id = '30000000-0000-4000-8000-000000000001'), 2, 'editing content increments the version');
update public.flashcards set archived_at = now() where id = '30000000-0000-4000-8000-000000000001';
select is((select version from public.flashcards where id = '30000000-0000-4000-8000-000000000001'), 3, 'archiving increments the version');
update public.flashcards set archived_at = null where id = '30000000-0000-4000-8000-000000000001';
select is((select version from public.flashcards where id = '30000000-0000-4000-8000-000000000001'), 4, 'restoring increments the version');
select throws_ok(
  $$insert into public.topic_relationships (source_mini_subject_id, target_mini_subject_id) values ('20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001')$$,
  '23514',
  null,
  'reversed duplicate topic links are rejected'
);

update public.profiles set timezone = 'UTC' where id = auth.uid();
select throws_ok($$update public.profiles set timezone = 'Not/A_Timezone' where id = auth.uid()$$, '22023', 'Invalid timezone', 'profiles reject timezone names PostgreSQL cannot use');
insert into public.flashcards (id, mini_subject_id, question, answer, due_on, recall_streak) values
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Review question', 'Review answer', current_date - 1, 0),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', 'Forgot question', 'Forgot answer', current_date - 1, 0),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', 'Three day question', 'Answer', current_date - 1, 1),
  ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000001', 'Thirty day question', 'Answer', current_date - 1, 4),
  ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000001', 'Capped question', 'Answer', current_date - 1, 5),
  ('30000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000001', 'Seven day question', 'Answer', current_date - 1, 2),
  ('30000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000001', 'Fourteen day question', 'Answer', current_date - 1, 3);

select is((public.review_flashcard('30000000-0000-4000-8000-000000000002', 1, 'remembered', '40000000-0000-4000-8000-000000000001')->>'resulting_interval_days')::integer, 1, 'first remembered review schedules one day');
select is((select due_on from public.flashcards where id = '30000000-0000-4000-8000-000000000002'), (now() at time zone 'UTC')::date + 1, 'remembered review schedules from the local calendar day');
select is((select version from public.flashcards where id = '30000000-0000-4000-8000-000000000002'), 2, 'review increments card version');
select is((select count(*)::integer from public.review_logs where flashcard_id = '30000000-0000-4000-8000-000000000002'), 1, 'review transaction appends one log');
select ok((public.review_flashcard('30000000-0000-4000-8000-000000000002', 1, 'remembered', '40000000-0000-4000-8000-000000000001')->>'replayed')::boolean, 'retry returns the original review');
select throws_ok($$select public.review_flashcard('30000000-0000-4000-8000-000000000002', 1, 'forgot', '40000000-0000-4000-8000-000000000001')$$, '22023', 'Request already used', 'a request ID cannot be reused with a different result');
select is((select version from public.flashcards where id = '30000000-0000-4000-8000-000000000002'), 2, 'retry does not grade the card twice');
select throws_ok($$select public.review_flashcard('30000000-0000-4000-8000-000000000002', 1, 'remembered', '40000000-0000-4000-8000-000000000002')$$, '40001', 'Card changed', 'stale card versions are rejected');
update public.review_logs set result = 'forgot' where flashcard_id = '30000000-0000-4000-8000-000000000002';
select is((select result from public.review_logs where flashcard_id = '30000000-0000-4000-8000-000000000002'), 'remembered', 'authenticated users cannot change review history');
select is((public.review_flashcard('30000000-0000-4000-8000-000000000003', 1, 'forgot', '40000000-0000-4000-8000-000000000003')->>'resulting_streak')::integer, 0, 'forgot resets recall streak');
select is((select interval_days from public.flashcards where id = '30000000-0000-4000-8000-000000000003'), 1, 'forgot resets interval to one day');
select is((select due_on from public.flashcards where id = '30000000-0000-4000-8000-000000000003'), (now() at time zone 'UTC')::date + 1, 'forgot schedules next local day');
select is((select count(*)::integer from public.review_logs where flashcard_id in ('30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003')), 2, 'successful grades each append a history row');
select is((public.review_flashcard('30000000-0000-4000-8000-000000000004', 1, 'remembered', '40000000-0000-4000-8000-000000000005')->>'resulting_interval_days')::integer, 3, 'second remembered review schedules three days');
select is((public.review_flashcard('30000000-0000-4000-8000-000000000005', 1, 'remembered', '40000000-0000-4000-8000-000000000006')->>'resulting_interval_days')::integer, 30, 'fifth remembered review schedules thirty days');
select is((public.review_flashcard('30000000-0000-4000-8000-000000000006', 1, 'remembered', '40000000-0000-4000-8000-000000000007')->>'resulting_interval_days')::integer, 60, 'later remembered reviews cap at sixty days');
select is((select previous_due_on from public.review_logs where flashcard_id = '30000000-0000-4000-8000-000000000002'), current_date - 1, 'history records the pre-review due date');
select is((public.review_flashcard('30000000-0000-4000-8000-000000000007', 1, 'remembered', '40000000-0000-4000-8000-000000000008')->>'resulting_interval_days')::integer, 7, 'third remembered review schedules seven days');
select is((public.review_flashcard('30000000-0000-4000-8000-000000000008', 1, 'remembered', '40000000-0000-4000-8000-000000000009')->>'resulting_interval_days')::integer, 14, 'fourth remembered review schedules fourteen days');
select is((public.get_review_analytics()->'daily'->0->>'reviews')::integer, 7, 'analytics aggregates daily review activity');
select is((public.get_review_analytics()->'topics'->0->>'reviews')::integer, 7, 'analytics aggregates topic review totals');
select is((public.get_review_analytics()->'topics'->0->>'remembered')::integer, 6, 'analytics aggregates remembered outcomes');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);

select throws_ok($$select public.review_flashcard('30000000-0000-4000-8000-000000000002', 2, 'remembered', '40000000-0000-4000-8000-000000000004')$$, 'P0002', 'Card unavailable', 'users cannot review another account card');
select is(jsonb_array_length(public.get_review_analytics()->'daily'), 0, 'analytics does not expose another account review activity');

select is(
  (select count(*)::integer from public.mega_subjects),
  0,
  'users cannot see another account’s subjects'
);

select is((select count(*)::integer from public.mini_subjects), 0, 'users cannot see another account’s topics');
select is((select count(*)::integer from public.flashcards), 0, 'users cannot see another account’s flashcards');

select is((select count(*)::integer from public.topic_relationships), 0, 'users cannot see another account graph links');

update public.mega_subjects set name = 'Changed by second user'
where owner_id = '00000000-0000-4000-8000-000000000001';
update public.flashcards set question = 'Changed by second user'
where owner_id = '00000000-0000-4000-8000-000000000001';

select throws_ok(
  $$insert into public.mega_subjects (owner_id, name) values ('00000000-0000-4000-8000-000000000001', 'Injected subject')$$,
  '42501',
  null,
  'users cannot insert rows owned by another account'
);
select throws_ok(
  $$insert into public.mini_subjects (mega_subject_id, name) values ('10000000-0000-4000-8000-000000000001', 'Foreign topic')$$,
  '23503',
  null,
  'a topic cannot reference another account’s mega-subject'
);
select throws_ok(
  $$insert into public.topic_relationships (source_mini_subject_id, target_mini_subject_id) values ('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002')$$,
  '23503',
  null,
  'a user cannot link another account’s topics'
);
select throws_ok(
  $$insert into public.flashcards (mini_subject_id, question, answer) values ('20000000-0000-4000-8000-000000000001', 'Foreign question', 'Foreign answer')$$,
  '23503',
  null,
  'a user cannot create a card under another account’s topic'
);

reset role;
select is(
  (select name from public.mega_subjects where owner_id = '00000000-0000-4000-8000-000000000001'),
  'First user subject',
  'cross-account writes leave the owner row unchanged'
);
select is(
  (select question from public.flashcards where id = '30000000-0000-4000-8000-000000000001'),
  'Updated by owner',
  'cross-account card updates leave the owner row unchanged'
);

select * from finish();
rollback;
