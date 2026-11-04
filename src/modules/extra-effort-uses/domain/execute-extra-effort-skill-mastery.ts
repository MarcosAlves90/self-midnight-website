import {
  resolveCharacterSkillMasteryCheckOutcome,
} from "../../skill-resolution";
import type { SessionState } from "../../session-state";
import { executeExtraEffortBonus } from "./execute-extra-effort-bonus";
import type {
  ExtraEffortSkillMasteryRequest,
  ExtraEffortSkillMasteryResult,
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

function validateRequest(request: ExtraEffortSkillMasteryRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort skill mastery request must be an object");
  }
  assertOwnProperties(
    request,
    ["extraEffort", "participantId", "skill"],
    "extra-effort skill mastery request fields must be own properties",
  );
  if (typeof request.extraEffort !== "object" || request.extraEffort === null) {
    throw new Error("extra-effort skill mastery bonus must be an object");
  }
  if (typeof request.skill !== "object" || request.skill === null) {
    throw new Error("extra-effort skill mastery check must be an object");
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error("extra-effort skill mastery participant id must not be empty");
  }
  if (request.extraEffort.checkKind !== "pericia") {
    throw new Error("extra-effort skill mastery bonus kind must be pericia");
  }
  if (request.extraEffort.participantId !== request.participantId) {
    throw new Error("extra-effort skill mastery participant must match actor");
  }
}

export function executeExtraEffortSkillMastery(
  session: SessionState,
  request: ExtraEffortSkillMasteryRequest,
): ExtraEffortSkillMasteryResult {
  validateRequest(request);
  const bonus = executeExtraEffortBonus(session, request.extraEffort);
  const resolution = resolveCharacterSkillMasteryCheckOutcome({
      ...request.skill,
      skill: {
        ...request.skill.skill,
        modifiers: [
          ...(request.skill.skill.modifiers ?? []),
          bonus.modifier,
        ],
        session: bonus.session,
        participantId: request.participantId,
      },
    });

  return {
    request,
    bonus,
    resolution,
    session: bonus.session,
  };
}
