create function public.bump_flashcard_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.question is distinct from old.question
    or new.answer is distinct from old.answer
    or new.mini_subject_id is distinct from old.mini_subject_id
    or new.archived_at is distinct from old.archived_at then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

create trigger flashcards_bump_version
before update of question, answer, mini_subject_id, archived_at on public.flashcards
for each row execute function public.bump_flashcard_version();

revoke all on function public.bump_flashcard_version() from public, anon, authenticated;
