-- =====================================================================
-- Octopus Poker — schema, RLS, server-side business logic
-- Identity: Supabase anonymous auth (auth.uid()) — a guest session that
-- survives reloads and reconnects. All writes go through SECURITY DEFINER
-- RPCs; tables expose read-only, RLS-filtered access to room members.
-- =====================================================================

create type public.participant_role as enum ('owner', 'moderator', 'member', 'observer');
create type public.round_status as enum ('voting', 'revealed', 'abandoned');
create type public.presence_state as enum ('active', 'away', 'offline');

-- ---------- Tables ----------

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  owner_participant_id uuid,
  current_round_id uuid,
  reveal_policy text not null default 'owner' check (reveal_policy in ('owner', 'permitted')),
  settings_policy text not null default 'owner' check (settings_policy in ('owner', 'moderators')),
  scale text not null default 'fibonacci' check (scale in ('fibonacci', 'modified', 'tshirt', 'powers', 'custom')),
  custom_scale text[] not null default '{}' check (cardinality(custom_scale) <= 20),
  auto_reveal boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (scale <> 'custom' or cardinality(custom_scale) >= 2)
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32),
  avatar text not null check (char_length(avatar) <= 512),
  role public.participant_role not null default 'member',
  can_reveal boolean not null default false,
  presence public.presence_state not null default 'active',
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  removed_at timestamptz
);
-- One live seat per user per room; exactly one live owner per room.
create unique index participants_live_user_uq on public.participants (room_id, user_id) where removed_at is null;
create unique index participants_live_owner_uq on public.participants (room_id) where role = 'owner' and removed_at is null;
create index participants_room_live_idx on public.participants (room_id, joined_at) where removed_at is null;
create index participants_user_idx on public.participants (user_id);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  number int not null check (number > 0),
  topic text not null default '' check (char_length(topic) <= 120),
  status public.round_status not null default 'voting',
  started_at timestamptz not null default now(),
  revealed_at timestamptz,
  revealed_by uuid references public.participants (id) on delete set null,
  revealed_automatically boolean not null default false,
  final_estimate text check (char_length(final_estimate) <= 8),
  finalized_by uuid references public.participants (id) on delete set null,
  finalized_at timestamptz,
  unique (room_id, number),
  check ((status = 'revealed') = (revealed_at is not null))
);
-- Parallel rooms are independent; within one room only one round can be open.
create unique index rounds_single_open_uq on public.rounds (room_id) where status = 'voting';
create index rounds_room_idx on public.rounds (room_id, number desc);

alter table public.rooms
  add constraint rooms_owner_fk foreign key (owner_participant_id) references public.participants (id) deferrable initially deferred,
  add constraint rooms_current_round_fk foreign key (current_round_id) references public.rounds (id) deferrable initially deferred;

-- Secret: values are visible only to the voter until the round is revealed.
create table public.votes (
  round_id uuid not null references public.rounds (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  value text check (value is null or char_length(value) <= 6), -- null = pass
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (round_id, participant_id)
);
create index votes_participant_idx on public.votes (participant_id);

-- Public, value-free markers so everyone can see who has voted.
create table public.vote_markers (
  round_id uuid not null references public.rounds (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  skipped boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (round_id, participant_id)
);
create index vote_markers_room_idx on public.vote_markers (room_id);

create table public.room_invitations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  code text not null unique check (code ~ '^[a-z0-9]{6,16}$'),
  created_by uuid references public.participants (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz
);
create unique index room_invitations_one_active_uq on public.room_invitations (room_id) where revoked_at is null;

-- ---------- Helpers ----------

create or replace function public._me(p_room uuid) returns public.participants
language sql stable security definer set search_path = public as $$
  select * from participants where room_id = p_room and user_id = auth.uid() and removed_at is null limit 1
$$;

create or replace function public.is_room_member(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from participants where room_id = p_room and user_id = auth.uid() and removed_at is null)
$$;

create or replace function public._is_online(p public.participants) returns boolean
language sql stable as $$
  select p.presence <> 'offline' and p.last_seen_at > now() - interval '25 seconds'
$$;

-- Owner leads; after 30 s of absence the next online moderator/participant acts as host.
create or replace function public.effective_host(p_room uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p.id from rooms r join participants p on p.id = r.owner_participant_id
      where r.id = p_room and p.removed_at is null and p.last_seen_at > now() - interval '30 seconds'),
    (select p.id from participants p
      where p.room_id = p_room and p.removed_at is null and public._is_online(p)
      order by array_position(array['owner','moderator','member','observer']::participant_role[], p.role), p.joined_at
      limit 1),
    (select owner_participant_id from rooms where id = p_room)
  )
$$;

create or replace function public._can_reveal(v_me public.participants) returns boolean
language sql stable security definer set search_path = public as $$
  select v_me.role = 'owner'
    or public.effective_host(v_me.room_id) = v_me.id
    or (v_me.can_reveal and (select reveal_policy from rooms where id = v_me.room_id) = 'permitted')
$$;

create or replace function public._can_edit_settings(v_me public.participants) returns boolean
language sql stable security definer set search_path = public as $$
  select v_me.role = 'owner'
    or public.effective_host(v_me.room_id) = v_me.id
    or (v_me.role = 'moderator' and (select settings_policy from rooms where id = v_me.room_id) = 'moderators')
$$;

create or replace function public._scale_values(p_scale text, p_custom text[]) returns text[]
language sql immutable as $$
  select case p_scale
    when 'fibonacci' then array['0','1','2','3','5','8','13','21','34','55','?']
    when 'modified'  then array['0','½','1','2','3','5','8','13','20','40','100','?']
    when 'tshirt'    then array['XS','S','M','L','XL','XXL','?']
    when 'powers'    then array['0','1','2','4','8','16','32','64','?']
    else p_custom end
$$;

-- Uses core gen_random_uuid() (no pgcrypto: on Supabase it lives in the `extensions` schema).
-- Bytes 6 and 8 of a v4 UUID carry version/variant bits, so they are skipped.
create or replace function public._invite_code() returns text
language sql volatile set search_path = public as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + (get_byte(b, i) % 31), 1), '' order by i)
  from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as b) s,
       unnest(array[0, 1, 2, 3, 4, 5, 10, 11]) as i
$$;

create or replace function public._pick_avatar(p_room uuid) returns text
language sql volatile security definer set search_path = public as $$
  with presets(id) as (
    select 'preset:' || unnest(array['octo','jelly','puffer','narwhal','seahorse','star','angler','manta','crab','nautilus','axolotl',
      'squid','urchin','coral','turtle','bubble','shrimp','clam','eel','whale','cyclops','octo-teal'])
  ),
  free as (select id from presets where id not in (select avatar from participants where room_id = p_room and removed_at is null))
  select coalesce((select id from free order by random() limit 1), (select id from presets order by random() limit 1))
$$;

create or replace function public._require(p_ok boolean, p_message text) returns void
language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception '%', p_message using errcode = '42501'; end if;
end $$;

create or replace function public._member(p_room uuid) returns public.participants
language plpgsql stable security definer set search_path = public as $$
declare v public.participants;
begin
  v := public._me(p_room);
  if v.id is null then raise exception 'Вы не участник этой комнаты' using errcode = '42501'; end if;
  return v;
end $$;

create or replace function public._maybe_auto_reveal(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_room rooms; v_round rounds; v_voters int; v_pending int;
begin
  select * into v_room from rooms where id = p_room;
  if not v_room.auto_reveal then return; end if;
  select * into v_round from rounds where id = v_room.current_round_id for update;
  if v_round.status <> 'voting' then return; end if;
  select count(*), count(*) filter (where m.participant_id is null) into v_voters, v_pending
  from participants p
  left join vote_markers m on m.round_id = v_round.id and m.participant_id = p.id
  where p.room_id = p_room and p.removed_at is null and p.role <> 'observer' and public._is_online(p);
  if v_voters > 0 and v_pending = 0 then
    update rounds set status = 'revealed', revealed_at = now(), revealed_automatically = true where id = v_round.id;
  end if;
end $$;

-- ---------- RPCs ----------

create or replace function public.create_room(
  p_name text, p_owner_name text, p_scale text default 'fibonacci', p_custom_scale text[] default '{}',
  p_reveal_policy text default 'owner', p_settings_policy text default 'owner', p_auto_reveal boolean default true
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_room uuid := gen_random_uuid(); v_owner uuid := gen_random_uuid(); v_round uuid := gen_random_uuid(); v_code text := public._invite_code();
begin
  perform public._require(auth.uid() is not null, 'Требуется сессия');
  insert into rooms (id, name, owner_participant_id, current_round_id, scale, custom_scale, reveal_policy, settings_policy, auto_reveal)
  values (v_room, btrim(p_name), v_owner, v_round, p_scale, coalesce(p_custom_scale, '{}'), p_reveal_policy, p_settings_policy, p_auto_reveal);
  insert into participants (id, room_id, user_id, name, avatar, role, can_reveal)
  values (v_owner, v_room, auth.uid(), btrim(p_owner_name), public._pick_avatar(v_room), 'owner', true);
  insert into rounds (id, room_id, number) values (v_round, v_room, 1);
  insert into room_invitations (room_id, code, created_by) values (v_room, v_code, v_owner);
  return jsonb_build_object('room_id', v_room, 'participant_id', v_owner, 'invite_code', v_code);
end $$;

create or replace function public.preview_room(p_code text)
returns table (room_id uuid, name text, participant_count int, owner_name text)
language sql stable security definer set search_path = public as $$
  select r.id, r.name,
    (select count(*)::int from participants p where p.room_id = r.id and p.removed_at is null),
    (select p.name from participants p where p.id = r.owner_participant_id)
  from room_invitations i join rooms r on r.id = i.room_id
  where i.code = lower(btrim(p_code)) and i.revoked_at is null and (i.expires_at is null or i.expires_at > now())
$$;

-- Re-joining with the same auth session restores the existing seat (session recovery).
create or replace function public.join_room(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_room uuid; v_existing participants; v_id uuid;
begin
  perform public._require(auth.uid() is not null, 'Требуется сессия');
  select i.room_id into v_room from room_invitations i
  where i.code = lower(btrim(p_code)) and i.revoked_at is null and (i.expires_at is null or i.expires_at > now());
  if v_room is null then raise exception 'Приглашение недействительно' using errcode = 'P0002'; end if;
  v_existing := public._me(v_room);
  if v_existing.id is not null then
    update participants set presence = 'active', last_seen_at = now(), name = coalesce(nullif(left(btrim(p_name), 32), ''), name) where id = v_existing.id;
    return jsonb_build_object('room_id', v_room, 'participant_id', v_existing.id, 'restored', true);
  end if;
  perform public._require((select count(*) from participants where room_id = v_room and removed_at is null) < 40, 'Комната заполнена');
  insert into participants (room_id, user_id, name, avatar) values (v_room, auth.uid(), btrim(p_name), public._pick_avatar(v_room))
  returning id into v_id;
  return jsonb_build_object('room_id', v_room, 'participant_id', v_id, 'restored', false);
end $$;

-- Returns server time so clients can compute presence without clock skew.
create or replace function public.heartbeat(p_room uuid, p_state public.presence_state default 'active') returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room);
begin
  update participants set presence = p_state, last_seen_at = now() where id = v_me.id;
  perform public._maybe_auto_reveal(p_room);
  return now();
end $$;

-- 'member' | 'removed' | 'none' | 'missing' — lets the client explain why access is denied.
create or replace function public.my_membership(p_room uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from participants where room_id = p_room and user_id = auth.uid() and removed_at is null) then 'member'
    when exists (select 1 from participants where room_id = p_room and user_id = auth.uid()) then 'removed'
    when exists (select 1 from rooms where id = p_room) then 'none'
    else 'missing' end
$$;

create or replace function public.cast_vote(p_room uuid, p_value text, p_skip boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room); v_room rooms; v_round rounds;
begin
  perform public._require(v_me.role <> 'observer', 'Наблюдатели не голосуют');
  select * into v_room from rooms where id = p_room;
  select * into v_round from rounds where id = v_room.current_round_id for update;
  perform public._require(v_round.status = 'voting', 'Голосование уже завершено');
  perform public._require(p_skip or p_value = any (public._scale_values(v_room.scale, v_room.custom_scale)), 'Такой карты нет в шкале');
  insert into votes (round_id, participant_id, value) values (v_round.id, v_me.id, case when p_skip then null else p_value end)
  on conflict (round_id, participant_id) do update set value = excluded.value, updated_at = now();
  insert into vote_markers (round_id, participant_id, room_id, skipped) values (v_round.id, v_me.id, p_room, p_skip)
  on conflict (round_id, participant_id) do update set skipped = excluded.skipped, updated_at = now();
  update participants set last_seen_at = now() where id = v_me.id;
  perform public._maybe_auto_reveal(p_room);
end $$;

create or replace function public.retract_vote(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room); v_round rounds;
begin
  select r.* into v_round from rounds r join rooms ro on ro.current_round_id = r.id where ro.id = p_room;
  perform public._require(v_round.status = 'voting', 'Голосование уже завершено');
  delete from votes where round_id = v_round.id and participant_id = v_me.id;
  delete from vote_markers where round_id = v_round.id and participant_id = v_me.id;
end $$;

create or replace function public.reveal_round(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room); v_round rounds;
begin
  perform public._require(public._can_reveal(v_me), 'Открывать карты может только ведущий или участник с разрешением');
  select r.* into v_round from rounds r join rooms ro on ro.current_round_id = r.id where ro.id = p_room for update of r;
  if v_round.status <> 'voting' then return; end if;
  perform public._require(exists (select 1 from vote_markers where round_id = v_round.id), 'Пока никто не проголосовал');
  update rounds set status = 'revealed', revealed_at = now(), revealed_by = v_me.id where id = v_round.id;
end $$;

create or replace function public.restart_round(p_room uuid, p_topic text default '') returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room); v_current rounds; v_next uuid := gen_random_uuid();
begin
  perform public._require(public._can_reveal(v_me), 'Начать новый раунд может только ведущий');
  select r.* into v_current from rounds r join rooms ro on ro.current_round_id = r.id where ro.id = p_room for update of r;
  if v_current.status = 'voting' then update rounds set status = 'abandoned' where id = v_current.id; end if;
  insert into rounds (id, room_id, number, topic) values (v_next, p_room, v_current.number + 1, left(btrim(coalesce(p_topic, '')), 120));
  update rooms set current_round_id = v_next, updated_at = now() where id = p_room;
end $$;

create or replace function public.finalize_round(p_round uuid, p_value text) returns void
language plpgsql security definer set search_path = public as $$
declare v_round rounds; v_me participants;
begin
  select * into v_round from rounds where id = p_round;
  v_me := public._member(v_round.room_id);
  perform public._require(public._can_reveal(v_me), 'Фиксировать оценку может только ведущий');
  perform public._require(v_round.status = 'revealed', 'Сначала откройте карты');
  update rounds set final_estimate = nullif(left(btrim(p_value), 8), ''), finalized_by = v_me.id, finalized_at = now() where id = p_round;
end $$;

create or replace function public.set_topic(p_room uuid, p_topic text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room);
begin
  perform public._require(public._can_reveal(v_me), 'Менять задачу может только ведущий');
  update rounds set topic = left(btrim(p_topic), 120) where id = (select current_round_id from rooms where id = p_room);
end $$;

create or replace function public.update_room(p_room uuid, p_name text default null, p_settings jsonb default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room); v_room rooms; v_scale text; v_custom text[];
begin
  perform public._require(public._can_edit_settings(v_me), 'Менять настройки вам не разрешено');
  select * into v_room from rooms where id = p_room for update;
  v_scale := coalesce(p_settings->>'scale', v_room.scale);
  v_custom := coalesce((select array_agg(left(btrim(x), 6)) from jsonb_array_elements_text(p_settings->'customScale') x where btrim(x) <> ''), v_room.custom_scale);
  update rooms set
    name = coalesce(nullif(btrim(p_name), ''), name),
    scale = v_scale,
    custom_scale = v_custom,
    auto_reveal = coalesce((p_settings->>'autoReveal')::boolean, auto_reveal),
    -- only the owner may change who controls the room
    reveal_policy = case when v_me.role = 'owner' then coalesce(p_settings->>'revealPolicy', reveal_policy) else reveal_policy end,
    settings_policy = case when v_me.role = 'owner' then coalesce(p_settings->>'settingsPolicy', settings_policy) else settings_policy end,
    updated_at = now()
  where id = p_room;
  if v_scale <> v_room.scale or v_custom <> v_room.custom_scale then
    delete from votes where round_id = v_room.current_round_id and exists (select 1 from rounds where id = v_room.current_round_id and status = 'voting');
    delete from vote_markers where round_id = v_room.current_round_id and exists (select 1 from rounds where id = v_room.current_round_id and status = 'voting');
  end if;
  perform public._maybe_auto_reveal(p_room);
end $$;

create or replace function public.regenerate_invite(p_room uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room); v_code text := public._invite_code();
begin
  perform public._require(public._can_edit_settings(v_me), 'Недостаточно прав');
  update room_invitations set revoked_at = now() where room_id = p_room and revoked_at is null;
  insert into room_invitations (room_id, code, created_by) values (p_room, v_code, v_me.id);
  return v_code;
end $$;

create or replace function public.update_participant(p_target uuid, p_role public.participant_role default null, p_can_reveal boolean default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_target participants; v_me participants;
begin
  select * into v_target from participants where id = p_target and removed_at is null;
  perform public._require(v_target.id is not null, 'Участник не найден');
  v_me := public._member(v_target.room_id);
  perform public._require(v_target.id <> v_me.id and v_target.role <> 'owner', 'Нельзя изменить эту роль');
  perform public._require(v_me.role = 'owner' or (v_me.role = 'moderator' and v_target.role <> 'moderator'), 'Недостаточно прав');
  perform public._require(p_role is distinct from 'owner', 'Для передачи владения используйте transfer_ownership');
  perform public._require(p_role is distinct from 'moderator' or v_me.role = 'owner', 'Назначать модераторов может только владелец');
  perform public._require(p_can_reveal is null or v_me.role = 'owner', 'Выдавать разрешение может только владелец');
  update participants set
    role = coalesce(p_role, role),
    can_reveal = case when p_role = 'moderator' and role <> 'moderator' then true else coalesce(p_can_reveal, can_reveal) end
  where id = p_target;
  if p_role = 'observer' then
    delete from votes where participant_id = p_target and round_id = (select current_round_id from rooms where id = v_target.room_id);
    delete from vote_markers where participant_id = p_target and round_id = (select current_round_id from rooms where id = v_target.room_id);
  end if;
end $$;

create or replace function public.remove_participant(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_target participants; v_me participants;
begin
  select * into v_target from participants where id = p_target and removed_at is null;
  perform public._require(v_target.id is not null, 'Участник не найден');
  v_me := public._member(v_target.room_id);
  perform public._require(v_target.id <> v_me.id and v_target.role <> 'owner', 'Нельзя удалить этого участника');
  perform public._require(v_me.role = 'owner' or (v_me.role = 'moderator' and v_target.role <> 'moderator'), 'Недостаточно прав');
  update participants set removed_at = now() where id = p_target;
  delete from votes v using rounds r where v.round_id = r.id and r.status = 'voting' and v.participant_id = p_target;
  delete from vote_markers m using rounds r where m.round_id = r.id and r.status = 'voting' and m.participant_id = p_target;
  perform public._maybe_auto_reveal(v_target.room_id);
end $$;

create or replace function public.transfer_ownership(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_target participants; v_me participants;
begin
  select * into v_target from participants where id = p_target and removed_at is null;
  perform public._require(v_target.id is not null, 'Участник не найден');
  v_me := public._member(v_target.room_id);
  perform public._require(v_me.role = 'owner' and v_target.id <> v_me.id, 'Передать владение может только владелец');
  update participants set role = 'moderator' where id = v_me.id;
  update participants set role = 'owner', can_reveal = true where id = p_target;
  update rooms set owner_participant_id = p_target where id = v_target.room_id;
end $$;

create or replace function public.update_profile(p_room uuid, p_name text default null, p_avatar text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room);
begin
  perform public._require(p_avatar is null or p_avatar ~ '^preset:[a-z-]+$' or p_avatar like current_setting('app.storage_public_prefix', true) || '%' or p_avatar ~ '^https://', 'Неподдерживаемое изображение');
  update participants set name = coalesce(nullif(left(btrim(p_name), 32), ''), name), avatar = coalesce(p_avatar, avatar) where id = v_me.id;
end $$;

create or replace function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room); v_successor uuid;
begin
  update participants set removed_at = now(), presence = 'offline' where id = v_me.id;
  delete from votes v using rounds r where v.round_id = r.id and r.status = 'voting' and v.participant_id = v_me.id;
  delete from vote_markers m using rounds r where m.round_id = r.id and r.status = 'voting' and m.participant_id = v_me.id;
  if v_me.role = 'owner' then
    select id into v_successor from participants where room_id = p_room and removed_at is null
    order by array_position(array['owner','moderator','member','observer']::participant_role[], role), joined_at limit 1;
    if v_successor is not null then
      update participants set role = 'owner', can_reveal = true where id = v_successor;
      update rooms set owner_participant_id = v_successor where id = p_room;
    end if;
  end if;
  perform public._maybe_auto_reveal(p_room);
end $$;

-- Reactions are ephemeral: broadcast server-side so the author can't be spoofed, never stored.
create or replace function public.send_reaction(p_room uuid, p_emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room);
begin
  perform public._require(p_emoji = any (array['👍','👎','❤️','🔥','😂','🤔','👀','🎉','🚀','🫠','🫡','🐙']), 'Неизвестная реакция');
  perform realtime.send(
    jsonb_build_object('id', gen_random_uuid(), 'roomId', p_room, 'participantId', v_me.id, 'emoji', p_emoji, 'sentAt', (extract(epoch from now()) * 1000)::bigint),
    'reaction', 'room:' || p_room::text, true
  );
end $$;

-- ---------- Row Level Security ----------

alter table public.rooms enable row level security;
alter table public.participants enable row level security;
alter table public.rounds enable row level security;
alter table public.votes enable row level security;
alter table public.vote_markers enable row level security;
alter table public.room_invitations enable row level security;

create policy rooms_member_read on public.rooms for select to authenticated using (public.is_room_member(id));
create policy participants_member_read on public.participants for select to authenticated using (public.is_room_member(room_id));
create policy rounds_member_read on public.rounds for select to authenticated using (public.is_room_member(room_id));
create policy markers_member_read on public.vote_markers for select to authenticated using (public.is_room_member(room_id));
create policy invitations_member_read on public.room_invitations for select to authenticated using (public.is_room_member(room_id));
-- Own vote always; others' only after reveal.
create policy votes_hidden_until_reveal on public.votes for select to authenticated using (
  exists (select 1 from public.participants p where p.id = votes.participant_id and p.user_id = auth.uid())
  or exists (select 1 from public.rounds r where r.id = votes.round_id and r.status = 'revealed' and public.is_room_member(r.room_id))
);
-- No insert/update/delete policies: all writes go through the RPCs above.

revoke all on all tables in schema public from anon;
grant select on all tables in schema public to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.create_room, public.preview_room, public.join_room, public.heartbeat, public.cast_vote, public.retract_vote,
  public.reveal_round, public.restart_round, public.finalize_round, public.set_topic, public.update_room,
  public.regenerate_invite, public.update_participant, public.remove_participant, public.transfer_ownership,
  public.update_profile, public.leave_room, public.send_reaction, public.is_room_member, public.effective_host,
  public.my_membership
to authenticated;

-- ---------- Realtime ----------

alter publication supabase_realtime add table public.rooms, public.participants, public.rounds, public.vote_markers, public.votes, public.room_invitations;

-- Private broadcast channel `room:<uuid>`: members may listen; only send_reaction() publishes.
create policy room_channel_listen on realtime.messages for select to authenticated using (
  realtime.topic() like 'room:%'
  and public.is_room_member(nullif(substring(realtime.topic() from '^room:([0-9a-f-]{36})$'), '')::uuid)
);

-- ---------- Storage: uploaded avatars ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

-- Files live under `<auth.uid()>/<file>`; users manage only their own folder.
create policy avatars_public_read on storage.objects for select using (bucket_id = 'avatars');
create policy avatars_own_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_own_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_own_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
