import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  applyAttackConsequences,
  type AttackConsequence,
  type AttackConsequenceResult,
  type AttackConsequencesResult,
} from "../../combat-consequences";
import type { SessionState } from "../../session-state";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";

export interface PowerAttackWithConsequenceRequest {
  use: PowerAttackUseRequest;
  consequence: AttackConsequence;
}

export interface PowerAttackWithConsequenceResult {
  request: PowerAttackWithConsequenceRequest;
  use: PowerAttackUseResult;
  consequence: AttackConsequenceResult;
}

export interface PowerAttackWithConsequencesRequest {
  use: PowerAttackUseRequest;
  consequences: readonly AttackConsequence[];
}

export interface PowerAttackWithConsequencesResult {
  request: PowerAttackWithConsequencesRequest;
  use: PowerAttackUseResult;
  application: AttackConsequencesResult;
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

function validateConsequenceRequest(
  request: PowerAttackWithConsequenceRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack consequence request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "consequence"],
    "power attack consequence request fields must be own properties",
  );
  if (typeof request.consequence !== "object" || request.consequence === null) {
    throw new Error("power attack consequence must be an object");
  }
}

function validateConsequencesRequest(
  request: PowerAttackWithConsequencesRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack consequences request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "consequences"],
    "power attack consequences request fields must be own properties",
  );
  if (
    !Array.isArray(request.consequences) ||
    request.consequences.length === 0
  ) {
    throw new Error("attack consequences must not be empty");
  }
}

export function executePowerAttackWithConsequences(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithConsequencesRequest,
  rollD20?: D20Roller,
): PowerAttackWithConsequencesResult {
  validateConsequencesRequest(request);
  const use = executePowerAttack(encounter, request.use, rollD20, session);
  const application = applyAttackConsequences(
    session,
    use.execution.resolution,
    request.consequences,
  );

  return { request, use, application };
}

export function executePowerAttackWithConsequence(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithConsequenceRequest,
  rollD20?: D20Roller,
): PowerAttackWithConsequenceResult {
  validateConsequenceRequest(request);
  const result = executePowerAttackWithConsequences(
    encounter,
    session,
    { use: request.use, consequences: [request.consequence] },
    rollD20,
  );
  const consequence: AttackConsequenceResult = {
    resolution: result.application.resolution,
    consequence: request.consequence,
    state: result.application.state,
    event: result.application.events[0] ?? null,
    changed: result.application.changed,
  };

  return { request, use: result.use, consequence };
}
