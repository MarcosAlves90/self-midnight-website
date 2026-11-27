import type { EncounterState } from "./types";

export class InterposePendingError extends Error {
  constructor() {
    super("Resolva a Interposição pendente antes de alterar o encontro.");
    this.name = "InterposePendingError";
  }
}

/** A direct hit cannot be altered between opening the reaction and resolving it. */
export function assertEncounterMutationAllowed(
  state: Pick<EncounterState, "interposeWindow">,
): void {
  if (state.interposeWindow) throw new InterposePendingError();
}
