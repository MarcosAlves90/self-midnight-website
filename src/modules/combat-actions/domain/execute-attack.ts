import {
  type EncounterActionType,
  type EncounterEvent,
  type EncounterReactionTrigger,
  type EncounterState,
} from "../../encounter-state";
import {
  resolveAttack,
  resolveDefenselessAttack,
  type AttackRequest,
  type AttackResolution,
  type DefenselessAttackMode,
  type DefenselessAttackResolution,
} from "../../combat-resolution";
import type { D20Roller } from "../../check-resolution";
import type { SessionState } from "../../session-state";
import {
  assertEncounterActionAllowed,
  consumeEncounterAction,
  validateEncounterActionType,
} from "./consume-encounter-action";

export interface AttackExecutionRequest {
  attack: AttackRequest;
  actionType: EncounterActionType;
  defenselessMode?: DefenselessAttackMode;
  reactionTrigger?: EncounterReactionTrigger;
}

export interface AttackExecutionResult {
  request: AttackExecutionRequest;
  resolution: AttackResolution;
  criticalHit: boolean;
  defenseless?: DefenselessAttackResolution;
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

function validateRequest(request: AttackExecutionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("attack execution request must be an object");
  }
  assertOwnProperties(
    request,
    ["attack", "actionType"],
    "attack execution request fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "defenselessMode") &&
    "defenselessMode" in request
  ) {
    throw new Error("attack execution request fields must be own properties");
  }
  validateEncounterActionType(
    request.actionType,
    "attack action type is invalid",
  );
  if (
    request.defenselessMode !== undefined &&
    request.defenselessMode !== "routine" &&
    request.defenselessMode !== "normal"
  ) {
    throw new Error("attack defenseless mode is invalid");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "reactionTrigger") &&
    "reactionTrigger" in request
  ) {
    throw new Error("attack execution request fields must be own properties");
  }
}

function isConfirmedNaturalCritical(resolution: AttackResolution): boolean {
  return (
    resolution.check.naturalResult === "attack-threat" &&
    resolution.check.total >= resolution.check.request.target.value
  );
}

export function executeAttack(
  encounter: EncounterState,
  request: AttackExecutionRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): AttackExecutionResult {
  validateRequest(request);
  assertEncounterActionAllowed(
    encounter,
    request.attack.attackerId,
    request.actionType,
    session,
    request.reactionTrigger,
  );
  const targetDefense = request.attack.targetDefense;
  const defenselessMode =
    request.defenselessMode ??
    (targetDefense.defenseless === true ? "normal" : undefined);
  const defenseless =
    defenselessMode === undefined
      ? undefined
      : resolveDefenselessAttack(
          { attack: request.attack, mode: defenselessMode },
          rollD20,
        );
  const resolution =
    defenseless?.attack ?? resolveAttack(request.attack, rollD20);
  const criticalHit =
    (defenseless?.criticalHit ?? false) ||
    isConfirmedNaturalCritical(resolution);
  const consumed = consumeEncounterAction(
    encounter,
    request.attack.attackerId,
    request.actionType,
    session,
    request.reactionTrigger,
  );

  return {
    request,
    resolution,
    criticalHit,
    ...(defenseless === undefined ? {} : { defenseless }),
    encounter: consumed.encounter,
    action: consumed.action,
  };
}
