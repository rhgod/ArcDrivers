-- Lets the game send a run again when the first answer was lost, without adding it twice.
-- Paste into the Supabase SQL editor and run once, before publishing the game version that sends p_run_id.
-- Games still open in the previous version keep working: they send no id and are stored as before.

begin;

alter table public.runs add column run_id uuid;
create unique index runs_run_id on public.runs (run_id);

-- Replaced rather than overloaded, so a call without p_run_id matches exactly one function.
drop function public.submit_run(text, text, integer, integer, integer);

create function public.submit_run(
  p_token text, p_character text, p_score integer, p_distance integer, p_combo integer, p_run_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player bigint := public.session_player(p_token);
begin
  if v_player is null then
    return jsonb_build_object('status', 'signed_out');
  end if;
  insert into public.runs (player_id, character, score, distance, best_combo, run_id)
  values (v_player, p_character, p_score, p_distance, p_combo, p_run_id)
  on conflict (run_id) do nothing; -- Already stored by an earlier attempt
  return jsonb_build_object('status', 'ok');
end
$$;

revoke all on function public.submit_run(text, text, integer, integer, integer, uuid) from public, anon, authenticated;
grant execute on function public.submit_run(text, text, integer, integer, integer, uuid) to anon;

commit;

notify pgrst, 'reload schema';
