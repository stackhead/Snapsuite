-- Snapsuite: per-user favourites, recent tools and settings.
-- Run in Supabase: Dashboard → SQL Editor → paste → Run (or `supabase db push`).

create table if not exists public.user_tools (
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null check (char_length(slug) <= 64),
  favourite boolean not null default false,
  uses      integer not null default 0,
  last_used timestamptz,
  primary key (user_id, slug)
);

create index if not exists user_tools_recent_idx on public.user_tools (user_id, last_used desc);

create table if not exists public.user_settings (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_tools enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "own tools" on public.user_tools;
create policy "own tools" on public.user_tools
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Count one use of a tool for the signed-in user.
create or replace function public.use_tool(p_slug text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.user_tools (user_id, slug, uses, last_used)
  values (auth.uid(), p_slug, 1, now())
  on conflict (user_id, slug)
  do update set uses = public.user_tools.uses + 1, last_used = now();
$$;

revoke all on function public.use_tool(text) from public, anon;
grant execute on function public.use_tool(text) to authenticated;
