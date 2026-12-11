-- Arabic Quest: kunci akses database agar hanya sesi Google yang dapat memakai data aplikasi.
-- Jalankan setelah 001_initial.sql dan 002_google_login_and_leaderboard.sql.

create or replace function public.is_google_authenticated()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(auth.jwt() -> 'app_metadata' ->> 'provider' = 'google', false)
    or coalesce((auth.jwt() -> 'app_metadata' -> 'providers') ? 'google', false);
$$;

revoke all on function public.is_google_authenticated() from public;
grant execute on function public.is_google_authenticated() to authenticated;

-- Sinkronkan provider untuk akun yang sudah terdaftar.
update public.profiles p
set auth_provider = case
  when coalesce(u.raw_app_meta_data ->> 'provider', '') = 'google'
    or coalesce((u.raw_app_meta_data -> 'providers') ? 'google', false)
  then 'google'
  else coalesce(u.raw_app_meta_data ->> 'provider', 'unknown')
end
from auth.users u
where u.id = p.id;

-- Profil otomatis menyimpan identitas provider Google pada login pertama.
create or replace function public.new_profile()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  provider_name text;
  player_name text;
begin
  provider_name := case
    when coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google'
      or coalesce((new.raw_app_meta_data -> 'providers') ? 'google', false)
    then 'google'
    else coalesce(new.raw_app_meta_data ->> 'provider', 'unknown')
  end;

  player_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Petualang'
  );

  insert into public.profiles(id, email, display_name, role, auth_provider)
  values(new.id, new.email, player_name, 'student', provider_name)
  on conflict(id) do update
    set email = excluded.email,
        auth_provider = excluded.auth_provider,
        display_name = case
          when profiles.display_name is null
            or profiles.display_name in ('', 'Explorer')
          then excluded.display_name
          else profiles.display_name
        end;

  return new;
end;
$$;

-- Batasi tabel aplikasi hanya untuk sesi Google yang terautentikasi.
revoke all on table public.profiles from public, anon;
revoke all on table public.classes from public, anon;
revoke all on table public.class_members from public, anon;
revoke all on table public.student_progress from public, anon;
revoke all on table public.player_stats from public, anon;
revoke all on table public.player_score_events from public, anon;

grant select on table public.profiles to authenticated;
revoke update on table public.profiles from public, anon, authenticated;
grant update (display_name, grade) on table public.profiles to authenticated;

grant select on table public.classes to authenticated;
grant select on table public.class_members to authenticated;
grant select, insert, update on table public.student_progress to authenticated;
grant select on table public.player_stats to authenticated;
grant select on table public.player_score_events to authenticated;

-- Profiles.
drop policy if exists profile_read_self on public.profiles;
create policy profile_read_self
  on public.profiles for select to authenticated
  using (id = auth.uid() and public.is_google_authenticated());

drop policy if exists profile_update_self on public.profiles;
create policy profile_update_self
  on public.profiles for update to authenticated
  using (id = auth.uid() and public.is_google_authenticated())
  with check (id = auth.uid() and role = 'student' and public.is_google_authenticated());

-- Classes and memberships.
drop policy if exists classes_read_member_or_owner on public.classes;
create policy classes_read_member_or_owner
  on public.classes for select to authenticated
  using (
    public.is_google_authenticated()
    and (
      owner_id = auth.uid()
      or exists (
        select 1 from public.class_members m
        where m.class_id = id and m.student_id = auth.uid()
      )
    )
  );

drop policy if exists classes_owner_update on public.classes;
create policy classes_owner_update
  on public.classes for update to authenticated
  using (owner_id = auth.uid() and public.is_google_authenticated())
  with check (owner_id = auth.uid() and public.is_google_authenticated());

drop policy if exists members_read_self_or_owner on public.class_members;
create policy members_read_self_or_owner
  on public.class_members for select to authenticated
  using (
    public.is_google_authenticated()
    and (
      student_id = auth.uid()
      or exists (
        select 1 from public.classes c
        where c.id = class_id and c.owner_id = auth.uid()
      )
    )
  );

-- Student progress.
drop policy if exists progress_read_own on public.student_progress;
create policy progress_read_own
  on public.student_progress for select to authenticated
  using (student_id = auth.uid() and public.is_google_authenticated());

drop policy if exists progress_insert_own on public.student_progress;
create policy progress_insert_own
  on public.student_progress for insert to authenticated
  with check (student_id = auth.uid() and public.is_google_authenticated());

drop policy if exists progress_update_own on public.student_progress;
create policy progress_update_own
  on public.student_progress for update to authenticated
  using (student_id = auth.uid() and public.is_google_authenticated())
  with check (student_id = auth.uid() and public.is_google_authenticated());

-- Statistics and score history.
drop policy if exists player_stats_read_own on public.player_stats;
create policy player_stats_read_own
  on public.player_stats for select to authenticated
  using (user_id = auth.uid() and public.is_google_authenticated());

drop policy if exists player_score_events_read_own on public.player_score_events;
create policy player_score_events_read_own
  on public.player_score_events for select to authenticated
  using (user_id = auth.uid() and public.is_google_authenticated());

-- RPC: membuat kelas hanya untuk guru/admin yang login dengan Google.
create or replace function public.create_class(p_name text, p_grade integer)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  generated_code text;
  created_class_id uuid;
begin
  if auth.uid() is null or not public.is_google_authenticated() then
    raise exception 'Login dengan Google diperlukan.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'teacher') and auth_provider = 'google'
  ) then
    raise exception 'Akses guru/admin diperlukan.';
  end if;

  if coalesce(trim(p_name), '') = '' or p_grade not between 7 and 12 then
    raise exception 'Nama atau tingkat kelas tidak valid.';
  end if;

  generated_code := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  insert into public.classes(name, grade, owner_id, join_code)
  values(trim(p_name), p_grade, auth.uid(), generated_code)
  returning id into created_class_id;

  return jsonb_build_object('id', created_class_id, 'join_code', generated_code);
end;
$$;

-- RPC: bergabung ke kelas hanya untuk akun Google.
create or replace function public.join_class_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  selected_class public.classes%rowtype;
begin
  if auth.uid() is null or not public.is_google_authenticated() then
    raise exception 'Login dengan Google diperlukan.';
  end if;

  select * into selected_class
  from public.classes
  where join_code = upper(trim(coalesce(p_code, '')))
    and is_open;

  if not found then
    raise exception 'Kode kelas tidak valid atau kelas ditutup.';
  end if;

  insert into public.class_members(class_id, student_id)
  values(selected_class.id, auth.uid())
  on conflict do nothing;

  return jsonb_build_object(
    'message', 'Berhasil bergabung',
    'class_id', selected_class.id,
    'grade', selected_class.grade
  );
end;
$$;

-- RPC: hadiah dan XP hanya dapat dicatat oleh akun Google yang sedang login.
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
  if current_player is null or not public.is_google_authenticated() then
    raise exception 'Login dengan Google diperlukan untuk menyimpan progres.';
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

-- RPC: leaderboard global hanya dapat dibaca oleh pengguna Google yang login.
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
  if auth.uid() is null or not public.is_google_authenticated() then
    raise exception 'Login dengan Google diperlukan untuk melihat peringkat.';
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

revoke all on function public.create_class(text, integer) from public, anon;
revoke all on function public.join_class_by_code(text) from public, anon;
revoke all on function public.record_player_activity(text, integer, integer) from public, anon;
revoke all on function public.get_leaderboard(text) from public, anon;
grant execute on function public.create_class(text, integer) to authenticated;
grant execute on function public.join_class_by_code(text) to authenticated;
grant execute on function public.record_player_activity(text, integer, integer) to authenticated;
grant execute on function public.get_leaderboard(text) to authenticated;
