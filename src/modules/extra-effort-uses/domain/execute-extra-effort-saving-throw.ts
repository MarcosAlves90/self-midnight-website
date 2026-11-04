import {
  resolveSavingThrow,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { D20Roller } from "../../check-resolution";
import type { SessionState } from "../../session-state";
import { executeExtraEffortBonus } from "./execute-extra-effort-bonus";
import type {
  ExtraEffortSavingThrowRequest,
  ExtraEffortSavingThrowResult,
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

function validateRequest(request: ExtraEffortSavingThrowRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort saving throw request must be an object");
  }
  assertOwnProperties(
    request,
    ["extraEffort", "savingThrow"],
    "extra-effort saving throw request fields must be own properties",
  );
  if (typeof request.extraEffort !== "object" || request.extraEffort === null) {
    throw new Error("extra-effort saving throw bonus must be an object");
  }
  if (typeof request.savingThrow !== "object" || request.savingThrow === null) {
    throw new Error("extra-effort saving throw must be an object");
  }
  if (request.extraEffort.checkKind !== "salvamento") {
    throw new Error("extra-effort saving throw bonus kind must be salvamento");
  }
  if (
    request.extraEffort.participantId !== request.savingThrow.targetId
  ) {
    throw new Error("extra-effort saving throw participant must match target");
  }
}

export function executeExtraEffortSavingThrow(
  session: SessionState,
  request: ExtraEffortSavingThrowRequest,
  rollD20?: D20Roller,
): ExtraEffortSavingThrowResult {
  validateRequest(request);
  const bonus = executeExtraEffortBonus(session, request.extraEffort);
  const resolution: SavingThrowResolution = resolveSavingThrow(
    {
      ...request.savingThrow,
      modifiers: [...request.savingThrow.modifiers, bonus.modifier],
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
