begin;

select plan(14);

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


select is((select count(*)::integer from public.flashcards where due_on<=(now() at time zone 'UTC')::date and archived_at is null),1,'due queue matches count');
select public.practice_flashcard('30000000-0000-4000-8000-000000000001',1,'remembered','40000000-0000-4000-8000-000000000001');
select is((select version from public.flashcards limit 1),1,'practice does not mutate card version');
select is((select recall_streak from public.flashcards limit 1),0,'practice does not change streak');
select public.review_flashcard('30000000-0000-4000-8000-000000000001',1,'remembered','40000000-0000-4000-8000-000000000002');
select ok((public.review_flashcard('30000000-0000-4000-8000-000000000001',1,'remembered','40000000-0000-4000-8000-000000000002')->>'replayed')::boolean,'refresh retry does not duplicate grade');
select throws_ok($$select public.review_flashcard('30000000-0000-4000-8000-000000000001',2,'remembered','40000000-0000-4000-8000-000000000003')$$,'55000','Card not due','future cards cannot enter scheduled review');
select public.undo_review('40000000-0000-4000-8000-000000000002');
select is((select recall_streak from public.flashcards limit 1),0,'undo restores streak');
select is((select due_on from public.flashcards limit 1),current_date,'undo restores date');
select is(public.undo_review('40000000-0000-4000-8000-000000000002'),3,'undo retry is idempotent');
insert into public.reminders(title,scheduled_at,timezone,flashcard_id) values('Revisit',now(),'UTC','30000000-0000-4000-8000-000000000001');
update public.reminders set scheduled_at=now()+interval '1 hour';
update public.reminders set status='completed',completed_at=now();
select is((select version from public.flashcards limit 1),3,'reminder creation snooze and completion leave card untouched');

select public.practice_flashcard('30000000-0000-4000-8000-000000000001',3,'forgot','40000000-0000-4000-8000-000000000004');
select public.undo_practice('40000000-0000-4000-8000-000000000004');
select is((select version from public.flashcards limit 1),3,'practice undo leaves schedule version untouched');
insert into public.flashcards(mini_subject_id,question,answer,due_on)
select '20000000-0000-4000-8000-000000000001','Question '||i,'Answer',case when i<=4 then current_date else current_date+10 end from generate_series(1,19) i;
select is((select count(*)::integer from public.flashcards where archived_at is null),20,'twenty active cards');
select is((select count(*)::integer from public.flashcards where archived_at is null and due_on<=current_date),5,'exactly five are scheduled for review');
select public.practice_flashcard(id,version,'remembered',gen_random_uuid()) from public.flashcards where due_on>current_date;
select is((select count(*)::integer from public.flashcards where due_on>current_date and interval_days=0 and recall_streak=0),15,'all fifteen future cards can be practiced without scheduling changes');
select * from finish();
rollback;
