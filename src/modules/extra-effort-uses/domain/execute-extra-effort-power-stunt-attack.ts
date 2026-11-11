import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  executePowerAttack,
  type PowerAttackUseResult,
} from "../../power-uses";
import type { SessionState } from "../../session-state";
import { executeExtraEffortPowerStunt } from "./execute-extra-effort-power-stunt";
import type {
  ExtraEffortPowerStuntAttackRequest,
  ExtraEffortPowerStuntAttackResult,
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

function validateRequest(request: ExtraEffortPowerStuntAttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "extra-effort power stunt attack request must be an object",
    );
  }
  assertOwnProperties(
    request,
    [
      "participantId",
      "turnKey",
      "alternativePowerId",
      "alternativeEffectId",
      "use",
    ],
    "extra-effort power stunt attack request fields must be own properties",
  );
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("extra-effort power stunt attack use must be an object");
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error(
      "extra-effort power stunt attack participant id must not be empty",
    );
  }
  if (typeof request.turnKey !== "string" || request.turnKey.trim() === "") {
    throw new Error(
      "extra-effort power stunt attack turn key must not be empty",
    );
  }
  if (request.participantId !== request.use.actorId) {
    throw new Error(
      "extra-effort power stunt attack participant must match actor",
    );
  }
  if (request.use.rule.effectId !== request.alternativeEffectId) {
    throw new Error("extra-effort power stunt effect must match attack effect");
  }
}

export function executeExtraEffortPowerStuntAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExtraEffortPowerStuntAttackRequest,
  rollD20?: D20Roller,
): ExtraEffortPowerStuntAttackResult {
  validateRequest(request);
  const power = executeExtraEffortPowerStunt(session, {
    participantId: request.participantId,
    turnKey: request.turnKey,
    power: request.use.power,
    alternativePowerId: request.alternativePowerId,
    alternativeEffectId: request.alternativeEffectId,
  });
  const attack: PowerAttackUseResult = executePowerAttack(
    encounter,
    {
      ...request.use,
      power: power.alternative,
    },
    rollD20,
    power.session,
  );

  return {
    request,
    power,
    attack,
    session: power.session,
    encounter: attack.execution.encounter,
  };
}
