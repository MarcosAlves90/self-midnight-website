import type { EncounterState } from "@/modules/encounter-state";
import { expireMissedAfflictionConcentration } from "./manage-affliction-concentration";
import { pruneNullifySuppression } from "./manage-nullify-concentration";
import { pruneConcentrationWeaken } from "./manage-weaken-concentration";

/** Delay leaves the current turn open within the round; only a passed deadline expires it. */
export function pruneEncounterConcentration(
  next: EncounterState,
  completedTurn?: EncounterState,
): EncounterState {
  return pruneNullifySuppression(
    pruneConcentrationWeaken(
      expireMissedAfflictionConcentration(completedTurn, next),
      completedTurn,
    ),
    completedTurn,
  );
}
