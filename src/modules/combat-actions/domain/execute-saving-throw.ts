import type { D20Roller } from "../../check-resolution";
import type { SessionState } from "../../session-state";
import type {
  EncounterActionType,
  EncounterEvent,
  EncounterReactionTrigger,
  EncounterState,
} from "../../encounter-state";
import {
  resolveSavingThrow,
  type SavingThrowRequest,
  type SavingThrowResolution,
} from "../../combat-resolution";
import {
  assertEncounterActionAllowed,
  consumeEncounterAction,
  validateEncounterActionType,
} from "./consume-encounter-action";

export interface SavingThrowExecutionRequest {
  savingThrow: SavingThrowRequest;
  actionType: EncounterActionType;
  reactionTrigger?: EncounterReactionTrigger;
}

export interface SavingThrowExecutionResult {
  request: SavingThrowExecutionRequest;
  resolution: SavingThrowResolution;
  encounter: EncounterState;
  action: EncounterEvent;
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function validateRequest(request: SavingThrowExecutionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("saving throw execution request must be an object");
  }
  assertOwnProperties(
    request,
    ["savingThrow", "actionType"],
    "saving throw execution request fields must be own properties",
  );
  validateEncounterActionType(
    request.actionType,
    "saving throw action type is invalid",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "reactionTrigger") &&
    "reactionTrigger" in request
  ) {
    throw new Error(
      "saving throw execution request fields must be own properties",
    );
  }
}

export function executeSavingThrow(
  encounter: EncounterState,
  request: SavingThrowExecutionRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): SavingThrowExecutionResult {
  validateRequest(request);
  assertEncounterActionAllowed(
    encounter,
    request.savingThrow.attackerId,
    request.actionType,
    session,
    request.reactionTrigger,
  );
  const resolution = resolveSavingThrow(request.savingThrow, rollD20);
  const consumed = consumeEncounterAction(
    encounter,
    request.savingThrow.attackerId,
    request.actionType,
    session,
    request.reactionTrigger,
  );

  return {
    request,
    resolution,
    encounter: consumed.encounter,
    action: consumed.action,
  };
}
