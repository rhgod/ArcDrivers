-- Season 4 starts with the combo speed-up, on an empty table: faster runs cannot be compared with season 3's.
-- Every season 3 run is deleted for good; names and PINs carry over. NOT YET RUN: run once, together with
-- publishing the game version that sends season 4. Until then `submit_run` drops that version's runs.
-- Games still open in the previous version send season 3: answered with 'ok' and not stored.

begin;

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
  if p_season is distinct from 4 then
    return jsonb_build_object('status', 'ok');
  end if;
  insert into public.runs (player_id, character, score, distance, best_combo, run_id)
  values (v_player, p_character, p_score, p_distance, p_combo, p_run_id)
  on conflict (run_id) do nothing; -- Already stored by an earlier attempt
  return jsonb_build_object('status', 'ok');
end
$$;

delete from public.runs; -- Season 3

commit;
