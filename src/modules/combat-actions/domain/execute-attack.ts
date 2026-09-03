import {
  type EncounterActionType,
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  resolveAttack,
  type AttackRequest,
  type AttackResolution,
} from "../../combat-resolution";
import type { D20Roller } from "../../check-resolution";
import {
  consumeEncounterAction,
  validateEncounterActionType,
} from "./consume-encounter-action";

export interface AttackExecutionRequest {
  attack: AttackRequest;
  actionType: EncounterActionType;
}

export interface AttackExecutionResult {
  request: AttackExecutionRequest;
  resolution: AttackResolution;
  encounter: EncounterState;
  action: EncounterEvent;
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))) {
    throw new Error(message);
  }
}

function validateRequest(request: AttackExecutionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("attack execution request must be an object");
  }
  assertOwnProperties(
    request,
    ["attack", "actionType"],
    "attack execution request fields must be own properties",
  );
  validateEncounterActionType(request.actionType, "attack action type is invalid");
}

export function executeAttack(
  encounter: EncounterState,
  request: AttackExecutionRequest,
  rollD20?: D20Roller,
): AttackExecutionResult {
  validateRequest(request);
  const resolution = resolveAttack(request.attack, rollD20);
  const consumed = consumeEncounterAction(
    encounter,
    request.attack.attackerId,
    request.actionType,
  );

  return {
    request,
    resolution,
    encounter: consumed.encounter,
    action: consumed.action,
  };
}
