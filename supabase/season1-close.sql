-- Run after the season 2 game is live. Season 1 scores stay in public.scores as an archive,
-- but browsers can no longer read or add to them.
revoke all on public.scores, public.leaderboard from anon, authenticated;
