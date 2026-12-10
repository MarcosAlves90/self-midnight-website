import type { EncounterState } from "./types";

/** Plain Create places a stationary object, never a combatant with its own turn. */
export function isCreatedObjectParticipant(state: EncounterState, id: string): boolean {
  return Object.hasOwn(state.participants, id) && state.participants[id].kind === "object" &&
    (state.sustainedObjectEffects?.some((effect) => effect.kind === "created" && effect.objectId === id) ?? false);
}

export function listCreatedObjectParticipantIds(state: Pick<EncounterState, "participants" | "sustainedObjectEffects">): string[] {
  return (state.sustainedObjectEffects ?? []).flatMap((effect) =>
    effect.kind === "created" && Object.hasOwn(state.participants, effect.objectId) &&
      state.participants[effect.objectId].kind === "object" ? [effect.objectId] : []);
}

export function listEncounterMapParticipantIds(state: Pick<EncounterState, "participants" | "initiativeOrder" | "sustainedObjectEffects">): readonly string[] {
  return state.initiativeOrder.length > 0
    ? [...state.initiativeOrder, ...listCreatedObjectParticipantIds(state)]
    : Object.keys(state.participants);
}
