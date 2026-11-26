import { DAMAGE_RESISTANCE_SOURCE } from "./damage-recovery";
import type { ConstructDamageMilestone, SessionState } from "./types";

export function appendConstructDamageMilestone(
  state: SessionState,
  participantId: string,
  kind: ConstructDamageMilestone["kind"],
): SessionState {
  const participant = state.participants[participantId];
  if (participant?.kind !== "character" || participant.noStamina !== true) {
    return state;
  }
  const milestone: ConstructDamageMilestone = {
    participantId,
    kind,
    historicalDamage: participant.damage,
    conditions: participant.conditions
      .filter(({ source }) => source === DAMAGE_RESISTANCE_SOURCE)
      .map(({ label }) => label),
    toughnessPenalty: participant.temporaryModifiers
      .filter(
        (modifier) =>
          modifier.source === DAMAGE_RESISTANCE_SOURCE &&
          modifier.value < 0 &&
          modifier.appliesTo?.includes("salvamento"),
      )
      .reduce((total, modifier) => total + modifier.value, 0),
  };
  return {
    ...state,
    constructDamageHistory: [
      ...(state.constructDamageHistory ?? []).slice(-99),
      milestone,
    ],
  };
}
