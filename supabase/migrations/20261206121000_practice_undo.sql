alter table public.practice_logs add column undone_at timestamptz;
create or replace function public.practice_flashcard(p_flashcard_id uuid,p_expected_version integer,p_result text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.flashcards%rowtype; l public.practice_logs%rowtype;
begin
 if auth.uid() is null or p_expected_version is null or p_expected_version < 1 or p_request_id is null or p_result is null or p_result not in ('remembered','forgot') then raise exception 'Invalid practice'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||':'||p_request_id::text,0));
 select * into l from public.practice_logs where owner_id=auth.uid() and request_id=p_request_id;
 if found then
  if l.flashcard_id<>p_flashcard_id or l.result<>p_result then raise exception 'Request already used'; end if;
  return pg_catalog.jsonb_build_object('ok',true);
 end if;
 select * into c from public.flashcards where id=p_flashcard_id and owner_id=auth.uid() for update;
 if not found or c.archived_at is not null or c.version<>p_expected_version or not exists (
 select 1 from public.mini_subjects m join public.mega_subjects g on g.id=m.mega_subject_id
 where m.id=c.mini_subject_id and m.archived_at is null and g.archived_at is null) then raise exception 'Card changed or unavailable'; end if;
 insert into public.practice_logs(owner_id,flashcard_id,mini_subject_id,result,request_id) values(auth.uid(),c.id,c.mini_subject_id,p_result,p_request_id);
 return pg_catalog.jsonb_build_object('ok',true);
end $$;

create function public.undo_practice(p_request_id uuid) returns integer language plpgsql security definer set search_path='' as $$
begin
 update public.practice_logs set undone_at=coalesce(undone_at,pg_catalog.now()) where owner_id=auth.uid() and request_id=p_request_id;
 if not found then raise exception 'Practice unavailable'; end if;
 return 0;
end $$;
revoke all on function public.undo_practice(uuid) from public,anon;
grant execute on function public.undo_practice(uuid) to authenticated;
