import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import { countModifierApplications } from "../../powers";
import type { SessionState } from "../../session-state";
import {
  executePowerAttackWithAffliction,
  type PowerAttackWithAfflictionRequest,
  type PowerAttackWithAfflictionResult,
} from "./execute-power-attack-affliction";
import { createAfflictionStages } from "./execute-power-saving-affliction";
import {
  getCurrentTurnKey,
  getNextTurnKey,
  validatePowerAttackUseRequest,
} from "./execute-power-attack";

const HOMING_MODIFIER_ID = "teleguiado";

export interface PowerHomingSplitAfflictionUse {
  use: PowerAttackWithAfflictionRequest;
  effectRank: number;
}

export interface PowerHomingSplitAfflictionRequest {
  uses: readonly PowerHomingSplitAfflictionUse[];
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerHomingSplitAfflictionResult {
  target: PowerHomingSplitAfflictionUse;
  attack: Omit<PowerAttackWithAfflictionResult, "homing">;
  encounter: EncounterState;
  session: SessionState;
  homing?: PowerHomingSplitAfflictionRequest;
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

function validateAfflictionUse(
  request: PowerAttackWithAfflictionRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing split affliction use must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "resistanceModifiers", "conditionInstanceIdPrefix"],
    "homing split affliction use fields must be own properties",
  );
  validatePowerAttackUseRequest(request.use);
  if (request.use.rule.actionType !== "standard") {
    throw new Error(
      "homing split affliction use must preserve standard action",
    );
  }
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error(
      "homing split affliction resistance modifiers must be a list",
    );
  }
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "homing split affliction condition instance id prefix must not be empty",
  );
  if (
    request.targetCharacter !== undefined &&
    (typeof request.targetCharacter !== "object" ||
      request.targetCharacter === null)
  ) {
    throw new Error(
      "homing split affliction target character must be an object",
    );
  }
  if (
    request.effectRank !== undefined &&
    (!Number.isInteger(request.effectRank) ||
      request.effectRank < 0 ||
      request.effectRank > request.use.power.rank)
  ) {
    throw new Error(
      "homing split affliction effect rank must be a non-negative rank within power rank",
    );
  }
  createAfflictionStages(
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    request.conditionInstanceIdPrefix,
  );
}

function validateQueueEntryShape(entry: PowerHomingSplitAfflictionUse): void {
  if (typeof entry !== "object" || entry === null) {
    throw new Error("homing split affliction entry must be an object");
  }
  assertOwnProperties(
    entry,
    ["use", "effectRank"],
    "homing split affliction entry fields must be own properties",
  );
  validateAfflictionUse(entry.use);
  if (!Number.isInteger(entry.effectRank) || entry.effectRank < 1) {
    throw new Error(
      "homing split affliction effect rank must be a positive integer",
    );
  }
  if (entry.effectRank > entry.use.use.power.rank) {
    throw new Error(
      "homing split affliction effect rank cannot exceed power rank",
    );
  }
}

function cloneUse(
  request: PowerAttackWithAfflictionRequest,
): PowerAttackWithAfflictionRequest {
  return {
    ...request,
    use: {
      ...request.use,
      rule: { ...request.use.rule },
      modifiers: [...request.use.modifiers],
      targetDefense: { ...request.use.targetDefense },
    },
    resistanceModifiers: [...request.resistanceModifiers],
  };
}

function cloneQueue(
  uses: readonly PowerHomingSplitAfflictionUse[],
): PowerHomingSplitAfflictionUse[] {
  return uses.map((entry) => ({
    use: cloneUse(entry.use),
    effectRank: entry.effectRank,
  }));
}

function validateRequest(request: PowerHomingSplitAfflictionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing split affliction request must be an object");
  }
  assertOwnProperties(
    request,
    ["uses", "attemptsRemaining", "nextTurnKey"],
    "homing split affliction request fields must be own properties",
  );
  if (!Array.isArray(request.uses) || request.uses.length === 0) {
    throw new Error("homing split affliction request requires pending uses");
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error(
      "homing split affliction attempts remaining must be a positive integer",
    );
  }
  assertNonEmpty(
    request.nextTurnKey,
    "homing split affliction next turn key must not be empty",
  );

  const targetIds = new Set<string>();
  const first = request.uses[0];
  for (const entry of request.uses) {
    validateQueueEntryShape(entry);
    if (entry.use.use.actorId !== first.use.use.actorId) {
      throw new Error("homing split affliction actor ids must be consistent");
    }
    if (entry.use.use.power.id !== first.use.use.power.id) {
      throw new Error("homing split affliction power ids must be consistent");
    }
    if (entry.use.use.rule.effectId !== first.use.use.rule.effectId) {
      throw new Error("homing split affliction effect ids must be consistent");
    }
    if (targetIds.has(entry.use.use.targetId)) {
      throw new Error("homing split affliction target ids must be unique");
    }
    targetIds.add(entry.use.use.targetId);
  }

  const configuredAttempts = countModifierApplications(
    first.use.use.power.modifiers,
    first.use.use.rule.effectId,
    HOMING_MODIFIER_ID,
  );
  if (configuredAttempts === 0) {
    throw new Error("homing split affliction requires teleguiado");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error(
      "homing split affliction attempts exceed configured applications",
    );
  }
}

export function createPowerHomingSplitAfflictionRequest(
  encounter: EncounterState,
  uses: readonly PowerHomingSplitAfflictionUse[],
  attemptsRemaining: number,
): PowerHomingSplitAfflictionRequest | undefined {
  if (!Array.isArray(uses)) {
    throw new Error("homing split affliction uses must be a list");
  }
  if (!Number.isInteger(attemptsRemaining) || attemptsRemaining < 0) {
    throw new Error(
      "homing split affliction attempts remaining must be a non-negative integer",
    );
  }
  if (uses.length === 0 || attemptsRemaining === 0) return undefined;

  const request: PowerHomingSplitAfflictionRequest = {
    uses: cloneQueue(uses),
    attemptsRemaining,
    nextTurnKey: getNextTurnKey(encounter, uses[0].use.use.actorId),
  };
  validateRequest(request);
  return request;
}

export function executeHomingSplitAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingSplitAfflictionRequest,
  targetId: string,
  rollD20?: D20Roller,
): PowerHomingSplitAfflictionResult {
  validateRequest(request);
  assertNonEmpty(
    targetId,
    "homing split affliction target id must not be empty",
  );

  const target = request.uses.find(
    (entry) => entry.use.use.targetId === targetId,
  );
  if (target === undefined) {
    throw new Error("homing split affliction target is not pending");
  }
  if (target.use.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== target.use.use.actorId) {
    throw new Error(
      "homing split affliction actor must be the active participant",
    );
  }
  if (request.nextTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error("homing retry turn key does not match encounter turn");
  }

  const retryRequest: PowerAttackWithAfflictionRequest = {
    ...cloneUse(target.use),
    effectRank: target.effectRank,
    use: {
      ...target.use.use,
      rule: { ...target.use.use.rule, actionType: "free" },
    },
  };
  const result = executePowerAttackWithAffliction(
    encounter,
    session,
    retryRequest,
    rollD20,
  );
  const attemptsRemaining = request.attemptsRemaining - 1;
  const pendingUses =
    result.attack.execution.resolution.outcome === "hit"
      ? request.uses.filter((entry) => entry.use.use.targetId !== targetId)
      : request.uses;
  const homing =
    attemptsRemaining === 0 || pendingUses.length === 0
      ? undefined
      : {
          uses: cloneQueue(pendingUses),
          attemptsRemaining,
          nextTurnKey: getNextTurnKey(result.encounter, target.use.use.actorId),
        };
  const { homing: _ignored, ...attack } = result;

  return {
    target,
    attack,
    encounter: result.encounter,
    session: result.session,
    ...(homing === undefined ? {} : { homing }),
  };
}
