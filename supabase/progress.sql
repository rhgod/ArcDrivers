-- Coins, missions, purchases and skins follow the player's name to every browser they sign in on.
-- Only adds things, so it is safe to run before the game version that uses it is live. Run once.
--
-- Each browser stores only its own share and reads the others', and the game adds them up. Sending the same share
-- twice therefore changes nothing, and two browsers never overwrite each other.
-- As with scores, a modified client can send made-up progress, but only under its own name; it buys looks only.

begin;

create table public.player_progress (
  player_id bigint not null references public.players (id) on delete cascade,
  device uuid not null, -- Random, made up by the browser
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 8000),
  updated_at timestamptz not null default now(),
  primary key (player_id, device)
);

-- No policies on purpose: nothing but the function below gets through
alter table public.player_progress enable row level security;
revoke all on public.player_progress from anon, authenticated;

/* Stores this browser's share and returns the shares of the player's other browsers. */
create function public.sync_progress(p_token text, p_device uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player bigint := public.session_player(p_token);
begin
  if v_player is null then
    return jsonb_build_object('status', 'signed_out');
  end if;
  insert into public.player_progress (player_id, device, data)
  values (v_player, p_device, p_data)
  on conflict (player_id, device) do update set data = excluded.data, updated_at = now();
  return jsonb_build_object('status', 'ok', 'others', (
    select coalesce(jsonb_agg(data), '[]'::jsonb) from public.player_progress
    where player_id = v_player and device <> p_device
  ));
end
$$;

revoke all on function public.sync_progress(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.sync_progress(text, uuid, jsonb) to anon;

commit;
