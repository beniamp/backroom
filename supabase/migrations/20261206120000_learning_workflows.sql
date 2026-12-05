alter table public.review_logs add column undone_at timestamptz;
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
    if v_log.undone_at is not null then raise exception 'Review was undone'; end if;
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

create table public.practice_logs (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id),
 flashcard_id uuid not null, mini_subject_id uuid not null, result text not null check(result in ('remembered','forgot')),
 reviewed_at timestamptz not null default now(), request_id uuid not null, unique(owner_id,request_id),
 foreign key(flashcard_id,owner_id) references public.flashcards(id,owner_id)
);
alter table public.practice_logs enable row level security;
create policy "Read own practice" on public.practice_logs for select to authenticated using(owner_id=auth.uid());
create function public.practice_flashcard(p_flashcard_id uuid,p_expected_version integer,p_result text,p_request_id uuid)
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
create function public.undo_review(p_request_id uuid) returns integer language plpgsql security definer set search_path='' as $$
declare l public.review_logs%rowtype; c public.flashcards%rowtype;
begin
 select * into l from public.review_logs where owner_id=auth.uid() and request_id=p_request_id;
 if not found then raise exception 'Review unavailable'; end if;
 select * into c from public.flashcards where id=l.flashcard_id and owner_id=auth.uid() for update;
 select * into l from public.review_logs where id=l.id for update;
 if l.undone_at is not null then return l.resulting_version+1; end if;
 if c.version<>l.resulting_version or c.archived_at is not null then raise exception 'Card changed; cannot undo'; end if;
 update public.flashcards set due_on=l.previous_due_on,interval_days=l.previous_interval_days,recall_streak=l.previous_streak,
 last_reviewed_at=(select max(reviewed_at) from public.review_logs where flashcard_id=c.id and id<>l.id and undone_at is null),version=version+1 where id=c.id;
 update public.review_logs set undone_at=pg_catalog.now() where id=l.id;
 return c.version+1;
end $$;
revoke all on function public.practice_flashcard(uuid,integer,text,uuid),public.undo_review(uuid) from public,anon;
grant execute on function public.practice_flashcard(uuid,integer,text,uuid),public.undo_review(uuid) to authenticated;
create table public.reminders (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id),
 title text not null check(char_length(btrim(title)) between 1 and 500), scheduled_at timestamptz not null,
 timezone text not null check(char_length(timezone) between 1 and 64), status text not null default 'pending' check(status in ('pending','completed')),
 completed_at timestamptz, mini_subject_id uuid, flashcard_id uuid,
 foreign key(mini_subject_id,owner_id) references public.mini_subjects(id,owner_id),
 foreign key(flashcard_id,owner_id) references public.flashcards(id,owner_id)
);
alter table public.reminders enable row level security;
create policy "Manage own reminders" on public.reminders for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create trigger reminders_validate_timezone before insert or update on public.reminders for each row execute function public.validate_profile_timezone();
create or replace function public.get_review_analytics()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with bounds as (
    select (pg_catalog.now() at time zone p.timezone)::date as today
    from public.profiles p
    where p.id = auth.uid()
  ), daily as (
    select l.local_date, pg_catalog.count(*) as reviews
    from public.review_logs l
    cross join bounds b
    where l.undone_at is null and l.owner_id = auth.uid()
      and l.local_date between b.today - 364 and b.today
    group by l.local_date
  ), topics as (
    select l.mini_subject_id,
      pg_catalog.count(*) as reviews,
      pg_catalog.count(*) filter (where l.result = 'remembered') as remembered
    from public.review_logs l
    cross join bounds b
    where l.undone_at is null and l.owner_id = auth.uid()
      and l.local_date between b.today - 29 and b.today
    group by l.mini_subject_id
  )
  select pg_catalog.jsonb_build_object(
    'today', b.today,
    'first_day', b.today - 364,
    'daily', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('date', d.local_date, 'reviews', d.reviews) order by d.local_date)
      from daily d
    ), '[]'::jsonb),
    'topics', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'mini_subject_id', t.mini_subject_id, 'reviews', t.reviews, 'remembered', t.remembered
      ) order by t.mini_subject_id)
      from topics t
    ), '[]'::jsonb)
  )
  from bounds b;
$$;

revoke all on function public.get_review_analytics() from public, anon;
grant execute on function public.get_review_analytics() to authenticated;

create function public.save_reminder(p_title text,p_local_time timestamp,p_timezone text,p_topic uuid default null,p_card uuid default null)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'Invalid timezone'; end if;
 insert into public.reminders(title,scheduled_at,timezone,mini_subject_id,flashcard_id)
 values(p_title,p_local_time at time zone p_timezone,p_timezone,p_topic,p_card);
end $$;
revoke all on function public.save_reminder(text,timestamp,text,uuid,uuid) from public,anon;
grant execute on function public.save_reminder(text,timestamp,text,uuid,uuid) to authenticated;
