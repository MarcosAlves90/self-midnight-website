import {
  resolveOpposedCharacterSkillCheck,
  type CharacterOpposedSkillCheckResolution,
} from "../../skill-resolution";
import type { D20Roller } from "../../check-resolution";
import type { SessionState } from "../../session-state";
import { executeExtraEffortBonus } from "./execute-extra-effort-bonus";
import type {
  ExtraEffortOpposedSkillRequest,
  ExtraEffortOpposedSkillResult,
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

function validateRequest(request: ExtraEffortOpposedSkillRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort opposed skill request must be an object");
  }
  assertOwnProperties(
    request,
    ["extraEffort", "participantId", "side", "opposed"],
    "extra-effort opposed skill request fields must be own properties",
  );
  if (typeof request.extraEffort !== "object" || request.extraEffort === null) {
    throw new Error("extra-effort opposed skill bonus must be an object");
  }
  if (typeof request.opposed !== "object" || request.opposed === null) {
    throw new Error("extra-effort opposed skill check must be an object");
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error(
      "extra-effort opposed skill participant id must not be empty",
    );
  }
  if (request.side !== "first" && request.side !== "second") {
    throw new Error("extra-effort opposed skill side is invalid");
  }
  if (request.extraEffort.checkKind !== "pericia") {
    throw new Error("extra-effort opposed skill bonus kind must be pericia");
  }
  const selected = request.opposed[request.side];
  if (
    typeof selected !== "object" ||
    selected === null ||
    request.extraEffort.participantId !== request.participantId ||
    selected.actorId !== request.participantId
  ) {
    throw new Error(
      "extra-effort opposed skill participant must match selected actor",
    );
  }
}

export function executeExtraEffortOpposedSkill(
  session: SessionState,
  request: ExtraEffortOpposedSkillRequest,
  rollD20?: D20Roller,
): ExtraEffortOpposedSkillResult {
  validateRequest(request);
  const bonus = executeExtraEffortBonus(session, request.extraEffort);
  const selected = request.opposed[request.side];
  const selectedWithBonus = {
    ...selected,
    modifiers: [...(selected.modifiers ?? []), bonus.modifier],
  };
  const opposed =
    request.side === "first"
      ? { ...request.opposed, first: selectedWithBonus }
      : { ...request.opposed, second: selectedWithBonus };
  const resolution: CharacterOpposedSkillCheckResolution =
    resolveOpposedCharacterSkillCheck(opposed, rollD20);

  return {
    request,
    bonus,
    resolution,
    session: bonus.session,
  };
}
