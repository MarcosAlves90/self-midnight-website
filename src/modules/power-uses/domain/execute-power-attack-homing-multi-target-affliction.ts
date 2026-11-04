import type { EncounterState } from "../../encounter-state";
import { countModifierApplications } from "../../powers";
import type { SessionState } from "../../session-state";
import {
  executePowerAttackWithAffliction,
  executePowerAttackWithAfflictionOutcome,
  type PowerAttackWithAfflictionAutomaticFailureResult,
  type PowerAttackWithAfflictionOutcomeResult,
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

export interface PowerHomingMultiTargetAfflictionUse {
  use: PowerAttackWithAfflictionRequest;
}

export interface PowerHomingMultiTargetAfflictionRequest {
  uses: readonly PowerHomingMultiTargetAfflictionUse[];
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerHomingMultiTargetAfflictionResult {
  target: PowerHomingMultiTargetAfflictionUse;
  attack: Omit<PowerAttackWithAfflictionResult, "homing">;
  encounter: EncounterState;
  session: SessionState;
  homing?: PowerHomingMultiTargetAfflictionRequest;
}

export interface PowerHomingMultiTargetAfflictionAutomaticFailureResult extends Omit<
  PowerAttackWithAfflictionAutomaticFailureResult,
  "homing"
> {
  target: PowerHomingMultiTargetAfflictionUse;
  homing?: PowerHomingMultiTargetAfflictionRequest;
}

export type PowerHomingMultiTargetAfflictionOutcomeResult =
  | { kind: "resolved"; use: PowerHomingMultiTargetAfflictionResult }
  | PowerHomingMultiTargetAfflictionAutomaticFailureResult;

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
    throw new Error("homing multi-target affliction use must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "resistanceModifiers", "conditionInstanceIdPrefix"],
    "homing multi-target affliction use fields must be own properties",
  );
  validatePowerAttackUseRequest(request.use);
  if (request.use.rule.actionType !== "standard") {
    throw new Error(
      "homing multi-target affliction use must preserve standard action",
    );
  }
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error(
      "homing multi-target affliction resistance modifiers must be a list",
    );
  }
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "homing multi-target affliction condition instance id prefix must not be empty",
  );
  if (
    request.targetCharacter !== undefined &&
    (typeof request.targetCharacter !== "object" ||
      request.targetCharacter === null)
  ) {
    throw new Error(
      "homing multi-target affliction target character must be an object",
    );
  }
  createAfflictionStages(
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    request.conditionInstanceIdPrefix,
  );
}

function validateQueueEntryShape(
  entry: PowerHomingMultiTargetAfflictionUse,
): void {
  if (typeof entry !== "object" || entry === null) {
    throw new Error("homing multi-target affliction entry must be an object");
  }
  assertOwnProperties(
    entry,
    ["use"],
    "homing multi-target affliction entry fields must be own properties",
  );
  validateAfflictionUse(entry.use);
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
  uses: readonly PowerHomingMultiTargetAfflictionUse[],
): PowerHomingMultiTargetAfflictionUse[] {
  return uses.map((entry) => ({ use: cloneUse(entry.use) }));
}

function validateRequest(
  request: PowerHomingMultiTargetAfflictionRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing multi-target affliction request must be an object");
  }
  assertOwnProperties(
    request,
    ["uses", "attemptsRemaining", "nextTurnKey"],
    "homing multi-target affliction request fields must be own properties",
  );
  if (!Array.isArray(request.uses) || request.uses.length === 0) {
    throw new Error(
      "homing multi-target affliction request requires pending uses",
    );
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error(
      "homing multi-target affliction attempts remaining must be a positive integer",
    );
  }
  assertNonEmpty(
    request.nextTurnKey,
    "homing multi-target affliction next turn key must not be empty",
  );

  const targetIds = new Set<string>();
  const first = request.uses[0];
  for (const entry of request.uses) {
    validateQueueEntryShape(entry);
    if (entry.use.use.actorId !== first.use.use.actorId) {
      throw new Error(
        "homing multi-target affliction actor ids must be consistent",
      );
    }
    if (entry.use.use.power.id !== first.use.use.power.id) {
      throw new Error(
        "homing multi-target affliction power ids must be consistent",
      );
    }
    if (entry.use.use.rule.effectId !== first.use.use.rule.effectId) {
      throw new Error(
        "homing multi-target affliction effect ids must be consistent",
      );
    }
    if (targetIds.has(entry.use.use.targetId)) {
      throw new Error(
        "homing multi-target affliction target ids must be unique",
      );
    }
    targetIds.add(entry.use.use.targetId);
  }

  const configuredAttempts = countModifierApplications(
    first.use.use.power.modifiers,
    first.use.use.rule.effectId,
    HOMING_MODIFIER_ID,
  );
  if (configuredAttempts === 0) {
    throw new Error("homing multi-target affliction requires teleguiado");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error(
      "homing multi-target affliction attempts exceed configured applications",
    );
  }
}

export function validatePowerHomingMultiTargetAfflictionRequest(
  request: PowerHomingMultiTargetAfflictionRequest,
): void {
  validateRequest(request);
}

export function createPowerHomingMultiTargetAfflictionRequest(
  encounter: EncounterState,
  uses: readonly PowerHomingMultiTargetAfflictionUse[],
  attemptsRemaining: number,
): PowerHomingMultiTargetAfflictionRequest | undefined {
  if (!Array.isArray(uses)) {
    throw new Error("homing multi-target affliction uses must be a list");
  }
  if (!Number.isInteger(attemptsRemaining) || attemptsRemaining < 0) {
    throw new Error(
      "homing multi-target affliction attempts remaining must be a non-negative integer",
    );
  }
  if (uses.length === 0 || attemptsRemaining === 0) return undefined;

  const request: PowerHomingMultiTargetAfflictionRequest = {
    uses: cloneQueue(uses),
    attemptsRemaining,
    nextTurnKey: getNextTurnKey(encounter, uses[0].use.use.actorId),
  };
  validateRequest(request);
  return request;
}

function prepareHomingMultiTargetAfflictionRetry(
  encounter: EncounterState,
  request: PowerHomingMultiTargetAfflictionRequest,
  targetId: string,
): {
  target: PowerHomingMultiTargetAfflictionUse;
  retryRequest: PowerAttackWithAfflictionRequest;
} {
  validateRequest(request);
  assertNonEmpty(
    targetId,
    "homing multi-target affliction target id must not be empty",
  );

  const target = request.uses.find(
    (entry) => entry.use.use.targetId === targetId,
  );
  if (target === undefined) {
    throw new Error("homing multi-target affliction target is not pending");
  }
  if (target.use.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== target.use.use.actorId) {
    throw new Error(
      "homing multi-target affliction actor must be the active participant",
    );
  }
  if (request.nextTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error("homing retry turn key does not match encounter turn");
  }

  return {
    target,
    retryRequest: {
      ...cloneUse(target.use),
      use: {
        ...target.use.use,
        rule: { ...target.use.use.rule, actionType: "free" },
      },
    },
  };
}

function createNextHomingMultiTargetAfflictionRequest(
  encounter: EncounterState,
  request: PowerHomingMultiTargetAfflictionRequest,
  target: PowerHomingMultiTargetAfflictionUse,
  attack: PowerAttackWithAfflictionResult["attack"],
): PowerHomingMultiTargetAfflictionRequest | undefined {
  const attemptsRemaining = request.attemptsRemaining - 1;
  const pendingUses =
    attack.execution.resolution.outcome === "hit"
      ? request.uses.filter(
          (entry) => entry.use.use.targetId !== target.use.use.targetId,
        )
      : request.uses;

  return createPowerHomingMultiTargetAfflictionRequest(
    encounter,
    pendingUses,
    attemptsRemaining,
  );
}

export function executeHomingMultiTargetPowerAttackWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingMultiTargetAfflictionRequest,
  targetId: string,
  rollD20?: Parameters<typeof executePowerAttackWithAffliction>[3],
): PowerHomingMultiTargetAfflictionResult {
  const { target, retryRequest } = prepareHomingMultiTargetAfflictionRetry(
    encounter,
    request,
    targetId,
  );
  const result = executePowerAttackWithAffliction(
    encounter,
    session,
    retryRequest,
    rollD20,
  );
  const homing = createNextHomingMultiTargetAfflictionRequest(
    result.encounter,
    request,
    target,
    result.attack,
  );
  const { homing: _ignored, ...attack } = result;

  return {
    target,
    attack,
    encounter: result.encounter,
    session: result.session,
    ...(homing === undefined ? {} : { homing }),
  };
}

export function executeHomingMultiTargetPowerAttackWithAfflictionOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingMultiTargetAfflictionRequest,
  targetId: string,
  rollD20?: Parameters<typeof executePowerAttackWithAfflictionOutcome>[3],
): PowerHomingMultiTargetAfflictionOutcomeResult {
  const { target, retryRequest } = prepareHomingMultiTargetAfflictionRetry(
    encounter,
    request,
    targetId,
  );
  const result: PowerAttackWithAfflictionOutcomeResult =
    executePowerAttackWithAfflictionOutcome(
      encounter,
      session,
      retryRequest,
      rollD20,
    );
  const attack = result.kind === "resolved" ? result.use.attack : result.attack;
  const homing = createNextHomingMultiTargetAfflictionRequest(
    attack.execution.encounter,
    request,
    target,
    attack,
  );

  if (result.kind === "automatic-failure") {
    const { homing: _ignored, ...automaticFailure } = result;
    return {
      ...automaticFailure,
      target,
      ...(homing === undefined ? {} : { homing }),
    };
  }

  const { homing: _ignored, ...resolvedAttack } = result.use;
  return {
    kind: "resolved",
    use: {
      target,
      attack: resolvedAttack,
      encounter: resolvedAttack.encounter,
      session: resolvedAttack.session,
      ...(homing === undefined ? {} : { homing }),
    },
  };
}
