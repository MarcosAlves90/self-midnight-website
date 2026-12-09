import { canScoreEncounterCritical, canUseEncounterMinionRoutine } from "../../encounter-state/domain/takedown";
import {
  ATTACKED_REACTION_TRIGGER_KIND,
  applyEncounterEvent,
  validateEncounterActionNature,
  type EncounterActionNature,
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
import {
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import { AID_SOURCE } from "./execute-aid";
import {
  assertEncounterActionAllowed,
  consumeEncounterAction,
  validateEncounterActionType,
} from "./consume-encounter-action";

export interface AttackExecutionRequest {
  attack: AttackRequest;
  actionType: EncounterActionType;
  actionNature?: EncounterActionNature;
  defenselessMode?: DefenselessAttackMode;
  reactionTrigger?: EncounterReactionTrigger;
  reactionTriggerId?: string;
}

export interface AttackExecutionResult {
  request: AttackExecutionRequest;
  resolution: AttackResolution;
  criticalHit: boolean;
  defenseless?: DefenselessAttackResolution;
  emittedReactionTrigger?: EncounterReactionTrigger;
  encounter: EncounterState;
  action: EncounterEvent;
  session?: SessionState;
  sessionEvents: readonly SessionEvent[];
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
    !Object.prototype.hasOwnProperty.call(request, "actionNature") &&
    "actionNature" in request
  ) {
    throw new Error("attack execution request fields must be own properties");
  }
  validateEncounterActionNature(
    request.actionNature,
    "attack action nature is invalid",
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
  if (
    !Object.prototype.hasOwnProperty.call(request, "reactionTriggerId") &&
    "reactionTriggerId" in request
  ) {
    throw new Error("attack execution request fields must be own properties");
  }
  if (
    request.reactionTriggerId !== undefined &&
    (typeof request.reactionTriggerId !== "string" ||
      request.reactionTriggerId.trim() === "")
  ) {
    throw new Error("attack reaction trigger id must not be empty");
  }
}

export function isConfirmedCritical(resolution: AttackResolution): boolean {
  return (
    resolution.outcome === "hit" &&
    resolution.check.request.rollSource !== "ultimate-effort" &&
    resolution.check.request.d20 >= (resolution.request.criticalThreatMinimum ?? 20) &&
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
  if (request.attack.attackRollSource === "minion-routine" &&
      !canUseEncounterMinionRoutine(encounter, request.attack.attackerId, request.attack.targetId))
    throw new Error("Só um personagem que não seja capanga pode usar um ataque de rotina contra um capanga.");
  assertEncounterActionAllowed(
    encounter,
    request.attack.attackerId,
    request.actionType,
    session,
    request.reactionTrigger,
    request.actionNature,
  );
  const emittedReactionTrigger =
    request.reactionTriggerId === undefined
      ? undefined
      : {
          id: request.reactionTriggerId,
          kind: ATTACKED_REACTION_TRIGGER_KIND,
          participantId: request.attack.targetId,
          sourceParticipantId: request.attack.attackerId,
        };
  const encounterWithEmittedReactionTrigger =
    emittedReactionTrigger === undefined
      ? encounter
      : applyEncounterEvent(encounter, {
          type: "record-reaction-trigger",
          trigger: emittedReactionTrigger,
        }).state;
  const temporary =
    session === undefined
      ? undefined
      : consumeTemporaryModifiersForCheck(
          session,
          request.attack.attackerId,
          "ataque",
          [request.attack.targetId],
          AID_SOURCE,
        );
  const attack =
    temporary === undefined
      ? request.attack
      : {
          ...request.attack,
          modifiers: [...request.attack.modifiers, ...temporary.modifiers],
        };
  // Validate the reducer's turn budget before drawing any dice. The transition
  // is immutable and is returned only if resolution succeeds.
  const consumed = consumeEncounterAction(
    encounterWithEmittedReactionTrigger,
    attack.attackerId,
    request.actionType,
    temporary?.state,
    request.reactionTrigger,
    request.actionNature,
  );
  const targetDefense = request.attack.targetDefense;
  const defenselessMode =
    request.defenselessMode ??
    (targetDefense.defenseless === true ? "normal" : undefined);
  const defenseless =
    defenselessMode === undefined
      ? undefined
      : resolveDefenselessAttack({ attack, mode: defenselessMode }, rollD20);
  const resolution = defenseless?.attack ?? resolveAttack(attack, rollD20);
  const criticalAllowed = canScoreEncounterCritical(encounter, attack.attackerId, attack.targetId);
  const criticalHit = criticalAllowed && ((defenseless?.criticalHit ?? false) || isConfirmedCritical(resolution));
  return {
    request,
    resolution,
    criticalHit,
    ...(defenseless === undefined ? {} : { defenseless: { ...defenseless, criticalHit: criticalAllowed && defenseless.criticalHit } }),
    ...(emittedReactionTrigger === undefined ? {} : { emittedReactionTrigger }),
    encounter: consumed.encounter,
    action: consumed.action,
    ...(temporary === undefined ? {} : { session: temporary.state }),
    sessionEvents: temporary?.events ?? [],
  };
}
