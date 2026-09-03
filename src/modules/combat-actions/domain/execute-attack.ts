import {
  applyEncounterEvent,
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

const ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "free",
];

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
  if (!ACTION_TYPES.includes(request.actionType)) {
    throw new Error("attack action type is invalid");
  }
}

export function executeAttack(
  encounter: EncounterState,
  request: AttackExecutionRequest,
  rollD20?: D20Roller,
): AttackExecutionResult {
  validateRequest(request);
  const resolution = resolveAttack(request.attack, rollD20);
  const action: EncounterEvent = {
    type: "spend-action",
    participantId: request.attack.attackerId,
    actionType: request.actionType,
  };
  const applied = applyEncounterEvent(encounter, action);

  return {
    request,
    resolution,
    encounter: applied.state,
    action,
  };
}
