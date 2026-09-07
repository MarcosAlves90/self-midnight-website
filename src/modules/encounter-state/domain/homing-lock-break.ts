import { applyEncounterEvent } from "./encounter-state";
import type { EncounterState } from "./types";
import {
  assertHomingLockBreakAuthorized,
  type HomingLockBreakAuthorization,
  type HomingLockBreakObservation,
} from "../../power-uses/domain/homing-lock";

export function applyAuthorizedHomingLockBreak(
  state: EncounterState,
  observation: HomingLockBreakObservation,
  authorization: HomingLockBreakAuthorization,
): { state: EncounterState; changed: boolean } {
  assertHomingLockBreakAuthorized(observation, authorization);
  return applyEncounterEvent(state, {
    type: "break-homing-locks",
    observation,
  });
}
