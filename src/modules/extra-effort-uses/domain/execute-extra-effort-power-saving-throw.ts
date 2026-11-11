import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  executePowerSavingThrowWithSession,
  type PowerSavingThrowWithSessionResult,
} from "../../power-uses";
import type { SessionState } from "../../session-state";
import { getPowerSavingThrowDifficulty } from "../../power-uses";
import { executeExtraEffortPower } from "./execute-extra-effort-power";
import type {
  ExtraEffortPowerSavingThrowRequest,
  ExtraEffortPowerSavingThrowResult,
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

function validateRequest(request: ExtraEffortPowerSavingThrowRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "extra-effort power saving throw request must be an object",
    );
  }
  assertOwnProperties(
    request,
    ["participantId", "turnKey", "use"],
    "extra-effort power saving throw request fields must be own properties",
  );
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("extra-effort power saving throw use must be an object");
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error(
      "extra-effort power saving throw participant id must not be empty",
    );
  }
  if (typeof request.turnKey !== "string" || request.turnKey.trim() === "") {
    throw new Error(
      "extra-effort power saving throw turn key must not be empty",
    );
  }
  if (request.participantId !== request.use.actorId) {
    throw new Error(
      "extra-effort power saving throw participant must match actor",
    );
  }
}

function enhancedDifficulty(
  request: ExtraEffortPowerSavingThrowRequest,
  baseRank: number,
  rankDelta: number,
) {
  const difficulty = request.use.difficulty;
  if (difficulty === undefined) {
    return getPowerSavingThrowDifficulty(baseRank + rankDelta);
  }
  return { ...difficulty, value: difficulty.value + rankDelta };
}

export function executeExtraEffortPowerSavingThrow(
  encounter: EncounterState,
  session: SessionState,
  request: ExtraEffortPowerSavingThrowRequest,
  rollD20?: D20Roller,
): ExtraEffortPowerSavingThrowResult {
  validateRequest(request);
  const power = executeExtraEffortPower(session, {
    participantId: request.participantId,
    turnKey: request.turnKey,
    power: request.use.power,
    effectId: request.use.rule.effectId,
  });
  const useRequest = {
    ...request.use,
    difficulty: enhancedDifficulty(
      request,
      power.effect.rank,
      power.enhancedEffect.rank - power.effect.rank,
    ),
  };
  const use: PowerSavingThrowWithSessionResult =
    executePowerSavingThrowWithSession(
      encounter,
      power.session,
      useRequest,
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
