import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  applySavingThrowConsequence,
  type SavingThrowConsequence,
  type SavingThrowConsequenceResult,
} from "../../combat-consequences";
import {
  executePowerSavingThrow,
  type PowerSavingThrowUseRequest,
  type PowerSavingThrowUseResult,
} from "./execute-power-saving-throw";
import type { SessionState } from "../../session-state";

export interface PowerSavingThrowWithConsequenceRequest {
  use: PowerSavingThrowUseRequest;
  consequence: SavingThrowConsequence;
}

export interface PowerSavingThrowWithConsequenceResult {
  request: PowerSavingThrowWithConsequenceRequest;
  use: PowerSavingThrowUseResult;
  consequence: SavingThrowConsequenceResult;
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))) {
    throw new Error(message);
  }
}

function validateRequest(
  request: PowerSavingThrowWithConsequenceRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power saving consequence request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "consequence"],
    "power saving consequence request fields must be own properties",
  );
  if (typeof request.consequence !== "object" || request.consequence === null) {
    throw new Error("power saving consequence must be an object");
  }
}

export function executePowerSavingThrowWithConsequence(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithConsequenceRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithConsequenceResult {
  validateRequest(request);
  const use = executePowerSavingThrow(encounter, request.use, rollD20);
  const consequence = applySavingThrowConsequence(
    session,
    use.execution.resolution,
    request.consequence,
  );

  return { request, use, consequence };
}
