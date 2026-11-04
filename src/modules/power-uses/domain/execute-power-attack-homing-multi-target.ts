import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import { countModifierApplications } from "../../powers";
import type { SessionState } from "../../session-state";
import {
  executePowerAttack,
  getNextTurnKey,
  validatePowerAttackUseRequest,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";

const HOMING_MODIFIER_ID = "teleguiado";

export interface PowerHomingMultiTargetAttackUse {
  use: PowerAttackUseRequest;
  effectRank: number;
}

export interface PowerHomingMultiTargetAttackRequest {
  uses: readonly PowerHomingMultiTargetAttackUse[];
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerHomingMultiTargetAttackResult {
  target: PowerHomingMultiTargetAttackUse;
  attack: PowerAttackUseResult;
  encounter: EncounterState;
  homing?: PowerHomingMultiTargetAttackRequest;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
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

function validateQueueEntry(entry: PowerHomingMultiTargetAttackUse): void {
  if (typeof entry !== "object" || entry === null) {
    throw new Error("homing multi-target entry must be an object");
  }
  assertOwnProperties(
    entry,
    ["use", "effectRank"],
    "homing multi-target entry fields must be own properties",
  );
  validatePowerAttackUseRequest(entry.use);
  if (entry.use.rule.actionType !== "standard") {
    throw new Error("homing multi-target use must preserve standard action");
  }
  if (!Number.isInteger(entry.effectRank) || entry.effectRank < 1) {
    throw new Error("homing multi-target effect rank must be positive");
  }
}

function getConfiguredAttempts(
  request: PowerHomingMultiTargetAttackRequest,
): number {
  const first = request.uses[0];
  if (first === undefined) return 0;
  return countModifierApplications(
    first.use.power.modifiers,
    first.use.rule.effectId,
    HOMING_MODIFIER_ID,
  );
}

function validateRequest(request: PowerHomingMultiTargetAttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing multi-target request must be an object");
  }
  assertOwnProperties(
    request,
    ["uses", "attemptsRemaining", "nextTurnKey"],
    "homing multi-target request fields must be own properties",
  );
  if (!Array.isArray(request.uses) || request.uses.length === 0) {
    throw new Error("homing multi-target request requires pending uses");
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error(
      "homing multi-target attempts remaining must be a positive integer",
    );
  }
  assertNonEmpty(
    request.nextTurnKey,
    "homing multi-target next turn key must not be empty",
  );

  const targetIds = new Set<string>();
  const first = request.uses[0];
  for (const entry of request.uses) {
    validateQueueEntry(entry);
    if (entry.use.actorId !== first.use.actorId) {
      throw new Error("homing multi-target actor ids must be consistent");
    }
    if (entry.use.power.id !== first.use.power.id) {
      throw new Error("homing multi-target power ids must be consistent");
    }
    if (entry.use.rule.effectId !== first.use.rule.effectId) {
      throw new Error("homing multi-target effect ids must be consistent");
    }
    if (targetIds.has(entry.use.targetId)) {
      throw new Error("homing multi-target ids must be unique");
    }
    targetIds.add(entry.use.targetId);
  }

  const configuredAttempts = getConfiguredAttempts(request);
  if (configuredAttempts === 0) {
    throw new Error("homing multi-target request requires teleguiado");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error(
      "homing multi-target attempts exceed configured applications",
    );
  }
}

export function createPowerHomingMultiTargetAttackRequest(
  encounter: EncounterState,
  uses: readonly PowerHomingMultiTargetAttackUse[],
  attemptsRemaining: number,
): PowerHomingMultiTargetAttackRequest | undefined {
  if (!Array.isArray(uses)) {
    throw new Error("homing multi-target uses must be a list");
  }
  if (!Number.isInteger(attemptsRemaining) || attemptsRemaining < 0) {
    throw new Error(
      "homing multi-target attempts remaining must be a non-negative integer",
    );
  }
  if (uses.length === 0 || attemptsRemaining === 0) return undefined;
  for (const entry of uses) validateQueueEntry(entry);
  const request = {
    uses: uses.map((entry) => ({
      use: entry.use,
      effectRank: entry.effectRank,
    })),
    attemptsRemaining,
    nextTurnKey: getNextTurnKey(encounter, uses[0].use.actorId),
  };
  validateRequest(request);
  return request;
}

export function executeHomingMultiTargetPowerAttack(
  encounter: EncounterState,
  request: PowerHomingMultiTargetAttackRequest,
  targetId: string,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerHomingMultiTargetAttackResult {
  validateRequest(request);
  assertNonEmpty(targetId, "homing multi-target target id must not be empty");

  const target = request.uses.find((entry) => entry.use.targetId === targetId);
  if (target === undefined) {
    throw new Error("homing multi-target target is not pending");
  }
  if (target.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== target.use.actorId) {
    throw new Error("homing multi-target actor must be the active participant");
  }
  if (
    request.nextTurnKey !==
    `${encounter.round}:${encounter.activeParticipantId}`
  ) {
    throw new Error("homing retry turn key does not match encounter turn");
  }

  const retryUse: PowerAttackUseRequest = {
    ...target.use,
    rule: { ...target.use.rule, actionType: "free" },
  };
  const execution = executePowerAttack(encounter, retryUse, rollD20, session);
  const { homing: _ignored, ...attack } = execution;
  const attemptsRemaining = request.attemptsRemaining - 1;
  const pendingUses =
    execution.execution.resolution.outcome === "hit"
      ? request.uses.filter((entry) => entry.use.targetId !== targetId)
      : request.uses;
  const homing =
    attemptsRemaining === 0 || pendingUses.length === 0
      ? undefined
      : {
          uses: pendingUses,
          attemptsRemaining,
          nextTurnKey: getNextTurnKey(
            execution.execution.encounter,
            target.use.actorId,
          ),
        };

  return {
    target,
    attack,
    encounter: execution.execution.encounter,
    ...(homing === undefined ? {} : { homing }),
  };
}
