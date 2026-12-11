-- Revote: reopen the revealed current round instead of fixing a final estimate.
-- The round keeps its id and number, so history shows the result of the latest vote.
create or replace function public.revote_round(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_me participants := public._member(p_room); v_round rounds;
begin
  perform public._require(public._can_reveal(v_me), 'Запустить переголосование может только ведущий или участник с разрешением');
  select r.* into v_round from rounds r join rooms ro on ro.current_round_id = r.id where ro.id = p_room for update of r;
  if v_round.status <> 'revealed' then return; end if;
  delete from votes where round_id = v_round.id;
  delete from vote_markers where round_id = v_round.id;
  update rounds set
    status = 'voting',
    revealed_at = null,
    revealed_by = null,
    revealed_automatically = false,
    final_estimate = null,
    finalized_by = null,
    finalized_at = null
  where id = v_round.id;
  update rooms set updated_at = now() where id = p_room;
end $$;

revoke execute on function public.revote_round(uuid) from public, anon;
grant execute on function public.revote_round(uuid) to authenticated;

-- Final estimates are no longer fixed manually; history shows the average of the votes.
drop function if exists public.finalize_round(uuid, text);
