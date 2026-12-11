-- Optional task titles, shorter Fibonacci scale, no "?" card.

alter table public.rooms add column if not exists task_titles boolean not null default false;

create or replace function public._scale_values(p_scale text, p_custom text[]) returns text[]
language sql immutable as $$
  select case p_scale
    when 'fibonacci' then array['0','1','2','3','5','8']
    when 'modified'  then array['0','½','1','2','3','5','8','13','20','40','100']
    when 'tshirt'    then array['XS','S','M','L','XL','XXL']
    when 'powers'    then array['0','1','2','4','8','16','32','64']
    else p_custom end
$$;

drop function if exists public.create_room(text, text, text, text[], text, text, boolean);

create function public.create_room(
  p_name text, p_owner_name text, p_scale text default 'fibonacci', p_custom_scale text[] default '{}',
  p_reveal_policy text default 'owner', p_settings_policy text default 'owner', p_auto_reveal boolean default true,
  p_task_titles boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_room uuid := gen_random_uuid(); v_owner uuid := gen_random_uuid(); v_round uuid := gen_random_uuid(); v_code text := public._invite_code();
begin
  perform public._require(auth.uid() is not null, 'Требуется сессия');
  insert into rooms (id, name, owner_participant_id, current_round_id, scale, custom_scale, reveal_policy, settings_policy, auto_reveal, task_titles)
  values (v_room, btrim(p_name), v_owner, v_round, p_scale, coalesce(p_custom_scale, '{}'), p_reveal_policy, p_settings_policy, p_auto_reveal, coalesce(p_task_titles, false));
  insert into participants (id, room_id, user_id, name, avatar, role, can_reveal)
  values (v_owner, v_room, auth.uid(), btrim(p_owner_name), public._pick_avatar(v_room), 'owner', true);
  insert into rounds (id, room_id, number) values (v_round, v_room, 1);
  insert into room_invitations (room_id, code, created_by) values (v_room, v_code, v_owner);
  return jsonb_build_object('room_id', v_room, 'participant_id', v_owner, 'invite_code', v_code);
end $$;

revoke execute on function public.create_room(text, text, text, text[], text, text, boolean, boolean) from public, anon;
grant execute on function public.create_room(text, text, text, text[], text, text, boolean, boolean) to authenticated;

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
    task_titles = coalesce((p_settings->>'taskTitles')::boolean, task_titles),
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
