import { getDefendedWeaponWindow } from "../domain/defended-weapon-window";
import { getRedirectAttackWindow } from "../domain/redirect-trick";
import { getTakedownWindow } from "../domain/takedown";
import type { EncounterState } from "../domain/types";

export type TabletopReactionAction = "takedown-attack" | "redirect-attack" | "weapon-defense-reaction" | "counter-disarm";

export function getTabletopReactionWindowActors(state: EncounterState, version: number) {
  const rows: Partial<Record<TabletopReactionAction, string>> = {};
  const takedown = state.takedownWindow?.actorId;
  if (takedown && getTakedownWindow(state, takedown, version)) rows["takedown-attack"] = takedown;
  const redirect = state.redirectAttackWindow?.tricksterId;
  if (redirect && getRedirectAttackWindow(state, redirect, version)) rows["redirect-attack"] = redirect;
  const defender = state.defendedWeaponWindow?.defenderId;
  if (defender && getDefendedWeaponWindow(state, defender, version)) rows["weapon-defense-reaction"] = defender;
  const counter = state.pendingDisarmCounter;
  if (counter && state.started && state.round === counter.round && version === counter.allowedVersion &&
      (counter.activeParticipantId ?? counter.attackerId) === state.activeParticipantId &&
      Object.hasOwn(state.participants, counter.weaponObjectId) &&
      state.participants[counter.weaponObjectId]?.heldByParticipantId === counter.attackerId)
    rows["counter-disarm"] = counter.defenderId;
  return rows;
}
