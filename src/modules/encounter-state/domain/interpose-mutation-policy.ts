import type { EncounterState } from "./types";

export class EncounterMutationBlockedError extends Error {
  constructor(public readonly reason: "interpose" | "adventure" = "interpose") {
    super(reason === "adventure" ? "Ative este mapa na aventura antes de alterá-lo." :
      "Resolva a Interposição pendente antes de alterar o encontro.");
    this.name = reason === "interpose" ? "InterposePendingError" : "AdventureMapPausedError";
  }
}

/** Retain the existing route-level 409 handlers while sharing the write fence. */
export { EncounterMutationBlockedError as InterposePendingError };

export function assertAdventureMapWritable(state: Pick<EncounterState, "standaloneAdventure">): void {
  if (state.standaloneAdventure?.paused) throw new EncounterMutationBlockedError("adventure");
}

/** A direct hit cannot be altered between opening the reaction and resolving it.
 * Only the active map may accumulate changes belonging to the adventure. */
export function assertEncounterMutationAllowed(
  state: Pick<EncounterState, "interposeWindow" | "standaloneAdventure">,
): void {
  assertAdventureMapWritable(state);
  if (state.interposeWindow) throw new EncounterMutationBlockedError();
}
