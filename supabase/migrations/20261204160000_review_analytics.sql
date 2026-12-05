create index review_logs_owner_local_date_idx on public.review_logs (owner_id, local_date);

create function public.get_review_analytics()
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
    where l.owner_id = auth.uid()
      and l.local_date between b.today - 364 and b.today
    group by l.local_date
  ), topics as (
    select l.mini_subject_id,
      pg_catalog.count(*) as reviews,
      pg_catalog.count(*) filter (where l.result = 'remembered') as remembered
    from public.review_logs l
    cross join bounds b
    where l.owner_id = auth.uid()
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
