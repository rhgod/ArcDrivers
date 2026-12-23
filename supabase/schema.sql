-- Season 1 only; the game now uses season2.sql, which does not need this file.
-- Shared leaderboard. Paste into the Supabase SQL editor and run once.
-- The browser may only read scores and add new ones; it can never change or delete them.

create table public.scores (
  id bigint generated always as identity primary key,
  player text not null check (char_length(btrim(player)) between 1 and 18),
  character text not null check (character in ('ALPER', 'BÖRTA', 'BURAK', 'UMUT')),
  score integer not null check (score between 0 and 1000000),
  created_at timestamptz not null default now()
);

create index scores_best_per_player on public.scores (lower(btrim(player)), score desc);

alter table public.scores enable row level security;
create policy "Anyone can read scores" on public.scores for select to anon using (true);
create policy "Anyone can add a score" on public.scores for insert to anon with check (true);

-- Supabase may grant more than this by default, so start from nothing.
-- created_at is left out of the insert grant so nobody can backdate a score.
revoke all on public.scores from anon, authenticated;
grant select on public.scores to anon;
grant insert (player, character, score) on public.scores to anon;

-- One row per player: their best run.
create view public.leaderboard with (security_invoker = true) as
  select distinct on (lower(btrim(player))) id, player, character, score, created_at
  from public.scores
  order by lower(btrim(player)), score desc, created_at;

revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to anon;

-- To start a new season: truncate public.scores;
