import {
  executeAttack,
  type AttackExecutionRequest,
  type AttackExecutionResult,
} from "../../combat-actions";
import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";
import { executeExtraEffortBonus } from "./execute-extra-effort-bonus";
import type {
  ExtraEffortAttackRequest,
  ExtraEffortAttackResult,
} from "./types";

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

function validateRequest(request: ExtraEffortAttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort attack request must be an object");
  }
  assertOwnProperties(
    request,
    ["extraEffort", "attack"],
    "extra-effort attack request fields must be own properties",
  );
  if (typeof request.extraEffort !== "object" || request.extraEffort === null) {
    throw new Error("extra-effort attack bonus must be an object");
  }
  if (typeof request.attack !== "object" || request.attack === null) {
    throw new Error("extra-effort attack execution must be an object");
  }
  if (
    typeof request.attack.attack !== "object" ||
    request.attack.attack === null
  ) {
    throw new Error("extra-effort attack must be an object");
  }
  if (request.extraEffort.checkKind !== "ataque") {
    throw new Error("extra-effort attack bonus kind must be ataque");
  }
  if (request.extraEffort.participantId !== request.attack.attack.attackerId) {
    throw new Error("extra-effort attack participant must match attacker");
  }
}

export function executeExtraEffortAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExtraEffortAttackRequest,
  rollD20?: D20Roller,
): ExtraEffortAttackResult {
  validateRequest(request);
  const bonus = executeExtraEffortBonus(session, request.extraEffort);
  const attackRequest: AttackExecutionRequest = {
    ...request.attack,
    attack: {
      ...request.attack.attack,
      modifiers: [...request.attack.attack.modifiers, bonus.modifier],
    },
  };
  const attack: AttackExecutionResult = executeAttack(
    encounter,
    attackRequest,
    rollD20,
    bonus.session,
  );

  return {
    request,
    bonus,
    attack,
    session: bonus.session,
    encounter: attack.encounter,
  };
}
