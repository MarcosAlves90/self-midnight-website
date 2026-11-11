import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  executePowerSavingThrowWithSession,
  type PowerSavingThrowWithSessionResult,
} from "../../power-uses";
import type { SessionState } from "../../session-state";
import { executeExtraEffortPowerStunt } from "./execute-extra-effort-power-stunt";
import type {
  ExtraEffortPowerStuntSavingThrowRequest,
  ExtraEffortPowerStuntSavingThrowResult,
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

function validateRequest(
  request: ExtraEffortPowerStuntSavingThrowRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "extra-effort power stunt saving throw request must be an object",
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
    "extra-effort power stunt saving throw request fields must be own properties",
  );
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error(
      "extra-effort power stunt saving throw use must be an object",
    );
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error(
      "extra-effort power stunt saving throw participant id must not be empty",
    );
  }
  if (typeof request.turnKey !== "string" || request.turnKey.trim() === "") {
    throw new Error(
      "extra-effort power stunt saving throw turn key must not be empty",
    );
  }
  if (request.participantId !== request.use.actorId) {
    throw new Error(
      "extra-effort power stunt saving throw participant must match actor",
    );
  }
  if (request.use.rule.effectId !== request.alternativeEffectId) {
    throw new Error(
      "extra-effort power stunt effect must match saving throw effect",
    );
  }
}

export function executeExtraEffortPowerStuntSavingThrow(
  encounter: EncounterState,
  session: SessionState,
  request: ExtraEffortPowerStuntSavingThrowRequest,
  rollD20?: D20Roller,
): ExtraEffortPowerStuntSavingThrowResult {
  validateRequest(request);
  const power = executeExtraEffortPowerStunt(session, {
    participantId: request.participantId,
    turnKey: request.turnKey,
    power: request.use.power,
    alternativePowerId: request.alternativePowerId,
    alternativeEffectId: request.alternativeEffectId,
  });
  const use: PowerSavingThrowWithSessionResult =
    executePowerSavingThrowWithSession(
      encounter,
      power.session,
      {
        ...request.use,
        power: power.alternative,
      },
      rollD20,
    );

  return {
    request,
    power,
    use,
    session: use.session,
    encounter: use.execution.encounter,
  };
}
