-- Season 2: names are owned by whoever claims them with a PIN, and runs also keep distance and combo.
-- Paste into the Supabase SQL editor and run once. It only adds things: season 1 (schema.sql) keeps working
-- until the new version of the game is live. Afterwards run season1-close.sql.
--
-- The browser never touches these tables. It can only call the three functions at the bottom.
-- A modified client can still send a made-up score, but only under its own name.

begin;

create extension if not exists pgcrypto with schema extensions;

-- 'EVO', 'evo' and ' Evo ' are one name. Turkish capitals are mapped by hand, since lower() depends on the locale.
create function public.name_key(name text) returns text
language sql immutable set search_path = ''
as $$
  select lower(translate(regexp_replace(btrim(name), '\s+', ' ', 'g'), 'İIıŞĞÜÖÇ', 'iiişğüöç'))
$$;

create table public.players (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 18),
  name_key text not null unique,
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

-- One row per signed-in browser. Only a hash is kept, so reading this table does not let anyone sign in.
create table public.player_sessions (
  token_hash bytea primary key,
  player_id bigint not null references public.players (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.runs (
  id bigint generated always as identity primary key,
  player_id bigint not null references public.players (id) on delete cascade,
  character text not null check (character in ('ALPER', 'BÖRTA', 'BURAK', 'UMUT')),
  score integer not null check (score between 0 and 1000000),
  distance integer not null check (distance between 0 and 1000000),
  best_combo integer not null check (best_combo between 0 and 8),
  created_at timestamptz not null default now()
);
create index runs_best_per_player on public.runs (player_id, score desc);
create index runs_by_date on public.runs (created_at);

-- No policies on purpose: with row level security on, nothing but the functions below gets through.
alter table public.players enable row level security;
alter table public.player_sessions enable row level security;
alter table public.runs enable row level security;
revoke all on public.players, public.player_sessions, public.runs from anon, authenticated;

create function public.session_player(p_token text) returns bigint
language sql stable security definer set search_path = ''
as $$
  select player_id from public.player_sessions
  where token_hash = sha256(convert_to(p_token, 'UTF8'))
$$;

/* Claims a free name, or signs in to a taken one. Failures are returned, not raised:
   an exception would roll back the count of wrong attempts. */
create function public.enter_player(p_name text, p_pin text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_player public.players;
  v_created boolean := false;
  v_token text;
begin
  if char_length(v_name) not between 1 and 18 or v_name ~ '[[:cntrl:]\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]' then
    return jsonb_build_object('status', 'bad_name');
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then
    return jsonb_build_object('status', 'bad_pin');
  end if;

  select * into v_player from public.players where name_key = public.name_key(v_name) for update;
  if not found then
    insert into public.players (name, name_key, pin_hash)
    values (v_name, public.name_key(v_name), extensions.crypt(p_pin, extensions.gen_salt('bf')))
    on conflict (name_key) do nothing
    returning * into v_player;
    v_created := found;
    if not v_created then -- Someone claimed it in the same instant
      select * into v_player from public.players where name_key = public.name_key(v_name) for update;
    end if;
  end if;

  if not v_created then
    if v_player.locked_until > now() then
      return jsonb_build_object('status', 'locked');
    end if;
    if extensions.crypt(p_pin, v_player.pin_hash) <> v_player.pin_hash then
      -- Five misses close the name to new sign-ins for 15 minutes; browsers already signed in are not affected
      update public.players set
        failed_attempts = case when failed_attempts >= 4 then 0 else failed_attempts + 1 end,
        locked_until = case when failed_attempts >= 4 then now() + interval '15 minutes' end
      where id = v_player.id;
      return jsonb_build_object('status', 'wrong_pin');
    end if;
    update public.players set failed_attempts = 0, locked_until = null where id = v_player.id;
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.player_sessions (token_hash, player_id)
  values (sha256(convert_to(v_token, 'UTF8')), v_player.id);
  return jsonb_build_object('status', 'ok', 'name', v_player.name, 'token', v_token, 'created', v_created);
end
$$;

create function public.submit_run(p_token text, p_character text, p_score integer, p_distance integer, p_combo integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player bigint := public.session_player(p_token);
begin
  if v_player is null then
    return jsonb_build_object('status', 'signed_out');
  end if;
  insert into public.runs (player_id, character, score, distance, best_combo)
  values (v_player, p_character, p_score, p_distance, p_combo);
  return jsonb_build_object('status', 'ok');
end
$$;

/* Best run per player, plus the caller's own row when it falls outside the limit. Weeks start on Monday in Istanbul. */
create function public.get_leaderboard(
  p_limit integer default 50, p_character text default null, p_week boolean default false, p_token text default null
) returns table (rank bigint, player text, "character" text, score integer, distance integer, combo integer, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  with best as (
    select distinct on (r.player_id) r.*
    from public.runs r
    where (p_character is null or r.character = p_character)
      and (not p_week or r.created_at >= date_trunc('week', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')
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

-- Functions are open to everyone by default, so start from nothing.
revoke all on function public.name_key(text), public.session_player(text), public.enter_player(text, text),
  public.submit_run(text, text, integer, integer, integer), public.get_leaderboard(integer, text, boolean, text)
  from public, anon, authenticated;
grant execute on function public.enter_player(text, text),
  public.submit_run(text, text, integer, integer, integer), public.get_leaderboard(integer, text, boolean, text) to anon;

commit;

-- Forgotten PIN: set a new one by hand.
--   update public.players set pin_hash = extensions.crypt('1234', extensions.gen_salt('bf')), locked_until = null
--   where name_key = public.name_key('Evo');
-- Name taken by the wrong person: this also deletes its runs.
--   delete from public.players where name_key = public.name_key('Evo');
