create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.mega_subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  color text not null default '#4F46E5' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.mini_subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mega_subject_id uuid not null,
  name text not null check (char_length(btrim(name)) > 0),
  color_override text check (color_override is null or color_override ~ '^#[0-9A-Fa-f]{6}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (mega_subject_id, owner_id)
    references public.mega_subjects (id, owner_id) on delete cascade
);

create table public.topic_relationships (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_mini_subject_id uuid not null,
  target_mini_subject_id uuid not null,
  relationship_type text not null default 'related' check (char_length(btrim(relationship_type)) > 0),
  created_at timestamptz not null default now(),
  check (source_mini_subject_id < target_mini_subject_id),
  unique (owner_id, source_mini_subject_id, target_mini_subject_id),
  foreign key (source_mini_subject_id, owner_id)
    references public.mini_subjects (id, owner_id) on delete cascade,
  foreign key (target_mini_subject_id, owner_id)
    references public.mini_subjects (id, owner_id) on delete cascade
);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mini_subject_id uuid not null,
  question text not null check (char_length(btrim(question)) > 0),
  answer text not null check (char_length(btrim(answer)) > 0),
  last_reviewed_at timestamptz,
  due_on date not null default current_date,
  interval_days integer not null default 0 check (interval_days in (0, 1, 3, 7, 14, 30, 60)),
  recall_streak integer not null default 0 check (recall_streak >= 0),
  version integer not null default 1 check (version > 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (mini_subject_id, owner_id)
    references public.mini_subjects (id, owner_id) on delete cascade
);

create table public.review_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  flashcard_id uuid not null,
  mini_subject_id uuid not null,
  result text not null check (result in ('remembered', 'forgot')),
  reviewed_at timestamptz not null default now(),
  local_date date not null,
  timezone text not null check (char_length(timezone) between 1 and 64),
  previous_interval_days integer not null check (previous_interval_days in (0, 1, 3, 7, 14, 30, 60)),
  resulting_interval_days integer not null check (resulting_interval_days in (0, 1, 3, 7, 14, 30, 60)),
  previous_streak integer not null check (previous_streak >= 0),
  resulting_streak integer not null check (resulting_streak >= 0),
  algorithm_version integer not null default 1 check (algorithm_version > 0),
  request_id uuid not null,
  unique (owner_id, request_id),
  foreign key (flashcard_id, owner_id)
    references public.flashcards (id, owner_id) on delete cascade
);

create index mini_subjects_owner_parent_idx on public.mini_subjects (owner_id, mega_subject_id);
create index topic_relationships_owner_idx on public.topic_relationships (owner_id);
create index flashcards_owner_due_idx on public.flashcards (owner_id, due_on) where archived_at is null;
create index review_logs_owner_reviewed_idx on public.review_logs (owner_id, reviewed_at desc);
create index review_logs_card_reviewed_idx on public.review_logs (flashcard_id, reviewed_at desc);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger mega_subjects_set_updated_at before update on public.mega_subjects
for each row execute function public.set_updated_at();
create trigger mini_subjects_set_updated_at before update on public.mini_subjects
for each row execute function public.set_updated_at();
create trigger flashcards_set_updated_at before update on public.flashcards
for each row execute function public.set_updated_at();

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.mega_subjects enable row level security;
alter table public.mini_subjects enable row level security;
alter table public.topic_relationships enable row level security;
alter table public.flashcards enable row level security;
alter table public.review_logs enable row level security;

create policy "Users can read their profile" on public.profiles
for select to authenticated using ((select auth.uid()) = id);
create policy "Users can update their profile" on public.profiles
for update to authenticated using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Users manage their mega subjects" on public.mega_subjects
for all to authenticated using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);
create policy "Users manage their mini subjects" on public.mini_subjects
for all to authenticated using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);
create policy "Users manage their topic relationships" on public.topic_relationships
for all to authenticated using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);
create policy "Users manage their flashcards" on public.flashcards
for all to authenticated using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);
create policy "Users can read their review history" on public.review_logs
for select to authenticated using ((select auth.uid()) = owner_id);

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
