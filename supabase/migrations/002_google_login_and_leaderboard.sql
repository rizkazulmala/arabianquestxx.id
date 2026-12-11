-- Arabic Quest: wajib login Google dan leaderboard berbasis data akun nyata.
-- Jalankan setelah migration 001_initial.sql di Supabase SQL Editor.

alter table public.profiles
  add column if not exists auth_provider text not null default 'unknown';
alter table public.profiles
  add column if not exists grade integer not null default 7 check (grade between 7 and 12);

-- Sinkronkan provider untuk akun yang sudah pernah login sebelum migration ini.
update public.profiles p
set auth_provider = coalesce(u.raw_app_meta_data->>'provider', 'unknown')
from auth.users u
where u.id = p.id;

-- Pastikan akun yang sudah ada sebelum migration ini juga memiliki profil.
insert into public.profiles(id, email, display_name, role, auth_provider)
select
  u.id,
  u.email,
  coalesce(
    nullif(u.raw_user_meta_data->>'full_name', ''),
    nullif(u.raw_user_meta_data->>'name', ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'Petualang'
  ),
  'student',
  coalesce(u.raw_app_meta_data->>'provider', 'unknown')
from auth.users u
on conflict(id) do update
  set email = excluded.email,
      auth_provider = excluded.auth_provider,
      display_name = case when profiles.display_name is null or profiles.display_name in ('', 'Explorer') then excluded.display_name else profiles.display_name end;

create table if not exists public.player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  xp bigint not null default 0 check (xp >= 0),
  coins bigint not null default 0 check (coins >= 0),
  lessons_completed integer not null default 0 check (lessons_completed >= 0),
  games_won integer not null default 0 check (games_won >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.player_score_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_type text not null check (activity_type in ('lesson_completed', 'game_won')),
  xp_delta integer not null check (xp_delta between 1 and 500),
  coin_delta integer not null default 0 check (coin_delta between 0 and 500),
  created_at timestamptz not null default now()
);

create index if not exists player_score_events_user_created_idx
  on public.player_score_events(user_id, created_at desc);

alter table public.player_stats enable row level security;
alter table public.player_score_events enable row level security;
grant select on table public.player_stats to authenticated;
grant select on table public.player_score_events to authenticated;

-- Pengguna hanya boleh mengubah nama tampilan dan tingkat kelasnya sendiri.
-- Kolom role, email, dan auth_provider tidak boleh diubah dari browser.
revoke update on table public.profiles from authenticated;
grant update (display_name, grade) on table public.profiles to authenticated;

drop policy if exists player_stats_read_own on public.player_stats;
create policy player_stats_read_own
  on public.player_stats for select to authenticated
  using (user_id = auth.uid());

drop policy if exists player_score_events_read_own on public.player_score_events;
create policy player_score_events_read_own
  on public.player_score_events for select to authenticated
  using (user_id = auth.uid());

-- Profil otomatis dibuat ketika pengguna pertama kali berhasil masuk melalui Google.
create or replace function public.new_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  provider_name text;
  player_name text;
begin
  provider_name := coalesce(new.raw_app_meta_data->>'provider', 'unknown');
  player_name := coalesce(
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Petualang'
  );

  insert into public.profiles(id, email, display_name, role, auth_provider)
  values(new.id, new.email, player_name, 'student', provider_name)
  on conflict(id) do update
    set email = excluded.email,
        auth_provider = excluded.auth_provider,
        display_name = case when profiles.display_name is null or profiles.display_name in ('', 'Explorer') then excluded.display_name else profiles.display_name end;

  return new;
end;
$$;

-- Panggilan ini hanya dapat memberi hadiah kepada akun yang sedang login.
-- Skor dan koin disimpan di server, bukan hanya di state browser.
create or replace function public.record_player_activity(
  p_activity_type text,
  p_xp_delta integer,
  p_coin_delta integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_player uuid := auth.uid();
  updated_stats public.player_stats%rowtype;
begin
  if current_player is null then
    raise exception 'Login diperlukan untuk menyimpan progres.';
  end if;

  if coalesce(p_activity_type, '') not in ('lesson_completed', 'game_won') then
    raise exception 'Jenis aktivitas tidak valid.';
  end if;

  if p_xp_delta is null or p_xp_delta not between 1 and 500 then
    raise exception 'Jumlah XP tidak valid.';
  end if;

  if p_coin_delta is null or p_coin_delta not between 0 and 500 then
    raise exception 'Jumlah koin tidak valid.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = current_player and auth_provider = 'google'
  ) then
    raise exception 'Akun Google terverifikasi diperlukan.';
  end if;

  insert into public.player_stats(user_id, xp, coins, lessons_completed, games_won, updated_at)
  values (
    current_player,
    p_xp_delta,
    p_coin_delta,
    case when p_activity_type = 'lesson_completed' then 1 else 0 end,
    case when p_activity_type = 'game_won' then 1 else 0 end,
    now()
  )
  on conflict(user_id) do update set
    xp = public.player_stats.xp + excluded.xp,
    coins = public.player_stats.coins + excluded.coins,
    lessons_completed = public.player_stats.lessons_completed + excluded.lessons_completed,
    games_won = public.player_stats.games_won + excluded.games_won,
    updated_at = now()
  returning * into updated_stats;

  insert into public.player_score_events(user_id, activity_type, xp_delta, coin_delta)
  values(current_player, p_activity_type, p_xp_delta, p_coin_delta);

  return jsonb_build_object(
    'xp', updated_stats.xp,
    'coins', updated_stats.coins,
    'lessons_completed', updated_stats.lessons_completed,
    'games_won', updated_stats.games_won
  );
end;
$$;

-- Fungsi leaderboard hanya bisa dipanggil oleh pengguna yang sudah login.
-- Email dan data sensitif tidak pernah dikirim ke browser; hanya nama tampilan dan XP.
create or replace function public.get_leaderboard(p_period text default 'week')
returns table (
  player_id uuid,
  display_name text,
  xp bigint,
  player_level integer,
  is_current_user boolean
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  selected_period text := coalesce(p_period, 'week');
begin
  if auth.uid() is null then
    raise exception 'Login diperlukan untuk melihat peringkat.';
  end if;

  if selected_period not in ('week', 'all') then
    raise exception 'Periode peringkat tidak valid.';
  end if;

  return query
  select
    p.id,
    coalesce(
      nullif(p.display_name, ''),
      nullif(split_part(coalesce(p.email, ''), '@', 1), ''),
      'Petualang'
    )::text,
    coalesce(activity_period.period_xp, 0)::bigint,
    (floor(coalesce(stats.xp, 0)::numeric / 100)::integer + 1),
    p.id = auth.uid()
  from public.profiles p
  left join public.player_stats stats on stats.user_id = p.id
  left join lateral (
    select coalesce(sum(score_event.xp_delta), 0)::bigint as period_xp
    from public.player_score_events score_event
    where score_event.user_id = p.id
      and (
        selected_period = 'all'
        or score_event.created_at >= date_trunc('week', now())
      )
  ) activity_period on true
  where p.auth_provider = 'google'
  order by coalesce(activity_period.period_xp, 0) desc,
           coalesce(stats.xp, 0) desc,
           p.display_name asc
  limit 50;
end;
$$;

revoke all on function public.record_player_activity(text, integer, integer) from public;
revoke all on function public.get_leaderboard(text) from public;
grant execute on function public.record_player_activity(text, integer, integer) to authenticated;
grant execute on function public.get_leaderboard(text) to authenticated;
