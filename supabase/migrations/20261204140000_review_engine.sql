alter table public.review_logs
  add column previous_due_on date not null,
  add column resulting_due_on date not null,
  add column previous_version integer not null check (previous_version > 0),
  add column resulting_version integer not null check (resulting_version > 0);

create or replace function public.review_flashcard(
  p_flashcard_id uuid,
  p_expected_version integer,
  p_result text,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_card public.flashcards%rowtype;
  v_log public.review_logs%rowtype;
  v_timezone text;
  v_today date;
  v_interval integer;
  v_streak integer;
  v_due date;
  v_previous_due date;
  v_previous_interval integer;
  v_previous_streak integer;
  v_previous_version integer;
begin
  if v_user_id is null then raise exception using errcode = '42501', message = 'Authentication required'; end if;
  if p_flashcard_id is null or p_request_id is null or p_result is null
     or p_result not in ('remembered', 'forgot') or p_expected_version is null or p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'Invalid review';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text || ':' || p_request_id::text, 0));
  select * into v_log from public.review_logs where owner_id = v_user_id and request_id = p_request_id;
  if found then
    if v_log.flashcard_id <> p_flashcard_id or v_log.result <> p_result or v_log.previous_version <> p_expected_version then
      raise exception using errcode = '22023', message = 'Request already used';
    end if;
    return pg_catalog.jsonb_build_object('id', v_log.id, 'flashcard_id', v_log.flashcard_id, 'result', v_log.result,
      'reviewed_at', v_log.reviewed_at, 'local_date', v_log.local_date, 'timezone', v_log.timezone,
      'previous_due_on', v_log.previous_due_on, 'resulting_due_on', v_log.resulting_due_on,
      'resulting_interval_days', v_log.resulting_interval_days, 'resulting_streak', v_log.resulting_streak,
      'resulting_version', v_log.resulting_version, 'replayed', true);
  end if;

  select * into v_card from public.flashcards where id = p_flashcard_id and owner_id = v_user_id for update;
  if not found or v_card.archived_at is not null then raise exception using errcode = 'P0002', message = 'Card unavailable'; end if;
  if not exists (
    select 1 from public.mini_subjects m
    join public.mega_subjects g on g.id = m.mega_subject_id and g.owner_id = m.owner_id
    where m.id = v_card.mini_subject_id and m.owner_id = v_user_id
      and m.archived_at is null and g.archived_at is null
  ) then raise exception using errcode = 'P0002', message = 'Card unavailable'; end if;
  if v_card.version <> p_expected_version then raise exception using errcode = '40001', message = 'Card changed'; end if;
  select p.timezone into v_timezone from public.profiles p where p.id = v_user_id;
  if v_timezone is null or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = v_timezone) then
    raise exception using errcode = '22023', message = 'Invalid timezone';
  end if;
  v_today := (pg_catalog.now() at time zone v_timezone)::date;
  if v_card.due_on > v_today then raise exception using errcode = '55000', message = 'Card not due'; end if;
  v_previous_due := v_card.due_on;
  v_previous_interval := v_card.interval_days;
  v_previous_streak := v_card.recall_streak;
  v_previous_version := v_card.version;

  if p_result = 'remembered' then
    v_interval := case v_card.recall_streak when 0 then 1 when 1 then 3 when 2 then 7 when 3 then 14 when 4 then 30 else 60 end;
    v_streak := v_card.recall_streak + 1;
  else
    v_interval := 1;
    v_streak := 0;
  end if;
  v_due := v_today + v_interval;

  update public.flashcards set last_reviewed_at = pg_catalog.now(), due_on = v_due,
    interval_days = v_interval, recall_streak = v_streak, version = version + 1
  where id = v_card.id returning * into v_card;

  insert into public.review_logs (owner_id, flashcard_id, mini_subject_id, result, local_date, timezone,
    previous_interval_days, resulting_interval_days, previous_streak, resulting_streak, request_id,
    previous_due_on, resulting_due_on, previous_version, resulting_version)
  values (v_user_id, v_card.id, v_card.mini_subject_id, p_result, v_today, v_timezone,
    v_previous_interval, v_interval, v_previous_streak, v_streak, p_request_id,
    v_previous_due, v_due, v_previous_version, v_card.version)
  returning * into v_log;

  return pg_catalog.jsonb_build_object('id', v_log.id, 'flashcard_id', v_log.flashcard_id, 'result', v_log.result,
    'reviewed_at', v_log.reviewed_at, 'local_date', v_log.local_date, 'timezone', v_log.timezone,
    'previous_due_on', v_log.previous_due_on, 'resulting_due_on', v_log.resulting_due_on,
    'resulting_interval_days', v_log.resulting_interval_days, 'resulting_streak', v_log.resulting_streak,
    'resulting_version', v_log.resulting_version, 'replayed', false);
end;
$$;

revoke all on function public.review_flashcard(uuid, integer, text, uuid) from public, anon;
grant execute on function public.review_flashcard(uuid, integer, text, uuid) to authenticated;
