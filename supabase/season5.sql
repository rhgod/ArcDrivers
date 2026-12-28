-- Season 5 starts with the score rebalance, on an empty table: the new scores are several times smaller than
-- season 4's. Season 4 runs are kept in `season4_runs`; names and PINs carry over. Run once, just before
-- publishing the game version that sends season 5.
-- Games still open in the previous version send season 4: answered with 'ok' and not stored.

begin;

create table public.season4_runs as select * from public.runs;
-- No policies on purpose: the browser cannot read or write the copy
alter table public.season4_runs enable row level security;
revoke all on public.season4_runs from anon, authenticated;

create or replace function public.submit_run(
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
  if p_season is distinct from 5 then
    return jsonb_build_object('status', 'ok');
  end if;
  insert into public.runs (player_id, character, score, distance, best_combo, run_id)
  values (v_player, p_character, p_score, p_distance, p_combo, p_run_id)
  on conflict (run_id) do nothing; -- Already stored by an earlier attempt
  return jsonb_build_object('status', 'ok');
end
$$;

delete from public.runs; -- Season 4, copied above

commit;
