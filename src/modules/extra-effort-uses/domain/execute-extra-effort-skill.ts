import type { D20Roller } from "../../check-resolution";
import {
  resolveCharacterSkillCheckOutcome,
} from "../../skill-resolution";
import type { SessionState } from "../../session-state";
import { executeExtraEffortBonus } from "./execute-extra-effort-bonus";
import type {
  ExtraEffortSkillRequest,
  ExtraEffortSkillResult,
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

function validateRequest(request: ExtraEffortSkillRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort skill request must be an object");
  }
  assertOwnProperties(
    request,
    ["extraEffort", "participantId", "skill"],
    "extra-effort skill request fields must be own properties",
  );
  if (typeof request.extraEffort !== "object" || request.extraEffort === null) {
    throw new Error("extra-effort skill bonus must be an object");
  }
  if (typeof request.skill !== "object" || request.skill === null) {
    throw new Error("extra-effort skill check must be an object");
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error("extra-effort skill participant id must not be empty");
  }
  if (request.extraEffort.checkKind !== "pericia") {
    throw new Error("extra-effort skill bonus kind must be pericia");
  }
  if (request.extraEffort.participantId !== request.participantId) {
    throw new Error("extra-effort skill participant must match actor");
  }
}

export function executeExtraEffortSkill(
  session: SessionState,
  request: ExtraEffortSkillRequest,
  rollD20?: D20Roller,
): ExtraEffortSkillResult {
  validateRequest(request);
  const bonus = executeExtraEffortBonus(session, request.extraEffort);
  const resolution = resolveCharacterSkillCheckOutcome(
    {
      ...request.skill,
      modifiers: [...(request.skill.modifiers ?? []), bonus.modifier],
      session: bonus.session,
      participantId: request.participantId,
    },
    rollD20,
  );

  return {
    request,
    bonus,
    resolution,
    session: bonus.session,
  };
}
