import { applyEncounterEvent } from "./encounter-state";
import type { EncounterEvent, EncounterState } from "./types";
import {
  assertHomingLockBreakAuthorized,
  type HomingLockBreakAuthorization,
  type HomingLockBreakObservation,
} from "../../power-uses/domain/homing-lock";

export type AuthorizedHomingLockBreakEvent = Extract<
  EncounterEvent,
  { type: "break-homing-locks" }
>;

export function createAuthorizedHomingLockBreakEvent(
  observation: HomingLockBreakObservation,
  authorization: HomingLockBreakAuthorization,
): AuthorizedHomingLockBreakEvent {
  assertHomingLockBreakAuthorized(observation, authorization);
  return {
    type: "break-homing-locks",
    observation: structuredClone(observation),
  };
}

export function applyAuthorizedHomingLockBreak(
  state: EncounterState,
  observation: HomingLockBreakObservation,
  authorization: HomingLockBreakAuthorization,
): { state: EncounterState; changed: boolean } {
  return applyEncounterEvent(
    state,
    createAuthorizedHomingLockBreakEvent(observation, authorization),
  );
}
