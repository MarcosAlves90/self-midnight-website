import type { EncounterState } from "./types";

export function combatRoundNumber(state: Pick<EncounterState, "round" | "combatRoundOffset">): number {
  return state.round - (state.combatRoundOffset ?? 0);
}
