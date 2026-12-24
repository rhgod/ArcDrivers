-- Season 3 starts with the evened-out drivers, on an empty table. Every earlier score is deleted for good;
-- names and PINs carry over. Run once, before publishing the game version that sends p_season.
-- Games still open in the previous version send no season: their runs, earned under the old rules, are
-- answered with 'ok' so that they stop waiting, and are not stored.

begin;

-- Replaced rather than overloaded, so a call without the new arguments matches exactly one function.
drop function public.submit_run(text, text, integer, integer, integer, uuid);
drop function public.get_leaderboard(integer, text, boolean, text);

create function public.submit_run(
  p_token text, p_character text, p_score integer, p_distance integer, p_combo integer, p_run_id uuid default null,
  p_season integer default 2
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player bigint := public.session_player(p_token);
begin
  if v_player is null then
    return jsonb_build_object('status', 'signed_out');
  end if;
  if p_season is distinct from 3 then
    return jsonb_build_object('status', 'ok');
  end if;
  insert into public.runs (player_id, character, score, distance, best_combo, run_id)
  values (v_player, p_character, p_score, p_distance, p_combo, p_run_id)
  on conflict (run_id) do nothing; -- Already stored by an earlier attempt
  return jsonb_build_object('status', 'ok');
end
$$;

/* Best run per player, plus the caller's own row when it falls outside the limit.
   Days and weeks are Istanbul's; weeks start on Monday. */
create function public.get_leaderboard(
  p_limit integer default 50, p_character text default null, p_week boolean default false, p_token text default null,
  p_today boolean default false
) returns table (rank bigint, player text, "character" text, score integer, distance integer, combo integer, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  with best as (
    select distinct on (r.player_id) r.*
    from public.runs r
    where (p_character is null or r.character = p_character)
      and (not p_week or r.created_at >= date_trunc('week', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')
      and (not p_today or r.created_at >= date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')
    order by r.player_id, r.score desc, r.created_at
  ), ranked as (
    select row_number() over (order by b.score desc, b.created_at, b.id) as place, b.*,
      coalesce(b.player_id = public.session_player(p_token), false) as mine
    from best b
  )
  select k.place, p.name, k.character, k.score, k.distance, k.best_combo, k.mine
  from ranked k join public.players p on p.id = k.player_id
  where k.place <= least(greatest(p_limit, 1), 100) or k.mine
  order by k.place
$$;

revoke all on function public.submit_run(text, text, integer, integer, integer, uuid, integer),
  public.get_leaderboard(integer, text, boolean, text, boolean) from public, anon, authenticated;
grant execute on function public.submit_run(text, text, integer, integer, integer, uuid, integer),
  public.get_leaderboard(integer, text, boolean, text, boolean) to anon;

delete from public.runs; -- Season 2
delete from public.scores; -- Season 1

commit;

notify pgrst, 'reload schema';
