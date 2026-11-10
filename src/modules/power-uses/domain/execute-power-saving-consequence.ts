import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  applySavingThrowConsequences,
  type SavingThrowConsequence,
  type SavingThrowConsequenceResult,
  type SavingThrowConsequencesResult,
} from "../../combat-consequences";
import { type PowerSavingThrowUseRequest } from "./execute-power-saving-throw";
import {
  executePowerSavingThrowWithSession,
  type PowerSavingThrowWithSessionResult,
} from "./execute-power-saving-throw-with-session";
import type { SessionState } from "../../session-state";

export interface PowerSavingThrowWithConsequenceRequest {
  use: PowerSavingThrowUseRequest;
  consequence: SavingThrowConsequence;
}

export interface PowerSavingThrowWithConsequenceResult {
  request: PowerSavingThrowWithConsequenceRequest;
  use: PowerSavingThrowWithSessionResult;
  consequence: SavingThrowConsequenceResult;
}

export interface PowerSavingThrowWithConsequencesRequest {
  use: PowerSavingThrowUseRequest;
  consequences: readonly SavingThrowConsequence[];
}

export interface PowerSavingThrowWithConsequencesResult {
  request: PowerSavingThrowWithConsequencesRequest;
  use: PowerSavingThrowWithSessionResult;
  consequences: SavingThrowConsequencesResult;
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

function validateConsequencesRequest(
  request: PowerSavingThrowWithConsequencesRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power saving consequences request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "consequences"],
    "power saving consequences request fields must be own properties",
  );
  if (
    !Array.isArray(request.consequences) ||
    request.consequences.length === 0
  ) {
    throw new Error("saving throw consequences must not be empty");
  }
}

export function executePowerSavingThrowWithConsequences(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithConsequencesRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithConsequencesResult {
  validateConsequencesRequest(request);
  const use = executePowerSavingThrowWithSession(
    encounter,
    session,
    request.use,
    rollD20,
  );
  const consequences = applySavingThrowConsequences(
    use.session,
    use.execution.resolution,
    request.consequences,
  );

  return { request, use, consequences };
}

export function executePowerSavingThrowWithConsequence(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithConsequenceRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithConsequenceResult {
  validateRequest(request);
  const result = executePowerSavingThrowWithConsequences(
    encounter,
    session,
    { use: request.use, consequences: [request.consequence] },
    rollD20,
  );
  const consequence: SavingThrowConsequenceResult = {
    resolution: result.consequences.resolution,
    consequence: request.consequence,
    state: result.consequences.state,
    event: result.consequences.events[0] ?? null,
    changed: result.consequences.changed,
  };

  return { request, use: result.use, consequence };
}
